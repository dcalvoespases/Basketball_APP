// Single source of truth for the visual design. Components never hardcode colours, sizes or shadows.
export const palette = {
  sage: '#A3CFB0',
  forest: '#2F5D46',
  forestDeep: '#1F4231',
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
  bg: '#F3EFE7', // cream
  surface: '#FBF9F4',
  surfaceAlt: '#E8E3D8',
  surfaceRaised: '#FBF9F4',
  segmentActive: '#FBF9F4',
  border: '#E2DCCF',
  text: '#1C2420',
  textMuted: '#55615A',
  accent: '#2F5D46', // forest green
  accentFill: '#2F5D46',
  onAccent: '#F7F4EC',
  accentSoft: '#DCE7DB', // sage
  positive: '#2B7347',
  negative: '#A53B26', // terracotta
  positiveBg: '#DCEADF',
  negativeBg: '#F3DDD5',
  logoPlate: '#FFFFFF',
  skeleton: '#E6E1D5',
  overlay: 'rgba(20,28,24,0.45)',
  court: '#EADFCB',
  heroFrom: '#DDE8DC',
  heroTo: '#FBF9F4',
};

export const dark: ThemeColors = {
  bg: '#0E1411',
  surface: '#16201A',
  surfaceAlt: '#202C25',
  surfaceRaised: '#1B2720',
  segmentActive: '#2C3B32',
  border: '#27352C',
  text: '#EDEBE3',
  textMuted: '#9DAAA1',
  accent: '#A3CFB0', // sage
  accentFill: '#A3CFB0',
  onAccent: '#0C1A11',
  accentSoft: '#1F3127',
  positive: '#7FD3A0',
  negative: '#F09A86',
  positiveBg: '#15281D',
  negativeBg: '#33201B',
  logoPlate: '#EDEBE3',
  skeleton: '#1E2923',
  overlay: 'rgba(0,0,0,0.65)',
  court: '#1E2A24',
  heroFrom: '#20362A',
  heroTo: '#16201A',
};

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;
export const radius = { sm: 14, md: 20, lg: 28, xl: 36, pill: 999 } as const;
export const touch = 44; // minimum touch target
export const maxContentWidth = 600; // keeps wide web windows readable

/** Soft elevation; dark surfaces rely on borders, so shadows are only for the light theme. */
export const elevation = {
  card: '0px 12px 32px rgba(28,36,32,0.06)',
  raised: '0px 10px 36px rgba(28,36,32,0.16)',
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
