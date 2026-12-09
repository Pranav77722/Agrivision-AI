import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  Image,
  useWindowDimensions,
} from 'react-native';
import {
  Gesture,
  GestureDetector,
  GestureHandlerRootView,
} from 'react-native-gesture-handler';
import Animated, {
  SharedValue,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { resolveMediaUri } from '../../utils/imageUtils';

export type ImageViewMode = 'original' | 'heatmap';

interface ZoomableImageModalProps {
  visible: boolean;
  onClose: () => void;
  originalUri: string;
  heatmapUri?: string;
  hasDistinctHeatmap?: boolean;
  initialMode?: ImageViewMode;
  title?: string;
  subtitle?: string;
  focusDescription?: string;
  onGenerateGradCam?: () => Promise<string | null>;
  onOpenExplainability?: () => void;
}

const MIN_SCALE = 1;
const MAX_SCALE = 5;

const SPRING_CONFIG = {
  damping: 20,
  stiffness: 220,
  mass: 0.75,
};

function clampWorklet(val: number, min: number, max: number): number {
  'worklet';
  return Math.min(Math.max(val, min), max);
}

interface ZoomGestureValues {
  scale: SharedValue<number>;
  savedScale: SharedValue<number>;
  translateX: SharedValue<number>;
  translateY: SharedValue<number>;
  savedX: SharedValue<number>;
  savedY: SharedValue<number>;
  stageWidth: number;
  stageHeight: number;
}

function buildZoomGesture(values: ZoomGestureValues) {
  const {
    scale,
    savedScale,
    translateX,
    translateY,
    savedX,
    savedY,
    stageWidth,
    stageHeight,
  } = values;

  const pinchGesture = Gesture.Pinch()
    .onUpdate((event) => {
      scale.value = clampWorklet(savedScale.value * event.scale, 0.9, MAX_SCALE);
    })
    .onEnd(() => {
      const clamped = clampWorklet(scale.value, MIN_SCALE, MAX_SCALE);
      if (clamped <= 1.05) {
        scale.value = withSpring(1, SPRING_CONFIG);
        savedScale.value = 1;
        translateX.value = withSpring(0, SPRING_CONFIG);
        translateY.value = withSpring(0, SPRING_CONFIG);
        savedX.value = 0;
        savedY.value = 0;
      } else {
        scale.value = withSpring(clamped, SPRING_CONFIG);
        savedScale.value = clamped;
        const maxX = (stageWidth * clamped - stageWidth) / 2;
        const maxY = (stageHeight * clamped - stageHeight) / 2;
        const cx = clampWorklet(translateX.value, -maxX, maxX);
        const cy = clampWorklet(translateY.value, -maxY, maxY);
        translateX.value = withSpring(cx, SPRING_CONFIG);
        translateY.value = withSpring(cy, SPRING_CONFIG);
        savedX.value = cx;
        savedY.value = cy;
      }
    });

  const panGesture = Gesture.Pan()
    .averageTouches(true)
    .onUpdate((event) => {
      if (scale.value <= 1.02) return;
      const maxX = (stageWidth * scale.value - stageWidth) / 2;
      const maxY = (stageHeight * scale.value - stageHeight) / 2;
      translateX.value = clampWorklet(savedX.value + event.translationX, -maxX, maxX);
      translateY.value = clampWorklet(savedY.value + event.translationY, -maxY, maxY);
    })
    .onEnd(() => {
      savedX.value = translateX.value;
      savedY.value = translateY.value;
    });

  const doubleTapGesture = Gesture.Tap()
    .numberOfTaps(2)
    .onEnd(() => {
      if (scale.value > 1.35) {
        scale.value = withSpring(1, SPRING_CONFIG);
        savedScale.value = 1;
        translateX.value = withSpring(0, SPRING_CONFIG);
        translateY.value = withSpring(0, SPRING_CONFIG);
        savedX.value = 0;
        savedY.value = 0;
      } else {
        scale.value = withSpring(2.5, SPRING_CONFIG);
        savedScale.value = 2.5;
      }
    });

  return Gesture.Simultaneous(doubleTapGesture, pinchGesture, panGesture);
}

interface ZoomableStageProps {
  uri: string;
  stageWidth: number;
  stageHeight: number;
  buttonZoomTarget: number;
  onLoadStart: () => void;
  onLoadEnd: () => void;
  onError: () => void;
}

const ZoomableStage: React.FC<ZoomableStageProps> = ({
  uri,
  stageWidth,
  stageHeight,
  buttonZoomTarget,
  onLoadStart,
  onLoadEnd,
  onError,
}) => {
  const gestureScale = useSharedValue(1);
  const savedScale = useSharedValue(1);
  const translateX = useSharedValue(0);
  const translateY = useSharedValue(0);
  const savedX = useSharedValue(0);
  const savedY = useSharedValue(0);
  const buttonZoom = useSharedValue(1);

  useEffect(() => {
    buttonZoom.value = withSpring(buttonZoomTarget, SPRING_CONFIG);
  }, [buttonZoomTarget, buttonZoom]);

  const composedGesture = useMemo(
    () =>
      buildZoomGesture({
        scale: gestureScale,
        savedScale,
        translateX,
        translateY,
        savedX,
        savedY,
        stageWidth,
        stageHeight,
      }),
    [gestureScale, savedScale, translateX, translateY, savedX, savedY, stageWidth, stageHeight]
  );

  const animatedImageStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: translateX.value },
      { translateY: translateY.value },
      { scale: clampWorklet(gestureScale.value * buttonZoom.value, 1, MAX_SCALE) },
    ],
  }));

  return (
    <GestureDetector gesture={composedGesture}>
      <Animated.View
        style={[
          styles.imageStage,
          { width: stageWidth, height: stageHeight },
          animatedImageStyle,
        ]}
      >
        <Image
          source={{ uri }}
          style={styles.fullImage}
          resizeMode="contain"
          onLoadStart={onLoadStart}
          onLoadEnd={onLoadEnd}
          onError={onError}
        />
      </Animated.View>
    </GestureDetector>
  );
};

