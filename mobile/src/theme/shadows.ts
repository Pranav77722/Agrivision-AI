import { Platform, ViewStyle } from 'react-native';

export interface ShadowStyle {
  sm: ViewStyle;
  md: ViewStyle;
  lg: ViewStyle;
}

export const getShadows = (isDark: boolean): ShadowStyle => {
  const shadowColor = isDark ? '#000000' : '#0E2914';
  const shadowOpacity = isDark ? 0.42 : 0.08;

  if (Platform.OS === 'android') {
    return {
      sm: { elevation: 2 },
      md: { elevation: 5 },
      lg: { elevation: 9 },
    };
  }

  return {
    sm: {
      shadowColor,
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity,
      shadowRadius: 4,
    },
    md: {
      shadowColor,
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: shadowOpacity * 1.25,
      shadowRadius: 8,
    },
    lg: {
      shadowColor,
      shadowOffset: { width: 0, height: 8 },
      shadowOpacity: shadowOpacity * 1.5,
      shadowRadius: 16,
    },
  };
};
