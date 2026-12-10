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

// Cold (low FG%) -> neutral -> hot (high FG%), colour-blind friendly blue/orange scale.
const COLD = [59, 130, 246];
const MID = [148, 163, 184];
const HOT = [242, 107, 29];
const lerp = (a: number[], b: number[], t: number) => a.map((v, i) => Math.round(v + (b[i] - v) * t));

/** FG% (0-100) -> rgb string. 25% or less is cold, 45% neutral, 65% or more hot. */
export function zoneColor(pct: number | null | undefined): string {
  if (pct == null) return 'rgba(148,163,184,0.12)';
  const t = Math.max(0, Math.min(1, (pct - 25) / 40));
  const rgb = t < 0.5 ? lerp(COLD, MID, t / 0.5) : lerp(MID, HOT, (t - 0.5) / 0.5);
  return `rgb(${rgb.join(',')})`;
}

/** Volume mode: opacity of the accent colour grows with the attempts share of the busiest zone. */
export function volumeOpacity(attempts: number, maxAttempts: number): number {
  if (!attempts || !maxAttempts) return 0.06;
  return 0.18 + 0.72 * (attempts / maxAttempts);
}
