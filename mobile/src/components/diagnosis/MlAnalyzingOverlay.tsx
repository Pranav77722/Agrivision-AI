import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withRepeat,
  withSequence,
  withTiming,
  Easing,
} from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../hooks/useTheme';

const PIPELINE_STEPS = [
  {
    key: 'foliage',
    label: 'Checking leaf clarity & botanical foliage...',
    icon: 'leaf-outline' as const,
  },
  {
    key: 'classifier',
    label: 'ML Model Analyzing 133 crop & disease classes (Sarox ONNX)...',
    icon: 'hardware-chip-outline' as const,
  },
  {
    key: 'heatmap',
    label: 'Mapping Grad-CAM lesion regions & severity %...',
    icon: 'scan-outline' as const,
  },
  {
    key: 'cloud',
    label: 'Saving diagnosis & media to Cloudinary + Firebase...',
    icon: 'cloud-upload-outline' as const,
  },
];

interface ScanLineProps {
  visible: boolean;
  height?: number;
}

export const LeafScanLaserOverlay: React.FC<ScanLineProps> = ({
  visible,
  height = 300,
}) => {
  const translateY = useSharedValue(14);
  const pulse = useSharedValue(0.65);

  useEffect(() => {
    if (!visible) return;
    translateY.value = 14;
    translateY.value = withRepeat(
      withSequence(
        withTiming(Math.max(height - 26, 40), {
          duration: 1500,
          easing: Easing.inOut(Easing.cubic),
        }),
        withTiming(14, {
          duration: 1500,
          easing: Easing.inOut(Easing.cubic),
        })
      ),
      -1,
      false
    );
    pulse.value = withRepeat(
      withSequence(
        withTiming(1, { duration: 750 }),
        withTiming(0.55, { duration: 750 })
      ),
      -1,
      false
    );
  }, [visible, height, translateY, pulse]);

  const beamStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: translateY.value }],
    opacity: pulse.value,
  }));

  if (!visible) return null;

  return (
    <View pointerEvents="none" style={styles.overlayWrap}>
      <View style={styles.tintBackdrop} />
      <View style={[styles.corner, styles.tl]} />
      <View style={[styles.corner, styles.tr]} />
      <View style={[styles.corner, styles.bl]} />
      <View style={[styles.corner, styles.br]} />
      <Animated.View style={[styles.laserContainer, beamStyle]}>
        <View style={styles.laserHalo} />
        <View style={styles.laserCore} />
      </Animated.View>
      <View style={styles.liveTag}>
        <View style={styles.liveDot} />
        <Text style={styles.liveTagText}>ML Model Analyzing</Text>
      </View>
    </View>
  );
};

interface MlStageStepperProps {
  active: boolean;
}

const ActiveStageStepper: React.FC = () => {
  const theme = useTheme();
  const [stepIndex, setStepIndex] = useState(0);
  const haloScale = useSharedValue(1);

  useEffect(() => {
    const interval = setInterval(() => {
      setStepIndex((prev) => (prev < PIPELINE_STEPS.length - 1 ? prev + 1 : prev));
    }, 2600);

    haloScale.value = withRepeat(
      withSequence(
        withTiming(1.16, { duration: 700, easing: Easing.inOut(Easing.ease) }),
        withTiming(1, { duration: 700, easing: Easing.inOut(Easing.ease) })
      ),
      -1,
      false
    );

    return () => clearInterval(interval);
  }, [haloScale]);

  const haloStyle = useAnimatedStyle(() => ({
    transform: [{ scale: haloScale.value }],
  }));

  return (
    <View
      style={[
        styles.stepperCard,
        {
          backgroundColor: theme.colors.primaryLight,
          borderColor: theme.colors.primary,
        },
      ]}
    >
      <View style={styles.stepperHeader}>
        <Animated.View
          style={[
            styles.pulseBadge,
            { backgroundColor: theme.colors.primary },
            haloStyle,
          ]}
        >
          <Ionicons name="hardware-chip" size={18} color="#FFFFFF" />
        </Animated.View>
        <View style={styles.headerTextWrap}>
          <Text style={[styles.stepperTitle, { color: theme.colors.primary }]}>
            ML Model Analyzing...
          </Text>
          <Text style={[styles.stepperSub, { color: theme.colors.textSecondary }]}>
            Evaluating live leaf features & crop pathology pipeline
          </Text>
        </View>
      </View>

      <View style={styles.stepsList}>
        {PIPELINE_STEPS.map((st, idx) => {
          const isDone = idx < stepIndex;
          const isCurrent = idx === stepIndex;
          return (
            <View key={st.key} style={styles.stepRow}>
              <Ionicons
                name={isDone ? 'checkmark-circle' : isCurrent ? st.icon : 'ellipse-outline'}
                size={16}
                color={
                  isDone || isCurrent ? theme.colors.primary : theme.colors.textMuted
                }
              />
              <Text
                style={[
                  styles.stepText,
                  {
                    color: isDone || isCurrent
                      ? theme.colors.textPrimary
                      : theme.colors.textMuted,
                    fontWeight: isCurrent ? '700' : '500',
                  },
                ]}
              >
                {st.label}
              </Text>
            </View>
          );
        })}
      </View>
    </View>
  );
};

export const MlStageStepper: React.FC<MlStageStepperProps> = ({ active }) => {
  if (!active) return null;
  return <ActiveStageStepper />;
};

const styles = StyleSheet.create({
  overlayWrap: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    justifyContent: 'flex-start',
  },
  tintBackdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(10, 25, 15, 0.24)',
  },
  corner: {
    position: 'absolute',
    width: 28,
    height: 28,
    borderColor: '#4ADE80',
  },
  tl: {
    top: 12,
    left: 12,
    borderTopWidth: 3.5,
    borderLeftWidth: 3.5,
    borderTopLeftRadius: 10,
  },
  tr: {
    top: 12,
    right: 12,
    borderTopWidth: 3.5,
    borderRightWidth: 3.5,
    borderTopRightRadius: 10,
  },
  bl: {
    bottom: 12,
    left: 12,
    borderBottomWidth: 3.5,
    borderLeftWidth: 3.5,
    borderBottomLeftRadius: 10,
  },
  br: {
    bottom: 12,
    right: 12,
    borderBottomWidth: 3.5,
    borderRightWidth: 3.5,
    borderBottomRightRadius: 10,
  },
  laserContainer: {
    width: '100%',
    alignItems: 'center',
  },
  laserHalo: {
    width: '92%',
    height: 16,
    borderRadius: 8,
    backgroundColor: 'rgba(74, 222, 128, 0.28)',
    marginBottom: -9,
  },
  laserCore: {
    width: '94%',
    height: 3,
    borderRadius: 2,
    backgroundColor: '#4ADE80',
  },
  liveTag: {
    position: 'absolute',
    bottom: 14,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: 'rgba(11, 25, 16, 0.84)',
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(74, 222, 128, 0.4)',
  },
  liveDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#4ADE80',
  },
  liveTagText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  stepperCard: {
    padding: 16,
    borderRadius: 16,
    borderWidth: 1.5,
    marginBottom: 18,
  },
  stepperHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 12,
  },
  pulseBadge: {
    width: 38,
    height: 38,
    borderRadius: 19,
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerTextWrap: {
    flex: 1,
  },
  stepperTitle: {
    fontSize: 15,
    fontWeight: '800',
  },
  stepperSub: {
    fontSize: 12,
    marginTop: 2,
  },
  stepsList: {
    gap: 8,
    paddingLeft: 4,
  },
  stepRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  stepText: {
    fontSize: 12.5,
    flex: 1,
    lineHeight: 17,
  },
});
