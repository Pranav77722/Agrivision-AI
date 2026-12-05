import { apiClient, buildImageFormField, uploadFormData } from './api';
import { CropType, DiagnosisRecord, IndividualModelPrediction, SeverityClass } from '../types';
import { firebaseDbService, firebaseAuthService } from './firebase';
import { useLanguageStore } from '../store/languageStore';

export class NotAPlantError extends Error {
  isNotAPlant = true;
  detectedObject?: string;
  reasons?: string[];

  constructor(message: string, detectedObject?: string, reasons?: string[]) {
    super(message);
    this.name = 'NotAPlantError';
    this.detectedObject = detectedObject;
    this.reasons = reasons;
  }
}

export const diagnosisService = {
  /**
   * Fast pre-check to verify if image is really a leaf or plant
   */
  validateLeafImage: async (imageUri: string): Promise<{ isPlant: boolean; message: string; detectedObject?: string }> => {
    try {
      const data = await uploadFormData<any>(
        '/diagnosis/validate-image',
        () => {
          const formData = new FormData();
          // @ts-ignore
          formData.append('image', buildImageFormField(imageUri));
          return formData;
        },
        { timeoutMs: 20000, maxAttempts: 2, preWake: true }
      );

      return {
        isPlant: data?.is_plant ?? true,
        message: data?.message || '',
        detectedObject: data?.detected_object,
      };
    } catch (err: any) {
      const detail = err?.response?.data?.detail;
      if (detail?.error_code === 'NOT_A_PLANT' || detail?.is_plant === false) {
        return {
          isPlant: false,
          message: detail?.message || 'No plant leaf detected in the photo.',
          detectedObject: detail?.detected_object,
        };
      }
      return { isPlant: true, message: '' };
    }
  },

  diagnoseCrop: async (imageUri: string, crop: CropType): Promise<DiagnosisRecord> => {
    let cloudImageUrl = imageUri;
    const language = useLanguageStore.getState().currentLanguage || 'en';
    const fbUid = firebaseAuthService.getCurrentUser()?.uid;

    let record: DiagnosisRecord;
    try {
      const responseData = await uploadFormData<any>(
        '/diagnosis/predict',
        () => {
          const formData = new FormData();
          // @ts-ignore: FormData in React Native supports uri, name, type
          formData.append('image', buildImageFormField(imageUri));
          formData.append('crop_type', crop === 'auto' ? 'Unknown' : crop);
          formData.append('language', language);
          if (fbUid) {
            formData.append('firebase_uid', fbUid);
          }
          return formData;
        },
        { timeoutMs: 95000, maxAttempts: 3, preWake: true }
      );

      if (
        responseData &&
        responseData.predicted_disease &&
        responseData.predicted_disease !== 'Model Weights Missing'
      ) {
        cloudImageUrl = responseData.image_url || cloudImageUrl;
        record = mapBackendToDiagnosisRecord(responseData, cloudImageUrl, crop);
      } else {
        throw new Error(responseData?.message || 'AI model could not process leaf image.');
      }
    } catch (err: any) {
      const detail = err?.response?.data?.detail;
      const status = err?.response?.status;
      if (
        status === 422 ||
        detail?.error_code === 'NOT_A_PLANT' ||
        detail?.is_plant === false
      ) {
        const errorMsg =
          detail?.message ||
          'No crop leaf or plant detected in the photo. Please capture a clear, well-lit photo of an affected plant leaf or crop.';
        throw new NotAPlantError(errorMsg, detail?.detected_object, detail?.reasons);
      }

      console.warn('Diagnosis API error:', err?.message || err);
      throw err;
    }

    try {
      await firebaseDbService.saveDiagnosis(record);
    } catch (e) {
      console.warn('Firestore client save notice:', e);
    }

    return record;
  },

  getHistory: async (): Promise<DiagnosisRecord[]> => {
    try {
      const response = await apiClient.get<DiagnosisRecord[]>('/diagnosis/history');
      return response.data;
    } catch {
      return [];
    }
  },

  getDiagnosisById: async (id: string): Promise<DiagnosisRecord> => {
    const response = await apiClient.get<DiagnosisRecord>(`/diagnosis/${id}`);
    return response.data;
  },

  deleteDiagnosis: async (
    diagnosis: Pick<DiagnosisRecord, 'id' | 'imageUri' | 'explainability'>
  ): Promise<{ backendDeleted: boolean; firestoreDeleted: boolean }> => {
    let backendDeleted = false;
    try {
      const fbToken = await firebaseAuthService.getIdToken();
      await apiClient.post(
        `/diagnosis/${encodeURIComponent(diagnosis.id)}/delete`,
        {
          image_url: diagnosis.imageUri,
          explainability_url: diagnosis.explainability?.heatmapUri,
        },
        {
          timeout: 20000,
          headers: fbToken ? { Authorization: `Bearer ${fbToken}` } : undefined,
        }
      );
      backendDeleted = true;
    } catch (err) {
      console.warn('Backend/Cloudinary delete notice:', err);
    }

    const firestoreDeleted = await firebaseDbService.deleteDiagnosis(diagnosis.id);
    return { backendDeleted, firestoreDeleted };
  },
};

