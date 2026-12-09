import { useCallback, useEffect } from 'react';
import {
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';

const PRESS_SPRING_CFG = {
  damping: 20,
  stiffness: 340,
  mass: 0.68,
};

export function usePressScale(pressedScale = 0.97, disabled = false) {
  const scale = useSharedValue(1);
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    if (disabled || reducedMotion) {
      cancelAnimation(scale);
      scale.set(reducedMotion ? 1 : withSpring(1, PRESS_SPRING_CFG));
    }
  }, [disabled, reducedMotion, scale]);

  const onPressInHandler = useCallback(() => {
    if (disabled || reducedMotion) return;
    cancelAnimation(scale);
    scale.set(withSpring(pressedScale, PRESS_SPRING_CFG));
  }, [disabled, reducedMotion, pressedScale, scale]);

  const onPressOutHandler = useCallback(() => {
    if (reducedMotion) return;
    cancelAnimation(scale);
    scale.set(withSpring(1, PRESS_SPRING_CFG));
  }, [reducedMotion, scale]);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return {
    animatedStyle,
    onPressInHandler,
    onPressOutHandler,
  };
}
