import type { Stats } from '@/api/types';

/** Field-goal % (0-100) from 2-point and 3-point makes/attempts, or null when there are no attempts. */
export function fgPct(s: Stats | null | undefined): number | null {
  if (!s) return null;
  const made = (s.fg2_made ?? 0) + (s.fg3_made ?? 0);
  const att = (s.fg2_attempted ?? 0) + (s.fg3_attempted ?? 0);
  return att ? Math.round((1000 * made) / att) / 10 : null;
}