const ActiveZoomViewer: React.FC<Omit<ZoomableImageModalProps, 'visible'>> = ({
  onClose,
  originalUri,
  heatmapUri,
  hasDistinctHeatmap = false,
  initialMode = 'original',
  title,
  subtitle,
  focusDescription,
  onGenerateGradCam,
  onOpenExplainability,
}) => {
  const { t } = useTranslation(['diagnosis', 'explainability', 'common']);
  const insets = useSafeAreaInsets();
  const { width: screenWidth, height: screenHeight } = useWindowDimensions();

  const resolvedOriginal = resolveMediaUri(originalUri);
  const resolvedHeatmap = resolveMediaUri(heatmapUri);
  const effectiveHeatmapReady = Boolean(
    resolvedHeatmap && (hasDistinctHeatmap || resolvedHeatmap !== resolvedOriginal)
  );

  const initialUri =
    initialMode === 'heatmap'
      ? resolvedHeatmap || resolvedOriginal
      : resolvedOriginal || resolvedHeatmap;

  const [viewMode, setViewMode] = useState<ImageViewMode>(initialMode);
  const [imageLoading, setImageLoading] = useState(Boolean(initialUri));
  const [imageError, setImageError] = useState(false);
  const [retryCount, setRetryCount] = useState(0);
  const [resetSeq, setResetSeq] = useState(0);
  const [generatingHeatmap, setGeneratingHeatmap] = useState(false);
  const [buttonZoomTarget, setButtonZoomTarget] = useState(1);

  const stageWidth = Math.max(screenWidth - 16, 260);
  const stageHeight = Math.max(screenHeight * 0.56, 280);

  const activeUri = useMemo(() => {
    if (viewMode === 'heatmap') {
      return resolvedHeatmap || resolvedOriginal;
    }
    return resolvedOriginal || resolvedHeatmap;
  }, [viewMode, resolvedHeatmap, resolvedOriginal]);

  const handleSelectMode = async (nextMode: ImageViewMode) => {
    setImageError(false);
    setViewMode(nextMode);
    setButtonZoomTarget(1);
    setResetSeq((s) => s + 1);
    setImageLoading(
      Boolean(nextMode === 'heatmap' ? resolvedHeatmap || resolvedOriginal : resolvedOriginal)
    );

    if (nextMode === 'heatmap' && !effectiveHeatmapReady && onGenerateGradCam) {
      setGeneratingHeatmap(true);
      try {
        await onGenerateGradCam();
      } finally {
        setGeneratingHeatmap(false);
      }
    }
  };

  const handleStepZoom = (delta: number) => {
    setButtonZoomTarget((prev) =>
      Math.round(Math.min(MAX_SCALE, Math.max(MIN_SCALE, prev + delta)) * 10) / 10
    );
  };

  const handleResetZoom = () => {
    setButtonZoomTarget(1);
    setResetSeq((s) => s + 1);
  };

  const handleTriggerGenerateGradCam = async () => {
    if (!onGenerateGradCam || generatingHeatmap) return;
    setGeneratingHeatmap(true);
    setViewMode('heatmap');
    try {
      await onGenerateGradCam();
      setImageError(false);
    } finally {
      setGeneratingHeatmap(false);
    }
  };

  return (
    <GestureHandlerRootView style={styles.backdrop}>
      {/* Top Frosted Header Bar */}
      <View style={[styles.topBar, { paddingTop: Math.max(insets.top + 10, 22) }]}>
        <View style={styles.titleBlock}>
          <Text numberOfLines={1} style={styles.modalTitle}>
            {title || t('diagnosis:resultsTitle')}
          </Text>
          {Boolean(subtitle) && (
            <Text numberOfLines={1} style={styles.modalSubtitle}>
              {subtitle}
            </Text>
          )}
        </View>

        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={t('common:close', { defaultValue: 'Close' })}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          style={styles.closeBtn}
          onPress={onClose}
        >
          <Ionicons name="close" size={24} color="#FFFFFF" />
        </TouchableOpacity>
      </View>

      {/* Interactive Zoom & Pan Canvas */}
      <View style={[styles.canvasArea, { height: stageHeight }]}>
        {activeUri ? (
          <ZoomableStage
            key={`${activeUri}_${retryCount}_${resetSeq}`}
            buttonZoomTarget={buttonZoomTarget}
            stageHeight={stageHeight}
            stageWidth={stageWidth}
            uri={activeUri}
            onError={() => {
              setImageLoading(false);
              setImageError(true);
            }}
            onLoadEnd={() => setImageLoading(false)}
            onLoadStart={() => {
              setImageLoading(true);
              setImageError(false);
            }}
          />
        ) : (
          <View style={styles.fallbackBox}>
            <Ionicons name="image-outline" size={44} color="#86EFAC" />
            <Text style={styles.fallbackTitle}>
              {t('diagnosis:imageUnavailable', {
                defaultValue: 'Leaf photo unavailable for this record',
              })}
            </Text>
          </View>
        )}

        {(imageLoading || generatingHeatmap) && !imageError && (
          <View pointerEvents="none" style={styles.loaderOverlay}>
            <ActivityIndicator size="large" color="#4ADE80" />
            <Text style={styles.loaderText}>
              {generatingHeatmap
                ? t('diagnosis:generatingGradCam', {
                    defaultValue: 'Generating Grad-CAM Heatmap...',
                  })
                : 'Loading photo...'}
            </Text>
          </View>
        )}

        {imageError && (
          <View style={styles.loaderOverlay}>
            <Ionicons name="cloud-offline-outline" size={40} color="#FBBF24" />
            <Text style={styles.loaderText}>
              {t('diagnosis:imageLoadFailed', {
                defaultValue: 'Unable to load image. Check network connection.',
              })}
            </Text>
            <TouchableOpacity
              style={styles.retryPill}
              onPress={() => {
                setImageError(false);
                setImageLoading(true);
                setRetryCount((c) => c + 1);
              }}
            >
              <Ionicons name="refresh" size={16} color="#0A140F" />
              <Text style={styles.retryPillText}>Retry</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Heatmap Legend Badge */}
        {viewMode === 'heatmap' && effectiveHeatmapReady && !imageError && (
          <View pointerEvents="none" style={styles.gradcamPill}>
            <View style={[styles.dot, { backgroundColor: '#EF4444' }]} />
            <Text style={styles.gradcamPillText}>Lesion Hotspot</Text>
            <View style={[styles.dot, { backgroundColor: '#F59E0B', marginLeft: 6 }]} />
            <Text style={styles.gradcamPillText}>Early Stress</Text>
            <View style={[styles.dot, { backgroundColor: '#3B82F6', marginLeft: 6 }]} />
            <Text style={styles.gradcamPillText}>Healthy</Text>
          </View>
        )}
      </View>

      {/* Bottom Dock: Photo / Grad-CAM Switcher + One-Handed Zoom Toolbar */}
      <View
        style={[
          styles.bottomDock,
          { paddingBottom: Math.max(insets.bottom + 14, 24) },
        ]}
      >
        {viewMode === 'heatmap' &&
          !effectiveHeatmapReady &&
          onGenerateGradCam &&
          !generatingHeatmap && (
            <TouchableOpacity
              style={styles.generateBanner}
              onPress={handleTriggerGenerateGradCam}
            >
              <Ionicons name="color-filter" size={18} color="#0A140F" />
              <Text style={styles.generateBannerText}>
                {t('diagnosis:generateGradCam', {
                  defaultValue: 'Generate Grad-CAM Overlay Photo',
                })}
              </Text>
            </TouchableOpacity>
          )}

        {viewMode === 'heatmap' && Boolean(focusDescription) && (
          <Text numberOfLines={2} style={styles.focusCaption}>
            {focusDescription}
          </Text>
        )}

        {/* Original vs Grad-CAM Segmented Switcher */}
        <View style={styles.modeSwitchTrack}>
          <TouchableOpacity
            activeOpacity={0.85}
            style={[
              styles.modeBtn,
              viewMode === 'original' && styles.modeBtnActive,
            ]}
            onPress={() => handleSelectMode('original')}
          >
            <Ionicons
              name="image-outline"
              size={16}
              color={viewMode === 'original' ? '#0A140F' : '#D1FAE5'}
            />
            <Text
              style={[
                styles.modeBtnText,
                viewMode === 'original' && styles.modeBtnTextActive,
              ]}
            >
              {t('diagnosis:leafPhoto', { defaultValue: 'Leaf Photo' })}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            activeOpacity={0.85}
            style={[
              styles.modeBtn,
              viewMode === 'heatmap' && styles.modeBtnActiveHeatmap,
            ]}
            onPress={() => handleSelectMode('heatmap')}
          >
            <Ionicons
              name="color-filter-outline"
              size={16}
              color={viewMode === 'heatmap' ? '#FFFFFF' : '#FDE68A'}
            />
            <Text
              style={[
                styles.modeBtnText,
                viewMode === 'heatmap' && styles.modeBtnTextActiveHeatmap,
              ]}
            >
              {t('diagnosis:gradCamPhoto', { defaultValue: 'Grad-CAM Photo' })}
            </Text>
          </TouchableOpacity>
        </View>

        {/* Zoom Controls & Optional Full Explainability Link */}
        <View style={styles.zoomBar}>
          <View style={styles.zoomBtnGroup}>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Zoom out"
              style={styles.zoomActionBtn}
              onPress={() => handleStepZoom(-0.7)}
            >
              <Ionicons name="remove" size={18} color="#FFFFFF" />
            </TouchableOpacity>

            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Reset zoom"
              style={styles.zoomResetBtn}
              onPress={handleResetZoom}
            >
              <Text style={styles.zoomResetText}>Reset</Text>
            </TouchableOpacity>

            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Zoom in"
              style={styles.zoomActionBtn}
              onPress={() => handleStepZoom(0.8)}
            >
              <Ionicons name="add" size={18} color="#FFFFFF" />
            </TouchableOpacity>
          </View>

          {onOpenExplainability ? (
            <TouchableOpacity
              style={styles.detailsLinkBtn}
              onPress={() => {
                onClose();
                onOpenExplainability();
              }}
            >
              <Text style={styles.detailsLinkText}>Region Breakdown</Text>
              <Ionicons name="arrow-forward" size={14} color="#4ADE80" />
            </TouchableOpacity>
          ) : (
            <Text style={styles.hintText}>
              {t('diagnosis:pinchToZoomHint', {
                defaultValue: 'Pinch or double-tap to zoom',
              })}
            </Text>
          )}
        </View>
      </View>
    </GestureHandlerRootView>
  );
};

export const ZoomableImageModal: React.FC<ZoomableImageModalProps> = ({
  visible,
  onClose,
  ...rest
}) => {
  if (!visible) return null;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      navigationBarTranslucent
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <ActiveZoomViewer onClose={onClose} {...rest} />
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(6, 13, 9, 0.96)',
    justifyContent: 'space-between',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingBottom: 10,
  },
  titleBlock: {
    flex: 1,
    paddingRight: 12,
  },
  modalTitle: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: '800',
  },
  modalSubtitle: {
    color: '#86EFAC',
    fontSize: 12,
    fontWeight: '600',
    marginTop: 2,
  },
  closeBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  canvasArea: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
    position: 'relative',
  },
  imageStage: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  fullImage: {
    width: '100%',
    height: '100%',
  },
  loaderOverlay: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(10, 20, 15, 0.78)',
    paddingHorizontal: 22,
    paddingVertical: 16,
    borderRadius: 16,
    gap: 10,
  },
  loaderText: {
    color: '#ECFEF2',
    fontSize: 13,
    fontWeight: '600',
    textAlign: 'center',
  },
  retryPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#4ADE80',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    marginTop: 4,
  },
  retryPillText: {
    color: '#0A140F',
    fontSize: 13,
    fontWeight: '800',
  },
  fallbackBox: {
    alignItems: 'center',
    gap: 10,
    padding: 24,
  },
  fallbackTitle: {
    color: '#D1FAE5',
    fontSize: 14,
    fontWeight: '600',
    textAlign: 'center',
  },
  gradcamPill: {
    position: 'absolute',
    bottom: 12,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(10, 20, 15, 0.84)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginRight: 5,
  },
  gradcamPillText: {
    color: '#F8FAFC',
    fontSize: 11,
    fontWeight: '600',
  },
  bottomDock: {
    paddingHorizontal: 18,
    paddingTop: 10,
    gap: 12,
    backgroundColor: 'rgba(10, 20, 15, 0.92)',
    borderTopWidth: 1,
    borderTopColor: 'rgba(74, 222, 128, 0.14)',
  },
  generateBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#4ADE80',
    paddingVertical: 10,
    borderRadius: 12,
  },
  generateBannerText: {
    color: '#0A140F',
    fontSize: 13,
    fontWeight: '800',
  },
  focusCaption: {
    color: '#D1FAE5',
    fontSize: 12,
    lineHeight: 17,
    textAlign: 'center',
  },
  modeSwitchTrack: {
    flexDirection: 'row',
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    borderRadius: 28,
    padding: 4,
    gap: 6,
  },
  modeBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 24,
  },
  modeBtnActive: {
    backgroundColor: '#4ADE80',
  },
  modeBtnActiveHeatmap: {
    backgroundColor: '#DC2626',
  },
  modeBtnText: {
    color: '#E2E8F0',
    fontSize: 13,
    fontWeight: '700',
  },
  modeBtnTextActive: {
    color: '#0A140F',
    fontWeight: '800',
  },
  modeBtnTextActiveHeatmap: {
    color: '#FFFFFF',
    fontWeight: '800',
  },
  zoomBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  zoomBtnGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    borderRadius: 20,
    padding: 3,
    gap: 4,
  },
  zoomActionBtn: {
    width: 34,
    height: 30,
    borderRadius: 15,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
  },
  zoomResetBtn: {
    paddingHorizontal: 10,
    height: 30,
    justifyContent: 'center',
    alignItems: 'center',
  },
  zoomResetText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  detailsLinkBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 6,
    paddingHorizontal: 10,
  },
  detailsLinkText: {
    color: '#4ADE80',
    fontSize: 12.5,
    fontWeight: '700',
  },
  hintText: {
    color: '#94A3B8',
    fontSize: 12,
    fontWeight: '500',
  },
});
