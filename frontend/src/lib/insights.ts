// Numbers turned into plain words for a new fan: where the season is, what a position means, which days have games.
import type { Match, Standing } from '@/api/types';
import { LEAGUE_RULES, type LeagueRules } from '@/config/leagueRules';

export type SeasonProgress = { total: number; done: number; current: number | null };

/** Rounds in the season, rounds fully played and the first round with a game still to play. */
export function seasonProgress(matches: Match[]): SeasonProgress {
  const rounds = new Map<number, boolean>(); // round -> every game finished
  for (const m of matches) rounds.set(m.round, (rounds.get(m.round) ?? true) && m.state === 'finished');
  const sorted = [...rounds.entries()].sort((a, b) => a[0] - b[0]);
  const open = sorted.find(([, done]) => !done);
  return { total: sorted.length ? sorted[sorted.length - 1][0] : 0, done: sorted.filter(([, done]) => done).length, current: open ? open[0] : null };
}

export type TableStatus = {
  position: number; wins: number; losses: number; played: number; winPct: number;
  zone: 'playoffs' | 'middle' | 'relegation';
  /** Inside the playoff places: wins clear of the first team outside. Outside: wins behind the last team inside (negative). */
  playoffGap: number;
  /** Wins above the first relegation place (negative when inside the relegation places). */
  safetyGap: number;
};

/** Where a team stands and how far it is from the playoff and relegation lines, counted in wins. */
export function tableStatus(rows: Standing[], teamId: number, rules: LeagueRules = LEAGUE_RULES): TableStatus | null {
  const sorted = [...rows].sort((a, b) => a.position - b.position);
  const i = sorted.findIndex((r) => r.team.id === teamId);
  if (i < 0) return null;
  const me = sorted[i];
  const n = sorted.length;
  const lastIn = sorted[rules.playoffs.places - 1];
  const firstOut = sorted[rules.playoffs.places];
  const firstDown = sorted[n - rules.relegation.places];
  const lastSafe = sorted[n - rules.relegation.places - 1];
  const inPlayoffs = i < rules.playoffs.places;
  const inRelegation = i >= n - rules.relegation.places;
  return {
    position: me.position, wins: me.wins, losses: me.losses, played: me.played,
    winPct: me.played ? me.wins / me.played : 0,
    zone: inPlayoffs ? 'playoffs' : inRelegation ? 'relegation' : 'middle',
    playoffGap: inPlayoffs ? me.wins - (firstOut?.wins ?? me.wins) : me.wins - (lastIn?.wins ?? me.wins),
    safetyGap: inRelegation ? me.wins - (lastSafe?.wins ?? me.wins) : me.wins - (firstDown?.wins ?? me.wins),
  };
}

export type DayStats = { total: number; finished: number; live: number };

/** Games per calendar day (Madrid dates from the backend). */
export function matchDays(matches: Match[]): Map<string, DayStats> {
  const out = new Map<string, DayStats>();
  for (const m of matches) {
    if (!m.date || m.state === 'unscheduled') continue;
    const d = out.get(m.date) ?? { total: 0, finished: 0, live: 0 };
    d.total += 1;
    if (m.state === 'finished') d.finished += 1;
    if (m.state === 'live') d.live += 1;
    out.set(m.date, d);
  }
  return out;
}

/** "YYYY-MM-DD" plus n days. */
export function addDays(iso: string, n: number): string {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** The seven days (Monday first) of the week that contains `iso`. */
export function weekOf(iso: string): string[] {
  const dow = (new Date(`${iso}T12:00:00Z`).getUTCDay() + 6) % 7; // Monday = 0
  return Array.from({ length: 7 }, (_, i) => addDays(iso, i - dow));
}

/** The weeks (Monday first, each seven days) that cover the month of `iso`; days of other months fill the edges. */
export function monthGrid(iso: string): string[][] {
  const first = `${iso.slice(0, 7)}-01`;
  const weeks: string[][] = [];
  for (let start = weekOf(first)[0]; start.slice(0, 7) <= iso.slice(0, 7) || weeks.length === 0; start = addDays(start, 7)) {
    weeks.push(weekOf(start));
  }
  return weeks;
}

/** The same month moved by `n` months, as its first day. */
export function addMonths(iso: string, n: number): string {
  const d = new Date(`${iso.slice(0, 7)}-01T12:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + n);
  return d.toISOString().slice(0, 10);
}

/** Day to open the calendar on: today if it has games, else the next day with games, else the last one. */
export function defaultDay(days: Map<string, DayStats>, today: string): string {
  const dates = [...days.keys()].sort();
  if (days.has(today) || !dates.length) return today;
  return dates.find((d) => d > today) ?? dates[dates.length - 1];
}

/** The team a Standings page is about: yours, or the leader when there is no favourite (or it is not in the table). */
export function heroOf(rows: Standing[], favId: number | null): Standing | null {
  const sorted = [...rows].sort((a, b) => a.position - b.position);
  return sorted.find((r) => r.team.id === favId) ?? sorted[0] ?? null;
}
