import { Platform, ViewStyle } from 'react-native';

export interface ShadowStyle {
  sm: ViewStyle;
  md: ViewStyle;
  lg: ViewStyle;
}

export const getShadows = (isDark: boolean): ShadowStyle => {
  const shadowColor = isDark ? '#000000' : '#0E2914';
  const shadowOpacity = isDark ? 0.36 : 0.05;

  if (Platform.OS === 'android') {
    return {
      sm: { elevation: 1 },
      md: { elevation: 3 },
      lg: { elevation: 6 },
    };
  }

  return {
    sm: {
      shadowColor,
      shadowOffset: { width: 0, height: 1 },
      shadowOpacity,
      shadowRadius: 4,
    },
    md: {
      shadowColor,
      shadowOffset: { width: 0, height: 3 },
      shadowOpacity: shadowOpacity * 1.3,
      shadowRadius: 8,
    },
    lg: {
      shadowColor,
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: shadowOpacity * 1.5,
      shadowRadius: 14,
    },
  };
};
