import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Ionicons } from '@expo/vector-icons';
import { SafeArea } from '../../src/components/layout/SafeArea';
import { Header } from '../../src/components/layout/Header';
import { Card } from '../../src/components/ui/Card';
import { Badge } from '../../src/components/ui/Badge';
import { ProgressBar } from '../../src/components/ui/ProgressBar';
import { EmptyState } from '../../src/components/common/EmptyState';
import {
  AnimatedTabPane,
  SegmentedSlidingPill,
} from '../../src/components/common/TabTransition';
import {
  ImageViewMode,
  ZoomableImageModal,
} from '../../src/components/diagnosis/ZoomableImageModal';
import { useDiagnosisStore } from '../../src/store/diagnosisStore';
import { diagnosisService } from '../../src/services/diagnosisService';
import { useTheme } from '../../src/hooks/useTheme';
import { hasDistinctGradCam, resolveMediaUri } from '../../src/utils/imageUtils';

export default function ExplainabilityScreen() {
  const { t } = useTranslation(['explainability', 'diagnosis', 'common']);
  const theme = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const currentDiagnosis = useDiagnosisStore((s) => s.currentDiagnosis);
  const updateDiagnosisExplainability = useDiagnosisStore(
    (s) => s.updateDiagnosisExplainability
  );
  const [viewMode, setViewMode] = useState<ImageViewMode>('heatmap');
  const [zoomModalVisible, setZoomModalVisible] = useState(false);
  const [generatingHeatmap, setGeneratingHeatmap] = useState(false);

  if (!currentDiagnosis) {
    return (
      <SafeArea style={styles.safeArea}>
        <Header showBack title={t('explainability:title')} onBack={() => router.back()} />
        <EmptyState
          actionTitle="Scan Leaf"
          description="Run a crop diagnosis first to view Grad-CAM lesion heatmaps."
          icon="color-filter-outline"
          title="No Active Scan"
          onAction={() => router.replace('/(tabs)/diagnose' as any)}
        />
      </SafeArea>
    );
  }

  const explainability = currentDiagnosis.explainability;
  const originalUri = resolveMediaUri(
    explainability.originalImageUri || currentDiagnosis.imageUri
  );
  const heatmapUri = resolveMediaUri(explainability.heatmapUri) || originalUri;
  const hasHeatmap = hasDistinctGradCam(currentDiagnosis);
  const activeImageUri = viewMode === 'heatmap' ? heatmapUri : originalUri;

  const handleGenerateGradCam = async (): Promise<string | null> => {
    const sourceUri = originalUri || heatmapUri;
    if (!sourceUri) {
      Alert.alert(
        'Photo Unavailable',
        'Original crop image is missing so Grad-CAM cannot be computed.'
      );
      return null;
    }
    setGeneratingHeatmap(true);
    try {
      const generated = await diagnosisService.generateGradCamFromUri(sourceUri);
      await updateDiagnosisExplainability(
        currentDiagnosis.id,
        generated.heatmapUri,
        generated.focusDescription
      );
      setViewMode('heatmap');
      return generated.heatmapUri;
    } catch (err: any) {
      Alert.alert(
        'Grad-CAM Notice',
        err?.message || 'Unable to generate Grad-CAM heatmap right now.'
      );
      return null;
    } finally {
      setGeneratingHeatmap(false);
    }
  };

  return (
    <SafeArea style={styles.safeArea}>
      <Header
        showBack
        subtitle={currentDiagnosis.diseaseName}
        title={t('explainability:title')}
        onBack={() => router.back()}
      />

      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(insets.bottom + 28, 36) },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {/* Toggle Mode Segmented Control */}
        <SegmentedSlidingPill
          activeColor={theme.colors.primary}
          activeIndex={viewMode === 'heatmap' ? 0 : 1}
          containerStyle={[
            styles.toggleContainer,
            { backgroundColor: theme.colors.surface, borderColor: theme.colors.border },
          ]}
          optionCount={2}
          padding={4}
          pillStyle={styles.togglePill}
        >
          <TouchableOpacity
            accessibilityRole="tab"
            accessibilityState={{ selected: viewMode === 'heatmap' }}
            activeOpacity={0.85}
            style={styles.toggleTab}
            onPress={() => setViewMode('heatmap')}
          >
            <Text
              style={[
                styles.toggleText,
                { color: viewMode === 'heatmap' ? '#FFFFFF' : theme.colors.textSecondary },
              ]}
            >
              {t('explainability:gradCamView')}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            accessibilityRole="tab"
            accessibilityState={{ selected: viewMode === 'original' }}
            activeOpacity={0.85}
            style={styles.toggleTab}
            onPress={() => setViewMode('original')}
          >
            <Text
              style={[
                styles.toggleText,
                { color: viewMode === 'original' ? '#FFFFFF' : theme.colors.textSecondary },
              ]}
            >
              {t('explainability:originalImage')}
            </Text>
          </TouchableOpacity>
        </SegmentedSlidingPill>

        {/* Generate Grad-CAM button if older scan lacks distinct heatmap */}
        {!hasHeatmap && Boolean(originalUri) && (
          <TouchableOpacity
            activeOpacity={0.85}
            disabled={generatingHeatmap}
            style={[
              styles.generateBanner,
              {
                backgroundColor: theme.colors.primaryLight,
                borderColor: theme.colors.primary,
              },
            ]}
            onPress={handleGenerateGradCam}
          >
            {generatingHeatmap ? (
              <ActivityIndicator size="small" color={theme.colors.primary} />
            ) : (
              <Ionicons name="color-filter" size={18} color={theme.colors.primary} />
            )}
            <Text style={[styles.generateBannerText, { color: theme.colors.primary }]}>
              {generatingHeatmap
                ? t('diagnosis:generatingGradCam', {
                    defaultValue: 'Generating Grad-CAM Heatmap...',
                  })
                : t('diagnosis:generateGradCam', {
                    defaultValue: 'Generate Grad-CAM Overlay Photo',
                  })}
            </Text>
          </TouchableOpacity>
        )}

        {/* Tappable Heatmap / Original Visual Display */}
        <AnimatedTabPane
          direction={viewMode === 'heatmap' ? -1 : 1}
          paneKey={viewMode}
        >
          <TouchableOpacity
            activeOpacity={0.92}
            accessibilityRole="button"
            accessibilityLabel={t('diagnosis:tapToZoom', {
              defaultValue: 'Tap photo to zoom',
            })}
            style={[
              styles.imageCard,
              { backgroundColor: theme.isDark ? '#0B1710' : '#E7F0E4' },
            ]}
            onPress={() => setZoomModalVisible(true)}
          >
            <Image
              source={{ uri: activeImageUri }}
              style={styles.leafImage}
            />
            {viewMode === 'heatmap' && hasHeatmap && (
              <View pointerEvents="none" style={styles.heatmapLegend}>
                <View style={[styles.legendBox, { backgroundColor: '#EF4444' }]} />
                <Text style={styles.legendText}>{t('explainability:redZone')}</Text>
              </View>
            )}
            <View pointerEvents="none" style={styles.zoomHintPill}>
              <Ionicons name="expand-outline" size={14} color="#FFFFFF" />
              <Text style={styles.zoomHintText}>
                {t('diagnosis:tapToZoomShort', { defaultValue: 'Tap to Zoom' })}
              </Text>
            </View>
          </TouchableOpacity>
        </AnimatedTabPane>

        {/* Model Explanation Card */}
        <Card
          subtitle={t('explainability:verifiedByAgronomist')}
          title={t('explainability:whatAiSaw')}
          style={styles.card}
        >
          <Text style={[styles.focusDesc, { color: theme.colors.textPrimary }]}>
            {explainability.focusDescription}
          </Text>

          <Text style={[styles.generalDesc, { color: theme.colors.textSecondary }]}>
            {t('explainability:explanationDesc')}
          </Text>

          <View style={styles.colorKeyRow}>
            <View style={styles.colorKeyItem}>
              <View style={[styles.colorChip, { backgroundColor: '#EF4444' }]} />
              <Text style={[styles.colorKeyText, { color: theme.colors.textSecondary }]}>
                {t('explainability:redZone')}
              </Text>
            </View>

            <View style={styles.colorKeyItem}>
              <View style={[styles.colorChip, { backgroundColor: '#F59E0B' }]} />
              <Text style={[styles.colorKeyText, { color: theme.colors.textSecondary }]}>
                {t('explainability:yellowZone')}
              </Text>
            </View>

            <View style={styles.colorKeyItem}>
              <View style={[styles.colorChip, { backgroundColor: '#3B82F6' }]} />
              <Text style={[styles.colorKeyText, { color: theme.colors.textSecondary }]}>
                {t('explainability:blueZone')}
              </Text>
            </View>
          </View>
        </Card>

        {/* Attention Region Breakdown */}
        <Card title={t('explainability:modelConfidence')} style={styles.card}>
          {explainability.attentionRegions.map((region, idx) => (
            <View key={idx} style={styles.regionRow}>
              <View style={styles.regionHeader}>
                <Text style={[styles.regionLabel, { color: theme.colors.textPrimary }]}>
                  {region.label}
                </Text>
                <Badge
                  label={`${Math.round(region.score * 100)}%`}
                  variant="success"
                />
              </View>
              <ProgressBar
                color={theme.colors.secondary}
                height={6}
                progress={region.score * 100}
              />
            </View>
          ))}
        </Card>
      </ScrollView>

      <ZoomableImageModal
        focusDescription={explainability.focusDescription}
        hasDistinctHeatmap={hasHeatmap}
        heatmapUri={heatmapUri}
        initialMode={viewMode}
        originalUri={originalUri}
        subtitle={`${currentDiagnosis.crop.toUpperCase()} • Grad-CAM Explainability`}
        title={currentDiagnosis.diseaseName}
        visible={zoomModalVisible}
        onClose={() => setZoomModalVisible(false)}
        onGenerateGradCam={handleGenerateGradCam}
      />
    </SafeArea>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 40,
  },
  toggleContainer: {
    flexDirection: 'row',
    padding: 4,
    borderRadius: 24,
    borderWidth: 1,
    marginBottom: 16,
  },
  togglePill: {
    borderRadius: 20,
  },
  toggleTab: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 20,
    alignItems: 'center',
    zIndex: 2,
  },
  toggleText: {
    fontSize: 13,
    fontWeight: '700',
  },
  imageCard: {
    width: '100%',
    height: 280,
    borderRadius: 20,
    overflow: 'hidden',
    marginBottom: 16,
    position: 'relative',
  },
  generateBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 11,
    paddingHorizontal: 14,
    borderRadius: 14,
    borderWidth: 1,
    marginBottom: 12,
  },
  generateBannerText: {
    fontSize: 13,
    fontWeight: '800',
  },
  zoomHintPill: {
    position: 'absolute',
    bottom: 12,
    right: 12,
    backgroundColor: 'rgba(10, 20, 15, 0.8)',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.16)',
  },
  zoomHintText: {
    color: '#FFFFFF',
    fontSize: 11.5,
    fontWeight: '700',
  },
  leafImage: {
    width: '100%',
    height: '100%',
    resizeMode: 'cover',
  },
  heatmapLegend: {
    position: 'absolute',
    bottom: 12,
    left: 12,
    backgroundColor: 'rgba(0, 0, 0, 0.75)',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
  },
  legendBox: {
    width: 12,
    height: 12,
    borderRadius: 6,
  },
  legendText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600',
  },
  card: {
    marginVertical: 6,
  },
  focusDesc: {
    fontSize: 15,
    fontWeight: '700',
    lineHeight: 22,
    marginBottom: 10,
  },
  generalDesc: {
    fontSize: 13,
    lineHeight: 20,
    marginBottom: 16,
  },
  colorKeyRow: {
    gap: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: 'rgba(150, 150, 150, 0.15)',
  },
  colorKeyItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  colorChip: {
    width: 14,
    height: 14,
    borderRadius: 7,
  },
  colorKeyText: {
    fontSize: 12,
    fontWeight: '600',
  },
  regionRow: {
    marginBottom: 12,
  },
  regionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  regionLabel: {
    fontSize: 14,
    fontWeight: '600',
  },
});
