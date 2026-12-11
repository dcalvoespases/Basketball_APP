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
  bg: '#F7F5F1',
  surface: '#FFFFFF',
  surfaceAlt: '#EFEBE4',
  surfaceRaised: '#FFFFFF',
  segmentActive: '#FFFFFF',
  border: '#EAE5DD',
  text: '#16130F',
  textMuted: '#625C53',
  accent: '#B0410A',
  accentFill: '#C94F0A',
  onAccent: '#FFFFFF',
  accentSoft: '#FBE8DA',
  positive: '#13793A',
  negative: '#B42318',
  positiveBg: '#E4F4EA',
  negativeBg: '#FBE7E5',
  logoPlate: '#FFFFFF',
  skeleton: '#EAE6DF',
  overlay: 'rgba(8,10,16,0.45)',
  court: '#F1E9DE',
  heroFrom: '#FFF0E3',
  heroTo: '#FFFFFF',
};

export const dark: ThemeColors = {
  bg: '#0C0B0A',
  surface: '#161412',
  surfaceAlt: '#211E1B',
  surfaceRaised: '#1C1916',
  segmentActive: '#322E29',
  border: '#2A2622',
  text: '#F6F3EE',
  textMuted: '#A39C91',
  accent: '#FF8A3D',
  accentFill: '#F26B1D',
  onAccent: '#140700',
  accentSoft: '#2B1A10',
  positive: '#4ADE80',
  negative: '#FF7A70',
  positiveBg: '#0F2A1B',
  negativeBg: '#301517',
  logoPlate: '#F6F3EE',
  skeleton: '#201D1A',
  overlay: 'rgba(0,0,0,0.65)',
  court: '#222A36',
  heroFrom: '#2A1A10',
  heroTo: '#161412',
};

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;
export const radius = { sm: 12, md: 18, lg: 26, xl: 32, pill: 999 } as const;
export const touch = 44; // minimum touch target
export const maxContentWidth = 600; // keeps wide web windows readable

/** Soft elevation; dark surfaces rely on borders, so shadows are only for the light theme. */
export const elevation = {
  card: '0px 1px 2px rgba(40,28,10,0.04), 0px 10px 28px rgba(40,28,10,0.07)',
  raised: '0px 4px 24px rgba(16,24,40,0.14)',
  none: undefined,
} as const;

export const type = {
  display: { fontSize: 34, fontWeight: '800', letterSpacing: -1 },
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
