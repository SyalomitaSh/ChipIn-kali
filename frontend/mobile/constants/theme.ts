export const BrandGradient = {
  colors: ['#224973', '#496F9D', '#244166'] as const,
  locations: [0, 0.58, 1] as const,
  start: { x: 0, y: 0.5 },
  end: { x: 1, y: 0.5 },
} as const;

export const ThemeColors = {
  // Brand & Primary (Figma Linear Stops: 0% #224973, 58% #496F9D, 100% #244166)
  primary: '#224973',
  primaryMid: '#496F9D',
  primaryDark: '#244166',
  primarySoft: '#EDF2F8',
  accentTeal: '#2D6B82',

  // Header Gradient Stops
  gradientStart: '#224973',
  gradientMid: '#496F9D',
  gradientEnd: '#244166',

  // Surfaces & Backgrounds
  background: '#F5F8FB',
  backgroundHome: '#F3F7FB',
  surface: '#FFFFFF',
  surfaceMuted: '#EDF2F8',
  surfaceCardBlue: '#DCE6F2',
  surfacePlaceholder: '#D7E2EE',

  // Text
  textPrimary: '#1A304A',
  textHeading: '#244166',
  textDark: '#111827',
  textSecondary: '#5D6F82',
  textMuted: '#8897A6',
  textPlaceholder: '#94A3B3',
  textOnPrimary: '#FFFFFF',

  // Borders & Dividers
  border: '#D2DDE8',
  borderDashed: '#B5C5D6',
  divider: '#E4ECF3',
  dividerDark: '#D1D5DB',
  dividerVertical: '#AEB8C2',

  // Semantic / Status
  success: '#4FCB87',
  successText: '#0E3C2D',
  pending: '#244166',
  pendingText: '#FFFFFF',
  neutralBadge: '#E4ECF3',
  neutralBadgeText: '#5D6F82',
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

// Unified mobile-friendly typography scale calibrated to Figma Inspect ratios
export const FontSizes = {
  caption: 11,
  body: 12,
  sectionTitle: 13,
  button: 14,
  subtotalLabel: 15,
  headerTitle: 16,
  amountHighlight: 18,
  displayLg: 24,
} as const;

export const Typography = {
  headerTitle: {
    fontFamily: FontFamilies.bold,
    fontSize: FontSizes.headerTitle,
    lineHeight: 22,
  },
  amountHighlight: {
    fontFamily: FontFamilies.semiBold,
    fontSize: FontSizes.amountHighlight,
    lineHeight: 24,
  },
  subtotalLabel: {
    fontFamily: FontFamilies.semiBold,
    fontSize: FontSizes.subtotalLabel,
    lineHeight: 21,
  },
  buttonPrimary: {
    fontFamily: FontFamilies.semiBold,
    fontSize: FontSizes.button,
    lineHeight: 20,
  },
  sectionTitle: {
    fontFamily: FontFamilies.medium,
    fontSize: FontSizes.sectionTitle,
    lineHeight: 19,
  },
  listTitle: {
    fontFamily: FontFamilies.semiBold,
    fontSize: FontSizes.sectionTitle,
    lineHeight: 19,
  },
  inputText: {
    fontFamily: FontFamilies.medium,
    fontSize: FontSizes.body,
    lineHeight: 18,
  },
  errorText: {
    fontFamily: FontFamilies.semiBold,
    fontSize: FontSizes.caption,
    lineHeight: 15,
  },
  caption: {
    fontFamily: FontFamilies.regular,
    fontSize: FontSizes.caption,
    lineHeight: 15,
  },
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
