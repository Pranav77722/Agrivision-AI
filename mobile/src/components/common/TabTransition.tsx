import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  LayoutChangeEvent,
  StyleProp,
  StyleSheet,
  View,
  ViewStyle,
} from 'react-native';
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

export const TAB_ANIM_DURATION_MS = 240;
export const TAB_ANIM_EASING = Easing.bezier(0.22, 1, 0.36, 1);

interface AnimatedPaneInnerProps {
  animate: boolean;
  direction: number;
  slideDistance: number;
  durationMs: number;
  style?: StyleProp<ViewStyle>;
  children: React.ReactNode;
}

const AnimatedPaneInner: React.FC<AnimatedPaneInnerProps> = ({
  animate,
  direction,
  slideDistance,
  durationMs,
  style,
  children,
}) => {
  const initialX = animate && direction !== 0 ? direction * slideDistance : 0;
  const initialY = animate && direction === 0 ? Math.min(8, Math.round(slideDistance * 0.5)) : 0;

  const opacity = useSharedValue(animate ? 0.2 : 1);
  const translateX = useSharedValue(initialX);
  const translateY = useSharedValue(initialY);

  useEffect(() => {
    if (!animate) return;
    const timingCfg = { duration: durationMs, easing: TAB_ANIM_EASING };
    opacity.set(withTiming(1, timingCfg));
    translateX.set(withTiming(0, timingCfg));
    translateY.set(withTiming(0, timingCfg));

    return () => {
      cancelAnimation(opacity);
      cancelAnimation(translateX);
      cancelAnimation(translateY);
    };
  }, [animate, durationMs, opacity, translateX, translateY]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [
      { translateX: translateX.value },
      { translateY: translateY.value },
    ],
  }));

  return (
    <Animated.View style={[style, animatedStyle]}>
      {children}
    </Animated.View>
  );
};

interface AnimatedTabPaneProps {
  paneKey: string;
  direction?: number;
  slideDistance?: number;
  durationMs?: number;
  style?: StyleProp<ViewStyle>;
  children: React.ReactNode;
}

/**
 * Subtle fade-in + directional slide transition for incoming tab panes.
 * Skips entrance animation on initial mount and respects system reduced-motion.
 */
export const AnimatedTabPane: React.FC<AnimatedTabPaneProps> = ({
  paneKey,
  direction = 0,
  slideDistance = 16,
  durationMs = TAB_ANIM_DURATION_MS,
  style,
  children,
}) => {
  const reducedMotion = useReducedMotion();
  const [prevKey, setPrevKey] = useState(paneKey);
  const [shouldAnimate, setShouldAnimate] = useState(false);

  if (paneKey !== prevKey) {
    setPrevKey(paneKey);
    if (!shouldAnimate) {
      setShouldAnimate(true);
    }
  }

  return (
    <AnimatedPaneInner
      key={paneKey}
      animate={shouldAnimate && !reducedMotion}
      direction={direction}
      durationMs={durationMs}
      slideDistance={slideDistance}
      style={style}
    >
      {children}
    </AnimatedPaneInner>
  );
};

export interface SegmentedSlidingPillProps {
  activeIndex: number;
  optionCount: number;
  activeColor: string;
  containerStyle?: StyleProp<ViewStyle>;
  pillStyle?: StyleProp<ViewStyle>;
  padding?: number;
  gap?: number;
  durationMs?: number;
  children: React.ReactNode;
}

/**
 * Equal-width segmented tab container with a smoothly sliding active highlight pill.
 */
