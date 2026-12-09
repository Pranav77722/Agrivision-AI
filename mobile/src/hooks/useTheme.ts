import { ComponentRef, RefObject, useMemo } from 'react';
import { GestureResponderEvent, View } from 'react-native';
import {
  ThemeMode,
  ThemeTransitionOrigin,
  useThemeStore,
} from '../store/themeStore';
import { getTheme, AppTheme } from '../theme';

/**
 * Extracts window-space tap coordinates from a press event, falling back to
 * the target view's measured window center for keyboard/accessibility presses.
 */
export const resolvePressOrigin = (
  event: GestureResponderEvent | undefined,
  viewRef: RefObject<ComponentRef<typeof View> | null> | undefined,
  onOrigin: (origin?: ThemeTransitionOrigin) => void
): void => {
  const pageX = event?.nativeEvent?.pageX;
  const pageY = event?.nativeEvent?.pageY;
  if (
    typeof pageX === 'number' &&
    typeof pageY === 'number' &&
    Number.isFinite(pageX) &&
    Number.isFinite(pageY) &&
    (pageX > 0 || pageY > 0)
  ) {
    onOrigin({ x: pageX, y: pageY });
    return;
  }

  const node = viewRef?.current;
  if (node && typeof node.measureInWindow === 'function') {
    node.measureInWindow((x, y, width, height) => {
      if (width > 0 || height > 0) {
        onOrigin({ x: x + width / 2, y: y + height / 2 });
      } else {
        onOrigin(undefined);
      }
    });
    return;
  }

  onOrigin(undefined);
};

export const useTheme = (): AppTheme & {
  mode: ThemeMode;
  setThemeMode: (mode: ThemeMode) => Promise<void>;
  toggleTheme: () => Promise<void>;
  requestThemeMode: (mode: ThemeMode, origin?: ThemeTransitionOrigin) => void;
  toggleThemeWithOrigin: (origin?: ThemeTransitionOrigin) => void;
} => {
  const mode = useThemeStore((s) => s.mode);
  const isDark = useThemeStore((s) => s.isDark);
  const setThemeMode = useThemeStore((s) => s.setThemeMode);
  const toggleTheme = useThemeStore((s) => s.toggleTheme);
  const requestThemeMode = useThemeStore((s) => s.requestThemeMode);
  const toggleThemeWithOrigin = useThemeStore((s) => s.toggleThemeWithOrigin);

  const theme = useMemo(() => getTheme(isDark), [isDark]);

  return {
    ...theme,
    mode,
    setThemeMode,
    toggleTheme,
    requestThemeMode,
    toggleThemeWithOrigin,
  };
};

export default useTheme;
