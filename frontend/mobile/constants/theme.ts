export const ThemeColors = {
  // Brand & Primary
  primary: '#30547C',
  primaryDark: '#173B67',
  primarySoft: '#EAF2F7',
  accentTeal: '#07828E',

  // Header Gradient
  gradientStart: '#75C5E1',
  gradientEnd: '#D5EDF5',

  // Surfaces & Backgrounds
  background: '#F4F8FA',
  backgroundHome: '#F2F7FA',
  surface: '#FFFFFF',
  surfaceMuted: '#EDF4F7',
  surfaceCardBlue: '#B7DCEC',
  surfacePlaceholder: '#DCE6ED',

  // Text
  textPrimary: '#172D42',
  textHeading: '#263B59',
  textDark: '#111827',
  textSecondary: '#596C7D',
  textMuted: '#8796A3',
  textPlaceholder: '#9AA8B8',
  textOnPrimary: '#FFFFFF',

  // Borders & Dividers
  border: '#D7E2EA',
  borderDashed: '#B7C9D5',
  divider: '#E4EBF0',
  dividerDark: '#D1D5DB',
  dividerVertical: '#AEB8C2',

  // Semantic / Status
  success: '#4FCB87',
  successText: '#0E3C2D',
  pending: '#344960',
  pendingText: '#FFFFFF',
  neutralBadge: '#E4EBF0',
  neutralBadgeText: '#596C7D',
  danger: '#D93025',
  dangerSoft: '#FDECEC',
  notificationDot: '#FF5B5B',
} as const;

export const FontFamilies = {
  display: 'Montreux',
  regular: 'MontserratRegular',
  medium: 'MontserratMedium',
  semiBold: 'MontserratSemiBold',
  bold: 'MontserratBold',
} as const;

export const Spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  screenHorizontal: 20,
} as const;

export const Radius = {
  sm: 8,
  md: 12,
  lg: 14,
  xl: 18,
  panel: 28,
  pill: 999,
} as const;