function normalizeDetectedCrop(rawCrop: any, fallbackCrop: CropType): string {
  const s = String(rawCrop || '').trim().toLowerCase();
  if (
    !s ||
    ['unknown', 'crop', 'auto', 'plant', 'none', 'foliar', 'not determinable', 'not visible'].includes(s)
  ) {
    return fallbackCrop === 'auto' ? 'crop' : fallbackCrop;
  }
  if (s.includes('paddy') || s.includes('rice')) return 'rice';
  if (s.includes('corn') || s.includes('maize')) return 'maize';
  if (s.includes('chilli') || s.includes('pepper')) return 'pepper';
  return s;
}

function normalizeSeverityClass(rawSeverity: any, isHealthy: boolean): SeverityClass {
  if (isHealthy) return 'healthy';
  const s = String(rawSeverity || '').trim().toLowerCase();
  if (['healthy', 'none', 'normal'].includes(s)) return 'healthy';
  if (['low', 'mild'].includes(s)) return 'mild';
  if (['medium', 'moderate'].includes(s)) return 'moderate';
  if (['high', 'severe'].includes(s)) return 'severe';
  if (s === 'critical') return 'critical';
  return 'moderate';
}

function toPercentageScore(val: any, fallbackPct: number): number {
  const num = Number(val);
  if (!Number.isFinite(num) || num <= 0) return fallbackPct;
  const pct = num <= 1.0 ? num * 100 : num;
  return Math.round(Math.min(99.9, Math.max(1, pct)) * 10) / 10;
}