export const SegmentedSlidingPill: React.FC<SegmentedSlidingPillProps> = ({
  activeIndex,
  optionCount,
  activeColor,
  containerStyle,
  pillStyle,
  padding = 4,
  gap = 0,
  durationMs = TAB_ANIM_DURATION_MS,
  children,
}) => {
  const reducedMotion = useReducedMotion();
  const [trackWidth, setTrackWidth] = useState(0);
  const didInitLayoutRef = useRef(false);
  const translateX = useSharedValue(0);

  const safeCount = Math.max(optionCount, 1);
  const optionWidth =
    trackWidth > padding * 2
      ? (trackWidth - padding * 2 - gap * (safeCount - 1)) / safeCount
      : 0;

  useEffect(() => {
    if (optionWidth <= 0) return;
    const clampedIdx = Math.min(Math.max(activeIndex, 0), safeCount - 1);
    const targetX = clampedIdx * (optionWidth + gap);

    cancelAnimation(translateX);
    if (!didInitLayoutRef.current || reducedMotion) {
      didInitLayoutRef.current = true;
      translateX.set(targetX);
      return;
    }

    translateX.set(
      withTiming(targetX, {
        duration: durationMs,
        easing: TAB_ANIM_EASING,
      })
    );
  }, [
    activeIndex,
    optionWidth,
    gap,
    safeCount,
    reducedMotion,
    durationMs,
    translateX,
  ]);

  const animatedPillStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: translateX.value }],
  }));

  const handleLayout = (e: LayoutChangeEvent) => {
    const nextW = e.nativeEvent.layout.width;
    if (nextW > 0 && Math.abs(nextW - trackWidth) > 0.5) {
      setTrackWidth(nextW);
    }
  };

  return (
    <View
      onLayout={handleLayout}
      style={[
        styles.segmentTrack,
        { padding, gap },
        containerStyle,
      ]}
    >
      {optionWidth > 0 && (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.segmentPill,
            {
              top: padding,
              bottom: padding,
              left: padding,
              width: optionWidth,
              backgroundColor: activeColor,
            },
            pillStyle,
            animatedPillStyle,
          ]}
        />
      )}
      {children}
    </View>
  );
};

export interface ChipRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Measures chip `{ x, y, width, height }` rectangles for sliding underline indicators without duplicate boilerplate. */
export function useChipRects() {
  const [chipRects, setChipRects] = useState<Record<string, ChipRect>>({});

  const registerChipLayout = useCallback(
    (id: string) => (e: LayoutChangeEvent) => {
      const { x, y, width, height } = e.nativeEvent.layout;
      setChipRects((prev) => {
        const existing = prev[id];
        if (
          existing &&
          Math.abs(existing.x - x) < 0.5 &&
          Math.abs(existing.y - y) < 0.5 &&
          Math.abs(existing.width - width) < 0.5 &&
          Math.abs(existing.height - height) < 0.5
        ) {
          return prev;
        }
        return { ...prev, [id]: { x, y, width, height } };
      });
    },
    []
  );

  return { chipRects, registerChipLayout };
}

interface SlidingUnderlineProps {
  activeRect?: ChipRect;
  color: string;
  durationMs?: number;
  bottomOffset?: number;
  height?: number;
}

/**
 * Sliding underline indicator aligned under measured variable-width tab chips (supports multi-row wrapping).
 */
export const SlidingUnderline: React.FC<SlidingUnderlineProps> = ({
  activeRect,
  color,
  durationMs = TAB_ANIM_DURATION_MS,
  bottomOffset = 4,
  height = 3,
}) => {
  const reducedMotion = useReducedMotion();
  const didInitRef = useRef(false);
  const indicatorX = useSharedValue(0);
  const indicatorY = useSharedValue(0);
  const indicatorW = useSharedValue(0);

  useEffect(() => {
    if (!activeRect || activeRect.width <= 0) return;
    const targetTop = activeRect.y + activeRect.height + bottomOffset;
    cancelAnimation(indicatorX);
    cancelAnimation(indicatorY);
    cancelAnimation(indicatorW);

    if (!didInitRef.current || reducedMotion) {
      didInitRef.current = true;
      indicatorX.set(activeRect.x);
      indicatorY.set(targetTop);
      indicatorW.set(activeRect.width);
      return;
    }

    const timingCfg = { duration: durationMs, easing: TAB_ANIM_EASING };
    indicatorX.set(withTiming(activeRect.x, timingCfg));
    indicatorY.set(withTiming(targetTop, timingCfg));
    indicatorW.set(withTiming(activeRect.width, timingCfg));
  }, [activeRect, bottomOffset, reducedMotion, durationMs, indicatorX, indicatorY, indicatorW]);

  const indicatorStyle = useAnimatedStyle(() => ({
    opacity: indicatorW.value > 0 ? 1 : 0,
    width: indicatorW.value,
    transform: [
      { translateX: indicatorX.value },
      { translateY: indicatorY.value },
    ],
  }));

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.underlineIndicator,
        {
          top: 0,
          height,
          borderRadius: height / 2,
          backgroundColor: color,
        },
        indicatorStyle,
      ]}
    />
  );
};

const styles = StyleSheet.create({
  segmentTrack: {
    flexDirection: 'row',
    alignItems: 'center',
    position: 'relative',
  },
  segmentPill: {
    position: 'absolute',
    borderRadius: 20,
    zIndex: 0,
  },
  underlineIndicator: {
    position: 'absolute',
    left: 0,
    zIndex: 4,
  },
});
