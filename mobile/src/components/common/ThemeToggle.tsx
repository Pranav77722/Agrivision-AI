import React, { ComponentRef, useEffect, useRef } from 'react';
import { GestureResponderEvent, Pressable, StyleSheet, View, ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Animated, {
  cancelAnimation,
  interpolate,
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { resolvePressOrigin, useTheme } from '../../hooks/useTheme';
import { usePressScale } from '../../hooks/usePressScale';
import { useThemeStore } from '../../store/themeStore';

interface ThemeToggleProps {
  size?: 'sm' | 'md';
  style?: ViewStyle;
}

const BUTTON_SIZE = {
  sm: { box: 32, icon: 17 },
  md: { box: 36, icon: 19 },
} as const;

/** Compact circular Sun/Moon theme toggle button synced with useThemeStore. */
export const ThemeToggle: React.FC<ThemeToggleProps> = ({
  size = 'sm',
  style,
}) => {
  const theme = useTheme();
  const dims = BUTTON_SIZE[size];
  const isFirstMount = useRef(true);
  const buttonRef = useRef<ComponentRef<typeof View> | null>(null);
  const progress = useSharedValue(theme.isDark ? 1 : 0);
  const spinDeg = useSharedValue(theme.isDark ? 360 : 0);
  const popScale = useSharedValue(1);
  const { animatedStyle: pressStyle, onPressInHandler, onPressOutHandler } =
    usePressScale(0.9);

  useEffect(() => {
    if (isFirstMount.current) {
      isFirstMount.current = false;
      return;
    }

    const targetProgress = theme.isDark ? 1 : 0;
    const targetSpin = theme.isDark ? 360 : 0;
    const hasOverlayTransition = useThemeStore.getState().transitionRequest !== null;

    if (hasOverlayTransition) {
      cancelAnimation(progress);
      cancelAnimation(spinDeg);
      cancelAnimation(popScale);
      progress.set(targetProgress);
      spinDeg.set(targetSpin);
      popScale.set(1);
      return;
    }

    progress.set(withTiming(targetProgress, { duration: 280 }));
    spinDeg.set(
      withSpring(targetSpin, {
        damping: 14,
        stiffness: 180,
        mass: 0.75,
      })
    );
    popScale.set(
      withSequence(
        withTiming(1.14, { duration: 110 }),
        withSpring(1, { damping: 12, stiffness: 240 })
      )
    );
  }, [theme.isDark, progress, spinDeg, popScale]);

  const containerStyle = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(
      progress.value,
      [0, 1],
      ['#FEF6DF', '#182B22']
    ),
    borderColor: interpolateColor(
      progress.value,
      [0, 1],
      ['#F59E0B55', '#2E4C3B']
    ),
    transform: [{ scale: popScale.value }],
  }));

  const iconAnimStyle = useAnimatedStyle(() => ({
    transform: [
      { rotate: `${spinDeg.value}deg` },
      { scale: interpolate(progress.value, [0, 0.5, 1], [1, 0.78, 1]) },
    ],
  }));

  return (
    <Pressable
      accessibilityLabel={theme.isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      accessibilityRole="switch"
      accessibilityState={{ checked: theme.isDark }}
      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
      style={style}
      onPress={(e: GestureResponderEvent) =>
        resolvePressOrigin(e, buttonRef, theme.toggleThemeWithOrigin)
      }
      onPressIn={onPressInHandler}
      onPressOut={onPressOutHandler}
    >
      <View collapsable={false} ref={buttonRef}>
        <Animated.View
          style={[
            styles.button,
            {
              width: dims.box,
              height: dims.box,
              borderRadius: dims.box / 2,
            },
            containerStyle,
            pressStyle,
          ]}
        >
          <Animated.View style={iconAnimStyle}>
            <Ionicons
              color={theme.isDark ? '#FBBF24' : '#D97706'}
              name={theme.isDark ? 'moon' : 'sunny'}
              size={dims.icon}
            />
          </Animated.View>
        </Animated.View>
      </View>
    </Pressable>
  );
};

const styles = StyleSheet.create({
  button: {
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

export default ThemeToggle;
