// Single source of truth for the visual design. Components never hardcode colours, sizes or shadows.
export const palette = {
  orange: '#F26B1D',
  orangeLight: '#FF9A4D',
  orangeMid: '#E0601B',
};

export type ThemeColors = {
  bg: string;
  surface: string; // cards
  surfaceAlt: string; // chips, inputs, segmented track
  surfaceRaised: string; // modals, floating bars
  segmentActive: string; // selected segment of a segmented control
  border: string;
  text: string;
  textMuted: string;
  accent: string; // text and icons on the surface (AA)
  accentFill: string; // solid fills such as hero tiles and buttons
  onAccent: string;
  accentSoft: string; // tinted background of the accent
  positive: string;
  negative: string;
  positiveBg: string;
  negativeBg: string;
  logoPlate: string;
  skeleton: string;
  overlay: string;
  court: string;
  heroFrom: string; // gradient of the highlighted cards
  heroTo: string;
};

export const light: ThemeColors = {
  bg: '#F3F4F8',
  surface: '#FFFFFF',
  surfaceAlt: '#E9EBF2',
  surfaceRaised: '#FFFFFF',
  segmentActive: '#FFFFFF',
  border: '#E3E6EE',
  text: '#0E1118',
  textMuted: '#586072',
  accent: '#B0410A',
  accentFill: '#C94F0A',
  onAccent: '#FFFFFF',
  accentSoft: '#FDE9DC',
  positive: '#13793A',
  negative: '#B42318',
  positiveBg: '#E4F4EA',
  negativeBg: '#FBE7E5',
  logoPlate: '#FFFFFF',
  skeleton: '#E4E7EF',
  overlay: 'rgba(8,10,16,0.45)',
  court: '#F1E9DE',
  heroFrom: '#FFF1E6',
  heroTo: '#FFFFFF',
};

export const dark: ThemeColors = {
  bg: '#08090D',
  surface: '#13151C',
  surfaceAlt: '#1D202A',
  surfaceRaised: '#1A1D27',
  segmentActive: '#2E3445',
  border: '#242836',
  text: '#F4F5F9',
  textMuted: '#9AA2B4',
  accent: '#FF8A3D',
  accentFill: '#F26B1D',
  onAccent: '#140700',
  accentSoft: '#2B1A10',
  positive: '#4ADE80',
  negative: '#FF7A70',
  positiveBg: '#0F2A1B',
  negativeBg: '#301517',
  logoPlate: '#F4F5F9',
  skeleton: '#1E222D',
  overlay: 'rgba(0,0,0,0.65)',
  court: '#222A36',
  heroFrom: '#2A1A10',
  heroTo: '#13151C',
};

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;
export const radius = { sm: 10, md: 16, lg: 22, xl: 28, pill: 999 } as const;
export const touch = 44; // minimum touch target
export const maxContentWidth = 600; // keeps wide web windows readable

/** Soft elevation; dark surfaces rely on borders, so shadows are only for the light theme. */
export const elevation = {
  card: '0px 1px 2px rgba(16,24,40,0.05), 0px 6px 16px rgba(16,24,40,0.06)',
  raised: '0px 4px 24px rgba(16,24,40,0.14)',
  none: undefined,
} as const;

export const type = {
  display: { fontSize: 30, fontWeight: '800', letterSpacing: -0.8 },
  title: { fontSize: 20, fontWeight: '700', letterSpacing: -0.3 },
  heading: { fontSize: 16, fontWeight: '700', letterSpacing: -0.1 },
  body: { fontSize: 15, fontWeight: '400' },
  label: { fontSize: 13, fontWeight: '600' },
  caption: { fontSize: 12, fontWeight: '500' },
  tiny: { fontSize: 10, fontWeight: '700', letterSpacing: 0.8 },
  numeral: { fontSize: 34, fontWeight: '800', letterSpacing: -1 },
} as const;

// Tabular numerals keep stat columns aligned.
export const tabular = { fontVariant: ['tabular-nums'] as ['tabular-nums'] };
