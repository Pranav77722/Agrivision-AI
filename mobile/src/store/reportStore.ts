import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { File } from 'expo-file-system';
import { DiagnosisRecord, FarmReport, UserProfile } from '../types';
import { firebaseAuthService, firebaseDbService } from '../services/firebase';
import { useDiagnosisStore } from './diagnosisStore';
import {
  reportPdfService,
  SaveToDeviceResult,
} from '../services/reportPdfService';
import { formatConfidence, formatDate } from '../utils/formatters';

interface ReportState {
  reports: FarmReport[];
  isSyncing: boolean;
  busyId: string | null;
  syncReports: () => Promise<void>;
  createOrReuseReport: (
    diagnosis: DiagnosisRecord,
    user?: UserProfile | null
  ) => Promise<{ report: FarmReport; pdfUri: string; createdNow: boolean }>;
  ensureReportPdf: (
    report: FarmReport,
    diagnoses: DiagnosisRecord[],
    user?: UserProfile | null
  ) => Promise<{ report: FarmReport; pdfUri: string }>;
  shareDiagnosisPdf: (
    diagnosis: DiagnosisRecord,
    user?: UserProfile | null
  ) => Promise<void>;
  saveDiagnosisPdfToDevice: (
    diagnosis: DiagnosisRecord,
    user?: UserProfile | null
  ) => Promise<SaveToDeviceResult>;
  shareExistingReport: (
    report: FarmReport,
    diagnoses: DiagnosisRecord[],
    user?: UserProfile | null
  ) => Promise<void>;
  saveExistingReportToDevice: (
    report: FarmReport,
    diagnoses: DiagnosisRecord[],
    user?: UserProfile | null
  ) => Promise<SaveToDeviceResult>;
  deleteReport: (id: string) => Promise<void>;
}

const REPORT_STORAGE_PREFIX = '@agrivision_farm_reports';

function getReportStorageKey(uid?: string | null): string {
  const cleanUid = uid || firebaseAuthService.getCurrentUser()?.uid || 'guest';
  return `${REPORT_STORAGE_PREFIX}_${cleanUid}`;
}

function mergeReports(primary: FarmReport[], secondary: FarmReport[]): FarmReport[] {
  const map = new Map<string, FarmReport>();
  for (const item of secondary) {
    if (item?.id) map.set(item.id, item);
  }
  for (const item of primary) {
    if (!item?.id) continue;
    const prev = map.get(item.id);
    const preferredPdfUri =
      item.pdfUri && reportPdfService.hasLocalPdf(item.pdfUri)
        ? item.pdfUri
        : prev?.pdfUri && reportPdfService.hasLocalPdf(prev.pdfUri)
        ? prev.pdfUri
        : undefined;
    map.set(item.id, { ...prev, ...item, pdfUri: preferredPdfUri });
  }
  return Array.from(map.values()).sort(
    (a, b) =>
      new Date(b.generatedDate || 0).getTime() - new Date(a.generatedDate || 0).getTime()
  );
}

function buildFallbackMessage(report: FarmReport, diagnosis?: DiagnosisRecord | null): string {
  const conf = formatConfidence(diagnosis?.confidence ?? report.confidence ?? 90);
  return `*AGRIVISION AI+ OFFICIAL ADVISORY REPORT*\nReport ID: #${report.id}\nFarmer: ${report.farmerName}\nCrop: ${String(report.crop).toUpperCase()}\nDiagnosed: ${report.disease} (${conf})\nSeverity: ${String(report.severity).toUpperCase()}\nDate: ${formatDate(report.generatedDate)}`;
}

async function persistReports(list: FarmReport[], uid?: string | null): Promise<void> {
  try {
    await AsyncStorage.setItem(getReportStorageKey(uid), JSON.stringify(list));
  } catch (err) {
    console.warn('Failed to persist reports locally:', err);
  }
}

