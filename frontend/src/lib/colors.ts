import { formatNumber } from '@/lib/format';
import type { ThemeColors } from '@/theme/tokens';

/** Color of a plus/minus value: green above zero, red below, neutral at zero or missing. */
export function plusMinusColor(value: number | null | undefined, c: ThemeColors): string {
  if (value == null || value === 0) return c.textMuted;
  return value > 0 ? c.win : c.loss;
}

/** Text colours of a pair of scores: the winner in ink, the loser quieter; both ink when level or missing. */
export function scoreColors(a: number | null | undefined, b: number | null | undefined, c: ThemeColors): [string, string] {
  if (a == null || b == null || a === b) return [c.text, c.text];
  return a > b ? [c.text, c.textMuted] : [c.textMuted, c.text];
}

/** "+12", "-3", "0"; one decimal (in the language's format) when the number has a fractional part. */
export function signed(value: number | null | undefined, lang = 'en'): string {
  if (value == null) return '–';
  const n = formatNumber(value, lang, Number.isInteger(value) ? 0 : 1);
  return value > 0 ? `+${n}` : n;
}

// Sequential ramps whose lightness falls monotonically, so the order reads even without hue:
// shooting % in ACB orange (pale peach to burnt orange), volume in a neutral grey.
// On the dark court the ramps run the other way (dim to bright), so cold zones do not glare.
const FG_RAMP = ['#FFF1E6', '#FFC79E', '#FF8A3D', '#D9480F', '#6B2007'];
const VOL_RAMP = ['#EDEBE8', '#C9C5BF', '#97918A', '#5C5752', '#262321'];
const FG_RAMP_DARK = ['#3A2418', '#7A3410', '#C2470F', '#F26B1D', '#FFB27A'];
const VOL_RAMP_DARK = ['#2E2B29', '#4D4844', '#78716B', '#A9A29B', '#E5E1DC'];
export const FG_DOMAIN = { low: 20, high: 70 };

const hex = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
function ramp(stops: string[], t: number): string {
  const x = Math.max(0, Math.min(1, t)) * (stops.length - 1);
  const i = Math.min(stops.length - 2, Math.floor(x));
  const a = hex(stops[i]), b = hex(stops[i + 1]);
  return `#${a.map((v, k) => Math.round(v + (b[k] - v) * (x - i)).toString(16).padStart(2, '0')).join('')}`;
}

/** FG% (0-100) -> colour; 20% or less is the palest, 70% or more the deepest. Null when there is no data. */
export function zoneColor(pct: number | null | undefined, dark = false): string | null {
  return pct == null ? null : ramp(dark ? FG_RAMP_DARK : FG_RAMP, (pct - FG_DOMAIN.low) / (FG_DOMAIN.high - FG_DOMAIN.low));
}

/** Volume mode: attempts relative to the busiest zone. */
export function volumeColor(attempts: number, maxAttempts: number, dark = false): string | null {
  return attempts && maxAttempts ? ramp(dark ? VOL_RAMP_DARK : VOL_RAMP, attempts / maxAttempts) : null;
}

/** Legend swatches, palest to deepest, for the given mode and colour scheme. */
export const swatches = (mode: 'fg' | 'vol', dark: boolean) =>
  [0, 0.25, 0.5, 0.75, 1].map((t) => ramp(mode === 'fg' ? (dark ? FG_RAMP_DARK : FG_RAMP) : (dark ? VOL_RAMP_DARK : VOL_RAMP), t));

/** Dark or white text, whichever has the better contrast on the given #rrggbb colour. */
export function readableOn(bg: string): string {
  const [r, g, b] = hex(bg).map((v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return lum > 0.3 ? '#0A0A0A' : '#FFFFFF';
}

/** Blend colour a towards b (t=0 gives a, t=1 gives b); both #rrggbb. */
export function mix(a: string, b: string, t: number): string {
  const x = hex(a), y = hex(b);
  return `#${x.map((v, k) => Math.round(v + (y[k] - v) * t).toString(16).padStart(2, '0')).join('')}`;
}
