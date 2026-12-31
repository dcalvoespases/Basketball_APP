// Single source of truth for the visual design ("One ball"): every page is a half court. One flat panel above a 2 px
// line, a calm list below, and a single orange mark, the ball. Components never hardcode colours, sizes or shadows.
export type ThemeColors = {
  bg: string; // the page, and the circle on the halfway line
  up: string; // the panel above the line, and the court of a game
  soft: string; // a pressed or chosen spot: the team picker, the match action buttons, the "tonal" crest ground
  line: string; // the halfway line, the circle
  rule: string; // the thin line between two rows of a list
  text: string;
  textMuted: string;
  accent: string; // orange as text (links, today): 4.5 to 1 on bg and up
  accentFill: string; // the ball: dots, live mark, fills
  onAccent: string;
  going: string; // the ground of a game you are going to
  win: string; // a won game or a plus: only where it says won
  loss: string; // a lost game or a minus
  logoPlate: string;
  skeleton: string;
  overlay: string;
  court: string; // the shot chart's floor
};

export const light: ThemeColors = {
  bg: '#FFFFFF',
  up: '#EFF1F0',
  soft: '#E4E8E6',
  line: '#BFC5C2',
  rule: '#D9DEDB',
  text: '#101211',
  textMuted: '#5B615E',
  accent: '#B53C0A',
  accentFill: '#F2600C',
  onAccent: '#101211',
  going: '#FDE9DC',
  win: '#147A3A',
  loss: '#C0262D',
  logoPlate: '#FFFFFF',
  skeleton: '#E4E8E6',
  overlay: 'rgba(16,18,17,0.5)',
  court: '#EFF1F0',
};

export const dark: ThemeColors = {
  bg: '#0C0D0D',
  up: '#171918',
  soft: '#262A28',
  line: '#454B48',
  rule: '#303532',
  text: '#F3F5F3',
  textMuted: '#9BA19E',
  accent: '#FF7A2B',
  accentFill: '#FF6A13',
  onAccent: '#0C0D0D',
  going: '#33200F',
  win: '#4ADE80',
  loss: '#FF7B7B',
  logoPlate: '#F3F5F3',
  skeleton: '#262A28',
  overlay: 'rgba(0,0,0,0.7)',
  court: '#171918',
};

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;
export const radius = { thumb: 6, md: 10 } as const; // 10 for buttons and photos, 6 for small pictures; no cards
export const touch = 44; // minimum touch target
export const maxContentWidth = 600; // keeps wide web windows readable
export const SIDE = 20; // the page's side margin
export const ROW = 48; // a list row
export const GAME_ROW = 56;

/** Two voices: a wide display face for the one big thing on a page, a grotesque for everything else. */
export const FACES = {
  display: { '500': 'Unbounded_500Medium' }, // the only weight of the display face that is loaded
  sans: { '500': 'Archivo_500Medium', '600': 'Archivo_600SemiBold' },
} as const;

export const type = {
  display: { face: 'display', fontSize: 52, lineHeight: 60, fontWeight: '500', letterSpacing: -0.5 }, // one per page
  hero: { face: 'display', fontSize: 26, lineHeight: 34, fontWeight: '500' }, // a name as the one big thing
  score: { face: 'display', fontSize: 40, lineHeight: 48, fontWeight: '500', letterSpacing: -0.4 },
  words: { face: 'sans', fontSize: 20, lineHeight: 26, fontWeight: '600' },
  lead: { face: 'sans', fontSize: 21, lineHeight: 27, fontWeight: '600' }, // the first story
  day: { face: 'sans', fontSize: 19, lineHeight: 24, fontWeight: '500' }, // a day of the calendar
  title: { face: 'sans', fontSize: 17, lineHeight: 22, fontWeight: '600' },
  heading: { face: 'sans', fontSize: 16, lineHeight: 21, fontWeight: '600' },
  body: { face: 'sans', fontSize: 15, lineHeight: 20, fontWeight: '500' },
  label: { face: 'sans', fontSize: 15, lineHeight: 20, fontWeight: '600' },
  caption: { face: 'sans', fontSize: 13, lineHeight: 17, fontWeight: '500' },
} as const;

// Tabular numerals keep numbers aligned down a column.
export const tabular = { fontVariant: ['tabular-nums'] as ['tabular-nums'] };