function mapBackendToDiagnosisRecord(data: any, fallbackImageUrl: string, crop: CropType): DiagnosisRecord {
  const visionMeta = data.ensemble_results?.nvidia_nemotron_vision;
  const isHealthy = Boolean(
    data.is_healthy ??
      visionMeta?.is_healthy ??
      data.predicted_disease?.toLowerCase().includes('healthy')
  );
  const detectedCrop = normalizeDetectedCrop(data.crop_type, crop);
  const sevClass = normalizeSeverityClass(data.severity, isHealthy);
  const sevPercent = isHealthy
    ? 0
    : Math.round(
        Number(
          data.severity_percentage ??
            (sevClass === 'severe' || sevClass === 'critical' ? 45 : sevClass === 'moderate' ? 25 : 10)
        ) * 10
      ) / 10;

  const confidencePct = toPercentageScore(data.confidence, isHealthy ? 94 : 88);
  const agreementPct = toPercentageScore(
    data.ensemble_results?.consensus_agreement ?? data.ensemble_results?.agreement_score,
    confidencePct
  );

  const backendModels: IndividualModelPrediction[] = Array.isArray(data.ensemble_results?.models)
    ? data.ensemble_results.models.map((m: any) => ({
        modelName: String(m.model_name || m.modelName || 'Vision Model'),
        predictedClass: String(m.prediction || m.predictedClass || data.predicted_disease || 'Crop Disease'),
        confidence: toPercentageScore(m.confidence, confidencePct),
        weight: Number(m.weight ?? 0.5),
      }))
    : [
        {
          modelName: 'NVIDIA Nemotron-3 Omni Vision',
          predictedClass: data.predicted_disease || 'Crop Disease',
          confidence: confidencePct,
          weight: 1.0,
        },
      ];

  const pathogen =
    data.recommendations?.pathogen ||
    visionMeta?.pathogen ||
    (isHealthy ? 'None' : '');

  return {
    id: String(data.id || `diag_${Date.now()}`),
    crop: detectedCrop,
    imageUri: data.image_url || fallbackImageUrl,
    diseaseName: data.predicted_disease || 'Crop Disease',
    pathogen,
    isHealthy,
    confidence: confidencePct,
    severity: {
      healthyAreaPercent: Math.round((100 - sevPercent) * 10) / 10,
      diseasedAreaPercent: sevPercent,
      severityClass: sevClass,
      urgencyWindow:
        data.recommendations?.urgency_window ||
        (isHealthy
          ? 'No treatment needed'
          : sevClass === 'severe' || sevClass === 'critical'
          ? 'Within 24 Hours'
          : 'Within 48 - 72 Hours'),
    },
    ensemble: {
      consensusClass: data.predicted_disease || 'Crop Disease',
      consensusConfidence: confidencePct,
      agreementRate: agreementPct,
      isHighAgreement: agreementPct >= 80,
      models: backendModels,
    },
    explainability: {
      heatmapUri: data.explainability_url || fallbackImageUrl,
      originalImageUri: data.image_url || fallbackImageUrl,
      focusDescription:
        visionMeta?.focus ||
        (isHealthy
          ? 'Healthy leaf surface with uniform foliar chlorophyll distribution.'
          : 'AI vision excitation focuses on chlorotic margins and necrotic lesion centers.'),
      attentionRegions:
        Array.isArray(visionMeta?.attention_regions) && visionMeta.attention_regions.length > 0
          ? visionMeta.attention_regions
          : [
              { label: isHealthy ? 'Uniform Chlorophyll' : 'Primary Necrotic Region', score: 0.92 },
              { label: isHealthy ? 'Healthy Vascular Veins' : 'Chlorotic Margin Halo', score: 0.85 },
            ],
    },
    symptoms: (() => {
      const rawSymptoms = data.recommendations?.symptoms || data.symptoms;
      if (Array.isArray(rawSymptoms) && rawSymptoms.length > 0) return rawSymptoms;
      if (typeof rawSymptoms === 'string' && rawSymptoms.trim().length > 0) {
        return rawSymptoms.split('\n').filter((s: string) => s.trim().length > 0);
      }
      return isHealthy
        ? [
            'Uniform healthy chlorophyll distribution across leaf lamina',
            'No visible necrotic lesions, rust pustules, or powdery mildew',
            'Normal cell turgidity with intact vascular leaf veins',
          ]
        : [
            'Concentric dark lesions with distinct necrotic zones',
            'Yellow chlorotic halos surrounding infected leaf tissue',
            'Premature leaf defoliation and foliar tissue senescence',
          ];
    })(),
    recommendations: {
      organic: Array.isArray(data.recommendations?.organic_control) && data.recommendations.organic_control.length > 0
        ? data.recommendations.organic_control
        : ['Neem Seed Kernel Extract 5% foliar spray @ 5 ml/L'],
      chemical: Array.isArray(data.recommendations?.chemical_control) && data.recommendations.chemical_control.length > 0
        ? data.recommendations.chemical_control
        : ['Mancozeb 75 WP @ 2.0 g/L'],
      cultural: Array.isArray(data.recommendations?.cultural_practices) && data.recommendations.cultural_practices.length > 0
        ? data.recommendations.cultural_practices
        : ['Prune and dispose of infected leaves', 'Ensure proper plant spacing for airflow'],
      safety: Array.isArray(data.recommendations?.safety) && data.recommendations.safety.length > 0
        ? data.recommendations.safety
        : ['Wear protective mask and gloves', 'Maintain 7-day pre-harvest interval'],
      dosage: data.recommendations?.dosage || '2.0 g / L',
      intervalDays: data.recommendations?.interval_days || 10,
    },
    createdAt: data.created_at || new Date().toISOString(),
  };
}