export const useReportStore = create<ReportState>((set, get) => ({
  reports: [],
  isSyncing: false,
  busyId: null,

  syncReports: async () => {
    const uid = firebaseAuthService.getCurrentUser()?.uid;
    set({ isSyncing: true });
    try {
      const storedRaw = await AsyncStorage.getItem(getReportStorageKey(uid));
      const localList: FarmReport[] = storedRaw ? JSON.parse(storedRaw) : [];
      if (Array.isArray(localList) && localList.length > 0) {
        const sanitized = localList.map((r) => ({
          ...r,
          pdfUri:
            r.pdfUri && reportPdfService.hasLocalPdf(r.pdfUri) ? r.pdfUri : undefined,
        }));
        set({ reports: mergeReports(sanitized, get().reports) });
      }

      if (uid) {
        const remote = await firebaseDbService.getReports(30);
        if (remote.length > 0) {
          const merged = mergeReports(get().reports, remote);
          set({ reports: merged });
          await persistReports(merged, uid);
        }
      }
    } catch (err) {
      console.warn('Report sync notice:', err);
    } finally {
      set({ isSyncing: false });
    }
  },

  createOrReuseReport: async (diagnosis, user) => {
    const existing = get().reports.find((r) => r.diagnosisId === diagnosis.id);
    if (existing && existing.pdfUri && reportPdfService.hasLocalPdf(existing.pdfUri)) {
      return { report: existing, pdfUri: existing.pdfUri, createdNow: false };
    }

    const baseReport: FarmReport = existing || {
      id: `REP-${Math.floor(1000 + Math.random() * 9000)}`,
      diagnosisId: diagnosis.id,
      farmerName: user?.fullName || 'Farmer',
      crop: diagnosis.crop,
      disease: diagnosis.diseaseName,
      confidence: diagnosis.confidence,
      severity: diagnosis.severity.severityClass,
      generatedDate: new Date().toISOString(),
    };

    const ensured = await reportPdfService.ensurePdfFile({
      report: baseReport,
      diagnosis,
      user,
    });
    if (ensured.generatedHeatmapUri) {
      await useDiagnosisStore
        .getState()
        .updateDiagnosisExplainability(
          diagnosis.id,
          ensured.generatedHeatmapUri,
          ensured.generatedFocusDescription
        );
    }
    const finalReport: FarmReport = { ...baseReport, pdfUri: ensured.pdfUri };

    const updatedList = mergeReports([finalReport], get().reports);
    set({ reports: updatedList });
    await persistReports(updatedList);

    try {
      await firebaseDbService.saveReport(finalReport);
    } catch (err) {
      console.warn('Firestore saveReport notice:', err);
    }

    return { report: finalReport, pdfUri: ensured.pdfUri, createdNow: true };
  },

  ensureReportPdf: async (report, diagnoses, user) => {
    if (report.pdfUri && reportPdfService.hasLocalPdf(report.pdfUri)) {
      return { report, pdfUri: report.pdfUri };
    }

    const matchedDiagnosis =
      diagnoses.find((d) => d.id === report.diagnosisId) || null;
    const ensured = await reportPdfService.ensurePdfFile({
      report,
      diagnosis: matchedDiagnosis,
      user,
    });
    if (ensured.generatedHeatmapUri && matchedDiagnosis) {
      await useDiagnosisStore
        .getState()
        .updateDiagnosisExplainability(
          matchedDiagnosis.id,
          ensured.generatedHeatmapUri,
          ensured.generatedFocusDescription
        );
    }

    const updatedReport: FarmReport = { ...report, pdfUri: ensured.pdfUri };
    const updatedList = mergeReports([updatedReport], get().reports);
    set({ reports: updatedList });
    await persistReports(updatedList);
    return { report: updatedReport, pdfUri: ensured.pdfUri };
  },

  shareDiagnosisPdf: async (diagnosis, user) => {
    set({ busyId: diagnosis.id });
    try {
      const { report, pdfUri } = await get().createOrReuseReport(diagnosis, user);
      await reportPdfService.sharePdfFile(
        pdfUri,
        report,
        buildFallbackMessage(report, diagnosis)
      );
    } finally {
      set({ busyId: null });
    }
  },

  saveDiagnosisPdfToDevice: async (diagnosis, user) => {
    set({ busyId: diagnosis.id });
    try {
      const { report, pdfUri } = await get().createOrReuseReport(diagnosis, user);
      return await reportPdfService.savePdfToDevice(pdfUri, report);
    } finally {
      set({ busyId: null });
    }
  },

  shareExistingReport: async (report, diagnoses, user) => {
    set({ busyId: report.id });
    try {
      const { report: readyReport, pdfUri } = await get().ensureReportPdf(
        report,
        diagnoses,
        user
      );
      const matched = diagnoses.find((d) => d.id === readyReport.diagnosisId) || null;
      await reportPdfService.sharePdfFile(
        pdfUri,
        readyReport,
        buildFallbackMessage(readyReport, matched)
      );
    } finally {
      set({ busyId: null });
    }
  },

  saveExistingReportToDevice: async (report, diagnoses, user) => {
    set({ busyId: report.id });
    try {
      const { report: readyReport, pdfUri } = await get().ensureReportPdf(
        report,
        diagnoses,
        user
      );
      return await reportPdfService.savePdfToDevice(pdfUri, readyReport);
    } finally {
      set({ busyId: null });
    }
  },

  deleteReport: async (id) => {
    const target = get().reports.find((r) => r.id === id);
    if (target?.pdfUri) {
      try {
        const f = new File(target.pdfUri);
        if (f.exists) f.delete();
      } catch {
        // ignore local delete errors
      }
    }
    const updatedList = get().reports.filter((r) => r.id !== id);
    set({ reports: updatedList });
    await persistReports(updatedList);
    await firebaseDbService.deleteReport(id);
  },
}));
