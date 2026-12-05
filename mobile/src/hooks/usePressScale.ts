import { useEffect, useState } from 'react';
import {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
} from 'react-native-reanimated';

export function usePressScale(pressedScale = 0.97, disabled = false) {
  const [pressed, setPressed] = useState(false);
  const scale = useSharedValue(1);

  useEffect(() => {
    scale.value = withSpring(!disabled && pressed ? pressedScale : 1, {
      damping: 16,
      stiffness: 280,
      mass: 0.75,
    });
  }, [pressed, disabled, pressedScale, scale]);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return {
    animatedStyle,
    onPressInHandler: () => setPressed(true),
    onPressOutHandler: () => setPressed(false),
  };
}
