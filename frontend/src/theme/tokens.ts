// Single source of truth for the visual design. Components never hardcode colours, sizes or shadows.
export const palette = {
  ink: '#121110',
  beige: '#F2EDE4',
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
  bg: '#F2EDE4', // beige
  surface: '#FFFFFF',
  surfaceAlt: '#E9E2D6',
  surfaceRaised: '#FFFFFF',
  segmentActive: '#FFFFFF',
  border: '#E4DDD0',
  text: '#121110',
  textMuted: '#5E5A53',
  accent: '#121110', // ink
  accentFill: '#121110',
  onAccent: '#FFFFFF',
  accentSoft: '#EAE3D6', // beige
  positive: '#2B7347',
  negative: '#A53B26', // terracotta
  positiveBg: '#E6EBE0',
  negativeBg: '#F3DDD5',
  logoPlate: '#FFFFFF',
  skeleton: '#E8E1D4',
  overlay: 'rgba(18,17,16,0.45)',
  court: '#EADFCB',
  heroFrom: '#EBE3D5',
  heroTo: '#FFFFFF',
};

export const dark: ThemeColors = {
  bg: '#0D0C0B',
  surface: '#181716',
  surfaceAlt: '#242220',
  surfaceRaised: '#1E1D1B',
  segmentActive: '#34312D',
  border: '#2E2B28',
  text: '#F2EDE4',
  textMuted: '#A39E95',
  accent: '#F2EDE4', // beige
  accentFill: '#F2EDE4',
  onAccent: '#121110',
  accentSoft: '#2A2723',
  positive: '#7FD3A0',
  negative: '#F09A86',
  positiveBg: '#1A2419',
  negativeBg: '#33201B',
  logoPlate: '#F2EDE4',
  skeleton: '#24221F',
  overlay: 'rgba(0,0,0,0.65)',
  court: '#26231F',
  heroFrom: '#2A2622',
  heroTo: '#181716',
};

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;
export const radius = { sm: 14, md: 20, lg: 28, xl: 36, pill: 999 } as const;
export const touch = 44; // minimum touch target
export const maxContentWidth = 600; // keeps wide web windows readable

/** Soft elevation; dark surfaces rely on borders, so shadows are only for the light theme. */
export const elevation = {
  card: '0px 12px 32px rgba(18,17,16,0.06)',
  raised: '0px 10px 36px rgba(18,17,16,0.16)',
  none: undefined,
} as const;

import { Platform } from 'react-native';

/** Serif for headings gives the calm, editorial feel; numbers and body stay in the system sans for clean digits. */
export const serif = Platform.select({ ios: 'Georgia', android: 'serif', default: 'Georgia, "Times New Roman", serif' });

export const type = {
  display: { fontFamily: serif, fontSize: 36, fontWeight: '500', letterSpacing: -0.8 },
  title: { fontFamily: serif, fontSize: 21, fontWeight: '600', letterSpacing: -0.3 },
  heading: { fontSize: 16, fontWeight: '700', letterSpacing: -0.1 },
  body: { fontSize: 15, fontWeight: '400' },
  label: { fontSize: 13, fontWeight: '600' },
  caption: { fontSize: 12, fontWeight: '500' },
  tiny: { fontSize: 10, fontWeight: '600', letterSpacing: 1 },
  numeral: { fontSize: 38, fontWeight: '300', letterSpacing: -1.2 },
} as const;

// Tabular numerals keep stat columns aligned.
export const tabular = { fontVariant: ['tabular-nums'] as ['tabular-nums'] };
