// Single source of truth for the visual design. Components never hardcode colors or sizes.
export const palette = {
  accent: '#F26B1D',
  accentDark: '#FF8A3D', // lighter orange keeps contrast on dark surfaces
  positive: { light: '#15803D', dark: '#4ADE80' },
  negative: { light: '#B91C1C', dark: '#F87171' },
};

export type ThemeColors = {
  bg: string;
  surface: string;
  surfaceAlt: string;
  border: string;
  text: string;
  textMuted: string;
  accent: string;
  onAccent: string;
  positive: string;
  negative: string;
  positiveBg: string;
  negativeBg: string;
  logoPlate: string;
  skeleton: string;
  overlay: string;
  court: string;
};

export const light: ThemeColors = {
  bg: '#F4F5F7',
  surface: '#FFFFFF',
  surfaceAlt: '#ECEEF2',
  border: '#E1E4EA',
  text: '#11141A',
  textMuted: '#5B6472',
  accent: '#D9560A', // darker than the brand orange so text on white passes AA
  onAccent: '#FFFFFF',
  positive: palette.positive.light,
  negative: palette.negative.light,
  positiveBg: '#E6F4EA',
  negativeBg: '#FCE8E8',
  logoPlate: '#FFFFFF',
  skeleton: '#E3E6EB',
  overlay: 'rgba(0,0,0,0.45)',
  court: '#F1E9DE',
};

export const dark: ThemeColors = {
  bg: '#0B0D11',
  surface: '#161A21',
  surfaceAlt: '#1F2430',
  border: '#272D3A',
  text: '#F2F4F8',
  textMuted: '#9AA4B5',
  accent: palette.accentDark,
  onAccent: '#1A0B02',
  positive: palette.positive.dark,
  negative: palette.negative.dark,
  positiveBg: '#10281A',
  negativeBg: '#2E1517',
  logoPlate: '#F2F4F8',
  skeleton: '#232937',
  overlay: 'rgba(0,0,0,0.65)',
  court: '#222A36',
};

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;
export const radius = { sm: 8, md: 14, lg: 20, pill: 999 } as const;
export const touch = 44; // minimum touch target

export const type = {
  display: { fontSize: 28, fontWeight: '800', letterSpacing: -0.5 },
  title: { fontSize: 20, fontWeight: '700', letterSpacing: -0.2 },
  heading: { fontSize: 16, fontWeight: '700' },
  body: { fontSize: 15, fontWeight: '400' },
  label: { fontSize: 13, fontWeight: '600' },
  caption: { fontSize: 12, fontWeight: '500' },
  tiny: { fontSize: 10, fontWeight: '700', letterSpacing: 0.6 },
} as const;

// Tabular numerals keep stat columns aligned.
export const tabular = { fontVariant: ['tabular-nums'] as ['tabular-nums'] };
