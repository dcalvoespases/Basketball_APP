import type { Stats } from '@/api/types';

/** Field-goal % (0-100) from 2-point and 3-point makes/attempts, or null when there are no attempts. */
export function fgPct(s: Stats | null | undefined): number | null {
  if (!s) return null;
  const made = (s.fg2_made ?? 0) + (s.fg3_made ?? 0);
  const att = (s.fg2_attempted ?? 0) + (s.fg3_attempted ?? 0);
  return att ? Math.round((1000 * made) / att) / 10 : null;
}

/** Per-game levels of a top ACB player; the radar shows each stat as a share of these (capped at 100%). */
export const RADAR_BENCH = { points: 20, rebounds: 8, assists: 6, steals: 2, blocks: 1.5, valuation: 20 } as const;
export type RadarKey = keyof typeof RADAR_BENCH;

export function radarShares(s: Stats | null | undefined): Record<RadarKey, number> {
  const out = {} as Record<RadarKey, number>;
  for (const k of Object.keys(RADAR_BENCH) as RadarKey[]) out[k] = Math.max(0, Math.min(1, (s?.[k] ?? 0) / RADAR_BENCH[k]));
  return out;
}

/** 2-point % (0-100) or null when there are no attempts. */
export function fg2Pct(s: Stats | null | undefined): number | null {
  return s?.fg2_attempted ? Math.round((1000 * (s.fg2_made ?? 0)) / s.fg2_attempted) / 10 : null;
}
