import type { ThemeColors } from '@/theme/tokens';

/** Color of a plus/minus value: green above zero, red below, neutral at zero or missing. */
export function plusMinusColor(value: number | null | undefined, c: ThemeColors): string {
  if (value == null || value === 0) return c.textMuted;
  return value > 0 ? c.positive : c.negative;
}

/** "+12", "-3", "0"; one decimal when the number has a fractional part. */
export function signed(value: number | null | undefined): string {
  if (value == null) return '—';
  const n = Number.isInteger(value) ? String(value) : value.toFixed(1);
  return value > 0 ? `+${n}` : n;
}

// Sequential ramps whose lightness falls monotonically, so the order reads even without hue:
// shooting % in ACB orange (pale peach to burnt orange), volume in a neutral grey.
const FG_RAMP = ['#FFF1E6', '#FFC79E', '#FF8A3D', '#D9480F', '#6B2007'];
const VOL_RAMP = ['#EDEBE8', '#C9C5BF', '#97918A', '#5C5752', '#262321'];
export const FG_DOMAIN = { low: 20, high: 70 };

const hex = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
function ramp(stops: string[], t: number): string {
  const x = Math.max(0, Math.min(1, t)) * (stops.length - 1);
  const i = Math.min(stops.length - 2, Math.floor(x));
  const a = hex(stops[i]), b = hex(stops[i + 1]);
  return `#${a.map((v, k) => Math.round(v + (b[k] - v) * (x - i)).toString(16).padStart(2, '0')).join('')}`;
}

/** FG% (0-100) -> colour; 20% or less is the palest, 70% or more the deepest. Null when there is no data. */
export function zoneColor(pct: number | null | undefined): string | null {
  return pct == null ? null : ramp(FG_RAMP, (pct - FG_DOMAIN.low) / (FG_DOMAIN.high - FG_DOMAIN.low));
}

/** Volume mode: attempts relative to the busiest zone. */
export function volumeColor(attempts: number, maxAttempts: number): string | null {
  return attempts && maxAttempts ? ramp(VOL_RAMP, attempts / maxAttempts) : null;
}

export const FG_SWATCHES = [0, 0.25, 0.5, 0.75, 1].map((t) => ramp(FG_RAMP, t));
export const VOL_SWATCHES = [0, 0.25, 0.5, 0.75, 1].map((t) => ramp(VOL_RAMP, t));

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
