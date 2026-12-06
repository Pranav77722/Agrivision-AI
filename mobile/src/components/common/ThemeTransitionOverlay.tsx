import React, { useLayoutEffect, useRef } from 'react';
import { StyleSheet, useWindowDimensions } from 'react-native';
import Animated, {
  Easing,
  interpolate,
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useTheme } from '../../hooks/useTheme';

/** Global animated crossfade & light/dark wave overlay whenever theme.isDark changes. */
export const ThemeTransitionOverlay: React.FC = () => {
  const theme = useTheme();
  const { width, height } = useWindowDimensions();
  const isFirstRenderRef = useRef(true);
  const prevIsDarkRef = useRef(theme.isDark);

  // 0 = outgoing light, 1 = outgoing dark
  const outgoingDark = useSharedValue(theme.isDark ? 1 : 0);
  // 0 = incoming light (warm amber glow), 1 = incoming dark (emerald lunar glow)
  const incomingDark = useSharedValue(theme.isDark ? 1 : 0);
  const veilOpacity = useSharedValue(0);
  const waveProgress = useSharedValue(1);

  useLayoutEffect(() => {
    if (isFirstRenderRef.current) {
      isFirstRenderRef.current = false;
      prevIsDarkRef.current = theme.isDark;
      return;
    }

    if (prevIsDarkRef.current === theme.isDark) {
      return;
    }

    const wasDark = prevIsDarkRef.current;
    prevIsDarkRef.current = theme.isDark;

    outgoingDark.value = wasDark ? 1 : 0;
    incomingDark.value = theme.isDark ? 1 : 0;

    veilOpacity.value = 0.92;
    veilOpacity.value = withTiming(0, {
      duration: 380,
      easing: Easing.out(Easing.cubic),
    });

    waveProgress.value = 0;
    waveProgress.value = withTiming(1, {
      duration: 460,
      easing: Easing.out(Easing.cubic),
    });
  }, [theme.isDark, outgoingDark, incomingDark, veilOpacity, waveProgress]);

  const veilStyle = useAnimatedStyle(() => ({
    opacity: veilOpacity.value,
    backgroundColor: interpolateColor(
      outgoingDark.value,
      [0, 1],
      ['#F7F9F7', '#0A140F']
    ),
  }));

  const maxRadius = Math.max(width, height) * 1.45;
  const waveStyle = useAnimatedStyle(() => {
    const scale = interpolate(waveProgress.value, [0, 1], [0.15, maxRadius / 110]);
    const opacity = interpolate(waveProgress.value, [0, 0.2, 1], [0, 0.24, 0]);
    return {
      opacity,
      backgroundColor: interpolateColor(
        incomingDark.value,
        [0, 1],
        ['#F59E0B', '#22C55E']
      ),
      transform: [{ scale }],
    };
  });

  return (
    <Animated.View
      importantForAccessibility="no-hide-descendants"
      pointerEvents="none"
      style={styles.root}
    >
      <Animated.View style={[styles.veil, veilStyle]} />
      <Animated.View style={[styles.waveOrb, waveStyle]} />
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  root: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 9999,
    elevation: 9999,
    overflow: 'hidden',
  },
  veil: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  },
  waveOrb: {
    position: 'absolute',
    top: -40,
    right: -40,
    width: 220,
    height: 220,
    borderRadius: 110,
  },
});

export default ThemeTransitionOverlay;
