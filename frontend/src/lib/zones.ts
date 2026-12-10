import type { Standing } from '@/api/types';
import { LEAGUE_RULES, type LeagueRules } from '@/config/leagueRules';

export type RowZone = { playoffs: boolean; relegation: boolean; copa: boolean };

/** Qualification / relegation flags per team id, computed from the current table order. */
export function standingZones(rows: Standing[], rules: LeagueRules = LEAGUE_RULES): Map<number, RowZone> {
  const sorted = [...rows].sort((a, b) => a.position - b.position);
  const out = new Map<number, RowZone>();
  const host = sorted.find((r) => r.team.name.toLowerCase() === rules.copa.hostName.toLowerCase());
  let copaLeft = rules.copa.places - (host ? 1 : 0); // seats left for the non-host teams
  sorted.forEach((r, i) => {
    const isHost = r === host;
    const copa = isHost || (copaLeft > 0 && (copaLeft--, true));
    out.set(r.team.id, { playoffs: i < rules.playoffs.places, relegation: i >= sorted.length - rules.relegation.places, copa });
  });
  return out;
}
