import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { Ionicons } from '@expo/vector-icons';
import { DiagnosisRecord } from '../../types';
import { useTheme } from '../../hooks/useTheme';
import { useDiagnosisStore } from '../../store/diagnosisStore';
import { diagnosisService } from '../../services/diagnosisService';
import { Card } from '../ui/Card';
import { Badge } from '../ui/Badge';
import { ProgressBar } from '../ui/ProgressBar';
import { formatConfidence } from '../../utils/formatters';
import { hasDistinctGradCam, resolveMediaUri } from '../../utils/imageUtils';
import { ImageViewMode, ZoomableImageModal } from './ZoomableImageModal';

interface ResultCardProps {
  diagnosis: DiagnosisRecord;
  onOpenExplainability?: () => void;
}

export const ResultCard: React.FC<ResultCardProps> = ({
  diagnosis,
  onOpenExplainability,
}) => {
  const { t } = useTranslation('diagnosis');
  const theme = useTheme();
  const updateDiagnosisExplainability = useDiagnosisStore(
    (s) => s.updateDiagnosisExplainability
  );

  const [previewMode, setPreviewMode] = useState<ImageViewMode>('original');
  const [zoomModalVisible, setZoomModalVisible] = useState(false);
  const [imageLoading, setImageLoading] = useState(false);
  const [imageError, setImageError] = useState(false);
  const [retryCount, setRetryCount] = useState(0);
  const [generatingHeatmap, setGeneratingHeatmap] = useState(false);

  const originalUri = resolveMediaUri(
    diagnosis.explainability?.originalImageUri || diagnosis.imageUri
  );
  const heatmapUri = resolveMediaUri(diagnosis.explainability?.heatmapUri);
  const hasHeatmap = hasDistinctGradCam(diagnosis);

  const activeImageUri =
    previewMode === 'heatmap'
      ? heatmapUri || originalUri
      : originalUri || heatmapUri;

  const severityVariant =
    diagnosis.severity.severityClass === 'healthy' ||
    diagnosis.severity.severityClass === 'mild'
      ? 'success'
      : diagnosis.severity.severityClass === 'moderate'
      ? 'warning'
      : 'danger';

  const confidencePercent =
    diagnosis.confidence <= 1 ? diagnosis.confidence * 100 : diagnosis.confidence;

  const primaryTreatment =
    diagnosis.recommendations?.chemical?.[0] ||
    diagnosis.recommendations?.organic?.[0] ||
    '';

  const cropDisplay = t(`crops.${diagnosis.crop}` as any, {
    defaultValue: diagnosis.crop,
  });

  const handleGenerateGradCam = async (): Promise<string | null> => {
    const sourceUri = originalUri || heatmapUri;
    if (!sourceUri) {
      Alert.alert(
        'Photo Unavailable',
        'Original crop image is unavailable to generate a Grad-CAM heatmap.'
      );
      return null;
    }
    setGeneratingHeatmap(true);
    try {
      const generated = await diagnosisService.generateGradCamFromUri(sourceUri);
      await updateDiagnosisExplainability(
        diagnosis.id,
        generated.heatmapUri,
        generated.focusDescription
      );
      setImageError(false);
      return generated.heatmapUri;
    } catch (err: any) {
      Alert.alert(
        'Grad-CAM Notice',
        err?.message || 'Could not generate Grad-CAM heatmap right now.'
      );
      return null;
    } finally {
      setGeneratingHeatmap(false);
    }
  };

  const handleSwitchMode = async (mode: ImageViewMode) => {
    setImageError(false);
    setPreviewMode(mode);
    if (mode === 'heatmap' && !hasHeatmap && originalUri && !generatingHeatmap) {
      await handleGenerateGradCam();
    }
  };

  return (
    <>
      <Card style={styles.card}>
        {/* Tappable Image Preview */}
        <TouchableOpacity
          activeOpacity={0.93}
          accessibilityRole="button"
          accessibilityLabel={t('tapToZoom', {
            defaultValue: 'Tap leaf photo to zoom',
          })}
          style={[
            styles.imageContainer,
            { backgroundColor: theme.isDark ? '#0B1710' : '#E7F0E4' },
          ]}
          onPress={() => setZoomModalVisible(true)}
        >
          {activeImageUri && !imageError ? (
            <Image
              key={`${activeImageUri}_${retryCount}`}
              source={{ uri: activeImageUri }}
              style={styles.image}
              onLoadStart={() => {
                setImageLoading(true);
                setImageError(false);
              }}
              onLoadEnd={() => setImageLoading(false)}
              onError={() => {
                setImageLoading(false);
                setImageError(true);
              }}
            />
          ) : (
            <View style={styles.fallbackContainer}>
              <Ionicons
                name={imageError ? 'cloud-offline-outline' : 'leaf-outline'}
                size={40}
                color={theme.colors.primary}
              />
              <Text style={[styles.fallbackText, { color: theme.colors.textSecondary }]}>
                {imageError
                  ? t('imageLoadFailed', {
                      defaultValue: 'Unable to load saved image',
                    })
                  : t('imageUnavailable', {
                      defaultValue: 'Crop image unavailable',
                    })}
              </Text>
              {Boolean(activeImageUri) && imageError && (
                <TouchableOpacity
                  style={[styles.retryBtn, { backgroundColor: theme.colors.primary }]}
                  onPress={(e) => {
                    e.stopPropagation?.();
                    setImageError(false);
                    setImageLoading(true);
                    setRetryCount((c) => c + 1);
                  }}
                >
                  <Ionicons name="refresh" size={14} color="#FFFFFF" />
                  <Text style={styles.retryBtnText}>Retry</Text>
                </TouchableOpacity>
              )}
            </View>
          )}

          {(imageLoading || generatingHeatmap) && !imageError && (
            <View pointerEvents="none" style={styles.loadingOverlay}>
              <ActivityIndicator size="small" color="#4ADE80" />
              <Text style={styles.loadingText}>
                {generatingHeatmap
                  ? t('generatingGradCam', {
                      defaultValue: 'Generating Grad-CAM...',
                    })
                  : 'Loading photo...'}
              </Text>
            </View>
          )}

          {/* Severity Badge Overlay */}
          <View pointerEvents="none" style={styles.badgeOverlay}>
            <Badge
              label={diagnosis.severity.severityClass.toUpperCase()}
              variant={severityVariant}
            />
          </View>

          {/* Active Photo Type Pill (Bottom Left) */}
          {Boolean(activeImageUri) && !imageError && (
            <View pointerEvents="none" style={styles.modeTagOverlay}>
              <Ionicons
                name={previewMode === 'heatmap' ? 'flame-outline' : 'image-outline'}
                size={13}
                color={previewMode === 'heatmap' ? '#FCA5A5' : '#86EFAC'}
              />
              <Text style={styles.modeTagText}>
                {previewMode === 'heatmap'
                  ? hasHeatmap
                    ? t('gradCamPhoto', { defaultValue: 'Grad-CAM Photo' })
                    : 'Grad-CAM Pending'
                  : t('leafPhoto', { defaultValue: 'Leaf Photo' })}
              </Text>
            </View>
          )}

          {/* Tap-to-Zoom Cue Pill (Bottom Right) */}
          <View pointerEvents="none" style={styles.zoomHintPill}>
            <Ionicons name="expand-outline" size={14} color="#FFFFFF" />
            <Text style={styles.zoomHintText}>
              {t('tapToZoomShort', { defaultValue: 'Tap to Zoom' })}
            </Text>
          </View>
        </TouchableOpacity>

        {/* Inline Original / Grad-CAM + Fullscreen Zoom Bar */}
        <View
          style={[
            styles.photoToolbar,
            {
              backgroundColor: theme.isDark ? '#0F1E16' : '#F2F7F0',
              borderBottomColor: theme.colors.border,
            },
          ]}
        >
          <View style={styles.modePillsRow}>
            <TouchableOpacity
              activeOpacity={0.85}
              style={[
                styles.modePill,
                {
                  backgroundColor:
                    previewMode === 'original'
                      ? theme.colors.primary
                      : theme.colors.surface,
                  borderColor:
                    previewMode === 'original'
                      ? theme.colors.primary
                      : theme.colors.border,
                },
              ]}
              onPress={() => handleSwitchMode('original')}
            >
              <Ionicons
                name="image-outline"
                size={15}
                color={
                  previewMode === 'original' ? '#FFFFFF' : theme.colors.textSecondary
                }
              />
              <Text
                style={[
                  styles.modePillText,
                  {
                    color:
                      previewMode === 'original'
                        ? '#FFFFFF'
                        : theme.colors.textPrimary,
                  },
                ]}
              >
                {t('leafPhoto', { defaultValue: 'Leaf Photo' })}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              activeOpacity={0.85}
              disabled={generatingHeatmap}
              style={[
                styles.modePill,
                {
                  backgroundColor:
                    previewMode === 'heatmap' ? '#DC2626' : theme.colors.surface,
                  borderColor:
                    previewMode === 'heatmap' ? '#DC2626' : theme.colors.border,
                },
              ]}
              onPress={() => handleSwitchMode('heatmap')}
            >
              {generatingHeatmap ? (
                <ActivityIndicator
                  size="small"
                  color={previewMode === 'heatmap' ? '#FFFFFF' : theme.colors.primary}
                />
              ) : (
                <Ionicons
                  name="color-filter-outline"
                  size={15}
                  color={
                    previewMode === 'heatmap' ? '#FFFFFF' : '#DC2626'
                  }
                />
              )}
              <Text
                style={[
                  styles.modePillText,
                  {
                    color:
                      previewMode === 'heatmap'
                        ? '#FFFFFF'
                        : theme.colors.textPrimary,
                  },
                ]}
              >
                {t('gradCamPhoto', { defaultValue: 'Grad-CAM' })}
              </Text>
            </TouchableOpacity>
          </View>

          <TouchableOpacity
            activeOpacity={0.85}
            style={[
              styles.fullscreenBtn,
              {
                backgroundColor: theme.colors.surface,
                borderColor: theme.colors.border,
              },
            ]}
            onPress={() => setZoomModalVisible(true)}
          >
            <Ionicons name="search-outline" size={15} color={theme.colors.primary} />
            <Text style={[styles.fullscreenBtnText, { color: theme.colors.primary }]}>
              Zoom
            </Text>
          </TouchableOpacity>
        </View>

        <View style={styles.details}>
          <Text style={[styles.cropLabel, { color: theme.colors.primary }]}>
            {cropDisplay.toUpperCase()}
          </Text>
          <Text style={[styles.diseaseTitle, { color: theme.colors.textPrimary }]}>
            {diagnosis.diseaseName}
          </Text>

          {Boolean(diagnosis.pathogen && diagnosis.pathogen.toLowerCase() !== 'none') && (
            <Text style={[styles.pathogenText, { color: theme.colors.textSecondary }]}>
              Pathogen: {diagnosis.pathogen}
            </Text>
          )}

          <View style={styles.confidenceSection}>
            <View style={styles.confidenceRow}>
              <Text style={[styles.confidenceLabel, { color: theme.colors.textSecondary }]}>
                {t('confidence', { defaultValue: 'ML Confidence' })}
              </Text>
              <Text style={[styles.confidenceValue, { color: theme.colors.primary }]}>
                {formatConfidence(confidencePercent)}
              </Text>
            </View>
            <ProgressBar
              color={diagnosis.isHealthy ? theme.colors.success : theme.colors.secondary}
              height={8}
              progress={confidencePercent}
            />
          </View>

          <View
            style={[
              styles.metricsStrip,
              {
                backgroundColor: theme.isDark ? '#0F172A' : '#F8FAFC',
                borderColor: theme.colors.border,
              },
            ]}
          >
            <View style={styles.metricCell}>
              <Text style={[styles.metricLabel, { color: theme.colors.textMuted }]}>
                Affected Area
              </Text>
              <Text
                style={[
                  styles.metricValue,
                  { color: diagnosis.isHealthy ? theme.colors.success : theme.colors.danger },
                ]}
              >
                {diagnosis.severity.diseasedAreaPercent}%
              </Text>
            </View>
            <View style={[styles.metricDivider, { backgroundColor: theme.colors.border }]} />
            <View style={styles.metricCell}>
              <Text style={[styles.metricLabel, { color: theme.colors.textMuted }]}>
                Action Window
              </Text>
              <Text
                numberOfLines={1}
                style={[styles.metricValue, { color: theme.colors.textPrimary }]}
              >
                {diagnosis.severity.urgencyWindow}
              </Text>
            </View>
          </View>

          <View style={styles.section}>
            <Text style={[styles.sectionHeader, { color: theme.colors.textPrimary }]}>
              {t('symptomsTitle')}
            </Text>
            {diagnosis.symptoms.map((symptom, index) => (
              <View key={index} style={styles.bulletRow}>
                <Ionicons
                  name="ellipse"
                  size={6}
                  color={theme.colors.warning}
                  style={styles.bulletIcon}
                />
                <Text style={[styles.symptomText, { color: theme.colors.textSecondary }]}>
                  {symptom}
                </Text>
              </View>
            ))}
          </View>

          {Boolean(primaryTreatment) && (
            <View
              style={[
                styles.treatmentBox,
                {
                  backgroundColor: theme.isDark ? '#052E16' : '#F0FDF4',
                  borderColor: theme.isDark ? '#166534' : '#BBF7D0',
                },
              ]}
            >
              <Text style={[styles.treatmentLabel, { color: theme.colors.primary }]}>
                Recommended Action ({diagnosis.recommendations.dosage})
              </Text>
              <Text style={[styles.treatmentText, { color: theme.colors.textPrimary }]}>
                {primaryTreatment}
              </Text>
            </View>
          )}
        </View>
      </Card>

      <ZoomableImageModal
        focusDescription={diagnosis.explainability?.focusDescription}
        hasDistinctHeatmap={hasHeatmap}
        heatmapUri={heatmapUri}
        initialMode={previewMode}
        originalUri={originalUri}
        subtitle={`${cropDisplay} • ${formatConfidence(confidencePercent)} ML Confidence`}
        title={diagnosis.diseaseName}
        visible={zoomModalVisible}
        onClose={() => setZoomModalVisible(false)}
        onGenerateGradCam={handleGenerateGradCam}
        onOpenExplainability={onOpenExplainability}
      />
    </>
  );
};

