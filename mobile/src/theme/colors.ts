export interface ColorTheme {
  primary: string;
  primaryDark: string;
  primaryLight: string;
  secondary: string;
  secondaryLight: string;
  harvest: string;
  harvestLight: string;
  soil: string;
  background: string;
  surface: string;
  surfaceElevated: string;
  border: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  warning: string;
  warningLight: string;
  danger: string;
  dangerLight: string;
  success: string;
  successLight: string;
  white: string;
  black: string;
  card: string;
  shadow: string;
  tint: string;
  tabIconDefault: string;
  tabIconSelected: string;
}

export const lightColors: ColorTheme = {
  primary: '#1B5E20', // Deep Crop Emerald — high readability in bright field sunlight
  primaryDark: '#144517',
  primaryLight: '#E3F5E4',
  secondary: '#22C55E', // Vibrant Leaf Accent
  secondaryLight: '#86EFAC',
  harvest: '#D97706', // Ripe Wheat / Harvest Gold
  harvestLight: '#FEF3C7',
  soil: '#8D5524', // Rich Soil Terracotta accent
  background: '#F6FAF4', // Warm sunlit field canvas
  surface: '#FFFFFF',
  surfaceElevated: '#FBFDF9',
  border: '#D8E6D4', // Subtle leaf-tint border
  textPrimary: '#132318',
  textSecondary: '#4D6455',
  textMuted: '#7D9384',
  warning: '#D97706',
  warningLight: '#FEF3C7',
  danger: '#DC2626',
  dangerLight: '#FEE2E2',
  success: '#15803D',
  successLight: '#DCFCE7',
  white: '#FFFFFF',
  black: '#000000',
  card: '#FFFFFF',
  shadow: '#0E2914',
  tint: '#1B5E20',
  tabIconDefault: '#6E8576',
  tabIconSelected: '#1B5E20',
};

export const darkColors: ColorTheme = {
  primary: '#22C55E',
  primaryDark: '#16A34A',
  primaryLight: '#0B2918',
  secondary: '#4ADE80',
  secondaryLight: '#86EFAC',
  harvest: '#F59E0B',
  harvestLight: '#451A03',
  soil: '#D99B66',
  background: '#0A140F',
  surface: '#122019',
  surfaceElevated: '#182B22',
  border: '#21392C',
  textPrimary: '#ECF5EE',
  textSecondary: '#9DB4A5',
  textMuted: '#6A8273',
  warning: '#F59E0B',
  warningLight: '#451A03',
  danger: '#EF4444',
  dangerLight: '#450A0A',
  success: '#22C55E',
  successLight: '#0B2918',
  white: '#FFFFFF',
  black: '#000000',
  card: '#122019',
  shadow: '#000000',
  tint: '#22C55E',
  tabIconDefault: '#7C9385',
  tabIconSelected: '#22C55E',
};

export const palette = {
  primaryGreen: '#1B5E20',
  secondaryGreen: '#22C55E',
  lightGreen: '#E3F5E4',
  harvestGold: '#D97706',
  soilBrown: '#8D5524',
  darkBg: '#0A140F',
  white: '#FFFFFF',
  lightBg: '#F6FAF4',
  primaryText: '#132318',
  secondaryText: '#4D6455',
  warning: '#D97706',
  danger: '#DC2626',
  success: '#15803D',
};
