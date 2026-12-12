// Single source of truth for the visual design. Components never hardcode colours, sizes or shadows.
// ACB look: black or white as the base, orange only where it means something (focus, live, the number that matters).
export const palette = {
  black: '#0A0A0A',
  white: '#FFFFFF',
  orange: '#FF6A13', // ACB orange, for fills
  orangeDeep: '#C2410C', // orange text on white (AA)
  orangeDark: '#7C2D12', // third step of the orange ramp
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
  accent: string; // orange text and icons on the surface (AA)
  accentFill: string; // solid orange fills: gauges, buttons, active tab
  accentMid: string; // second step of the orange ramp (stacked bars)
  accentDeep: string; // third step of the orange ramp
  onAccent: string;
  accentSoft: string; // tinted background of the accent
  track: string; // empty part of gauges and bars
  positive: string;
  negative: string;
  positiveBg: string;
  negativeBg: string;
  plus: string; // a +/- above zero (green)
  minus: string; // a +/- below zero (red)
  home: string; // home games: the orange
  homeBg: string;
  away: string; // away games: a deep sea blue, the orange's classic partner
  awayBg: string;
  win: string; // a won game: rings, form squares, result badges (green)
  onWin: string;
  loss: string; // a lost game (red)
  lossBg: string;
  newsGeneral: string; // soft outline of a news card, by category
  newsInjury: string;
  newsTransfer: string;
  live: string;
  logoPlate: string;
  skeleton: string;
  overlay: string;
  court: string;
  courtLine: string;
  rule: string; // hairline between list rows
  bgTop: string; // page backdrop gradient
  bgBottom: string;
};

export const light: ThemeColors = {
  bg: '#F6F6F4',
  surface: '#FFFFFF',
  surfaceAlt: '#EEEEEB',
  surfaceRaised: '#0A0A0A', // the tab bar stays black in light mode, like a scoreboard
  segmentActive: '#FFFFFF',
  border: '#E3E3DF',
  text: '#0A0A0A',
  textMuted: '#62625D',
  accent: '#B53C0A',
  accentFill: '#F2600C', // a touch deeper than the brand orange so gauges keep 3:1 on white
  accentMid: '#E0580E',
  accentDeep: '#9A3412',
  onAccent: '#0A0A0A',
  accentSoft: '#FFEDE0',
  track: '#E6E6E2',
  positive: '#B53C0A', // a good number is orange; a bad one stays neutral
  negative: '#B42318', // red is kept for warnings: injuries, relegation
  positiveBg: '#FFEDE0',
  negativeBg: '#FDE7E5',
  plus: '#15803D',
  minus: '#C0262D',
  home: '#C2410C',
  homeBg: '#FFEDE0',
  away: '#0B5A85',
  awayBg: '#E0EEF6',
  win: '#16A34A',
  onWin: '#FFFFFF',
  loss: '#DC2626',
  lossBg: '#FDE7E5',
  newsGeneral: '#F2CDB0',
  newsInjury: '#EFC0BC',
  newsTransfer: '#B4D0E2',
  live: '#C93208',
  logoPlate: '#FFFFFF',
  skeleton: '#E9E9E5',
  overlay: 'rgba(10,10,10,0.5)',
  court: '#F1F0EC',
  courtLine: '#0A0A0A',
  rule: '#CBCBC5',
  bgTop: '#FAFAF8',
  bgBottom: '#F1F1EE',
};

export const dark: ThemeColors = {
  bg: '#0A0A0A',
  surface: '#141414',
  surfaceAlt: '#1D1D1D',
  surfaceRaised: '#1A1A1A',
  segmentActive: '#2A2A2A',
  border: '#262626',
  text: '#F5F5F2',
  textMuted: '#9A9A94',
  accent: '#FF7A2B',
  accentFill: '#FF6A13',
  accentMid: '#B9480C',
  accentDeep: '#6B2A0B',
  onAccent: '#0A0A0A',
  accentSoft: '#2A1709',
  track: '#2A2A2A',
  positive: '#FF7A2B',
  negative: '#FF6B5E',
  positiveBg: '#2A1709',
  negativeBg: '#2E1412',
  plus: '#4ADE80',
  minus: '#FF6B6B',
  home: '#FF7A2B',
  homeBg: '#2A1709',
  away: '#4FA8DC',
  awayBg: '#0C2433',
  win: '#22C55E',
  onWin: '#0A0A0A',
  loss: '#F05252',
  lossBg: '#2E1412',
  newsGeneral: '#4A2D16',
  newsInjury: '#4A2220',
  newsTransfer: '#17384C',
  live: '#FF4D1F',
  logoPlate: '#F5F5F2',
  skeleton: '#1F1F1F',
  overlay: 'rgba(0,0,0,0.7)',
  court: '#1A1A1A',
  courtLine: '#F5F5F2',
  rule: '#2E2E2E',
  bgTop: '#0D0D0D',
  bgBottom: '#070707',
};

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;
export const radius = { sm: 10, md: 16, lg: 22, xl: 30, pill: 999 } as const;
export const touch = 44; // minimum touch target
export const maxContentWidth = 600; // keeps wide web windows readable

/** Elevation is only used by floating layers; cards rely on a hairline border in both themes. */
export const elevation = {
  card: '0px 1px 3px rgba(0,0,0,0.03)',
  raised: '0px 12px 40px rgba(0,0,0,0.28)',
  none: undefined,
} as const;

/** Three voices: a wide display face for titles and hero numbers, a grotesque for reading, a mono for figures in tables. */
export const FACES = {
  display: { '500': 'Unbounded_500Medium', '600': 'Unbounded_600SemiBold', '700': 'Unbounded_700Bold', '800': 'Unbounded_800ExtraBold' },
  sans: { '400': 'Archivo_400Regular', '500': 'Archivo_500Medium', '600': 'Archivo_600SemiBold', '700': 'Archivo_700Bold' },
  mono: { '400': 'MartianMono_400Regular', '500': 'MartianMono_500Medium', '600': 'MartianMono_600SemiBold' },
} as const;

export const type = {
  display: { face: 'display', fontSize: 28, lineHeight: 32, fontWeight: '800', letterSpacing: -0.4 },
  title: { face: 'display', fontSize: 17, lineHeight: 22, fontWeight: '700', letterSpacing: -0.2 },
  heading: { face: 'sans', fontSize: 16, lineHeight: 21, fontWeight: '600' },
  body: { face: 'sans', fontSize: 15, lineHeight: 21, fontWeight: '400' },
  label: { face: 'sans', fontSize: 14, lineHeight: 18, fontWeight: '600' },
  caption: { face: 'sans', fontSize: 13, lineHeight: 17, fontWeight: '500' },
  tiny: { face: 'sans', fontSize: 11, lineHeight: 14, fontWeight: '600', letterSpacing: 0.2 },
  numeral: { face: 'display', fontSize: 44, lineHeight: 48, fontWeight: '700', letterSpacing: -1 },
  figure: { face: 'mono', fontSize: 13, lineHeight: 17, fontWeight: '500' },
} as const;

// Tabular numerals keep stat columns aligned.
export const tabular = { fontVariant: ['tabular-nums'] as ['tabular-nums'] };