const styles = StyleSheet.create({
  card: {
    padding: 0,
    overflow: 'hidden',
  },
  imageContainer: {
    width: '100%',
    height: 248,
    position: 'relative',
    justifyContent: 'center',
    alignItems: 'center',
  },
  image: {
    width: '100%',
    height: '100%',
    resizeMode: 'cover',
  },
  fallbackContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
    gap: 8,
  },
  fallbackText: {
    fontSize: 13,
    fontWeight: '600',
    textAlign: 'center',
  },
  retryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 16,
    marginTop: 4,
  },
  retryBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  loadingOverlay: {
    position: 'absolute',
    backgroundColor: 'rgba(10, 20, 15, 0.72)',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  loadingText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600',
  },
  badgeOverlay: {
    position: 'absolute',
    top: 12,
    right: 12,
  },
  modeTagOverlay: {
    position: 'absolute',
    bottom: 12,
    left: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(10, 20, 15, 0.78)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 16,
  },
  modeTagText: {
    color: '#FFFFFF',
    fontSize: 11.5,
    fontWeight: '700',
  },
  zoomHintPill: {
    position: 'absolute',
    bottom: 12,
    right: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(10, 20, 15, 0.8)',
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.16)',
  },
  zoomHintText: {
    color: '#FFFFFF',
    fontSize: 11.5,
    fontWeight: '700',
  },
  photoToolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1,
    gap: 8,
  },
  modePillsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  modePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 20,
    borderWidth: 1,
  },
  modePillText: {
    fontSize: 12,
    fontWeight: '700',
  },
  fullscreenBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 20,
    borderWidth: 1,
  },
  fullscreenBtnText: {
    fontSize: 12,
    fontWeight: '800',
  },
  details: {
    padding: 16,
  },
  cropLabel: {
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.5,
    marginBottom: 4,
  },
  diseaseTitle: {
    fontSize: 20,
    fontWeight: '800',
    lineHeight: 26,
    marginBottom: 4,
  },
  pathogenText: {
    fontSize: 13,
    fontStyle: 'italic',
    marginBottom: 12,
  },
  confidenceSection: {
    marginTop: 6,
    marginBottom: 14,
  },
  confidenceRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  confidenceLabel: {
    fontSize: 13,
    fontWeight: '600',
  },
  confidenceValue: {
    fontSize: 14,
    fontWeight: '800',
  },
  metricsStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    marginBottom: 14,
  },
  metricCell: {
    flex: 1,
  },
  metricDivider: {
    width: 1,
    height: 28,
    marginHorizontal: 10,
  },
  metricLabel: {
    fontSize: 11,
    fontWeight: '600',
    marginBottom: 2,
  },
  metricValue: {
    fontSize: 13,
    fontWeight: '700',
  },
  section: {
    marginTop: 4,
  },
  sectionHeader: {
    fontSize: 14,
    fontWeight: '700',
    marginBottom: 8,
  },
  bulletRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 6,
  },
  bulletIcon: {
    marginTop: 6,
    marginRight: 8,
  },
  symptomText: {
    fontSize: 13,
    lineHeight: 18,
    flex: 1,
  },
  treatmentBox: {
    marginTop: 14,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  treatmentLabel: {
    fontSize: 11.5,
    fontWeight: '800',
    marginBottom: 4,
    textTransform: 'uppercase',
  },
  treatmentText: {
    fontSize: 13,
    fontWeight: '600',
    lineHeight: 18,
  },
});
