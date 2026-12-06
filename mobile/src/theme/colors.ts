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
  primary: '#14532D', // Deep Forest Green — high readability in bright field sunlight
  primaryDark: '#0E3B20',
  primaryLight: '#E8F3EC',
  secondary: '#2E7D32', // Vibrant Leaf Accent
  secondaryLight: '#86EFAC',
  harvest: '#D97706', // Ripe Wheat / Harvest Gold
  harvestLight: '#FEF6DF',
  soil: '#8D5524', // Rich Soil Terracotta accent
  background: '#F7F9F7', // Crisp off-white agricultural canvas
  surface: '#FFFFFF',
  surfaceElevated: '#F4F8F5',
  border: '#DCE6DF', // Crisp subtle sage border
  textPrimary: '#18241C',
  textSecondary: '#536759',
  textMuted: '#7D9384',
  warning: '#D97706',
  warningLight: '#FEF6DF',
  danger: '#DC2626',
  dangerLight: '#FEE2E2',
  success: '#15803D',
  successLight: '#DCFCE7',
  white: '#FFFFFF',
  black: '#000000',
  card: '#FFFFFF',
  shadow: '#0E2914',
  tint: '#14532D',
  tabIconDefault: '#6E8576',
  tabIconSelected: '#14532D',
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
  primaryGreen: '#14532D',
  secondaryGreen: '#2E7D32',
  lightGreen: '#E8F3EC',
  harvestGold: '#F4B942',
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
