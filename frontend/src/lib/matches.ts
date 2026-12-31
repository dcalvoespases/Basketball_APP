import type { BoxPlayer, BoxSide, CalendarEntry, Match, TeamBrief } from '@/api/types';

const finished = (m: Match) => m.state === 'finished' && m.home.score != null && m.away.score != null;
const byStart = (a: Match, b: Match) => (a.start_utc ?? '').localeCompare(b.start_utc ?? '') || a.id - b.id;

/** Result of a finished match for one team, or null if it was not theirs / not finished. */
export function resultFor(m: Match, teamId: number): 'W' | 'L' | null {
  if (!finished(m)) return null;
  const home = m.home.team?.id === teamId;
  if (!home && m.away.team?.id !== teamId) return null;
  const mine = home ? m.home.score! : m.away.score!;
  const theirs = home ? m.away.score! : m.home.score!;
  return mine > theirs ? 'W' : 'L';
}

/** Last `n` results of a team, oldest first. */
export function teamForm(matches: Match[], teamId: number, n = 5): ('W' | 'L')[] {
  return matches.filter((m) => resultFor(m, teamId)).sort(byStart).slice(-n).map((m) => resultFor(m, teamId)!);
}

/** Matches live now or on the given Madrid calendar day, in start order. */
export function liveOrToday(matches: Match[], today: string): Match[] {
  return matches.filter((m) => m.state === 'live' || (m.date === today && m.state !== 'unscheduled')).sort(byStart);
}

/** Games still to play (or live), soonest first: of one team, or of the whole league when `teamId` is null. */
export function upcomingOf(matches: Match[], teamId: number | null): Match[] {
  return matches.filter((m) => (m.state === 'scheduled' || m.state === 'live') && m.start_utc
    && (teamId == null || m.home.team?.id === teamId || m.away.team?.id === teamId)).sort(byStart);
}

export function nextMatchOf(matches: Match[], teamId: number): Match | null {
  return upcomingOf(matches, teamId)[0] ?? null;
}

/** Finished matches already played between two teams this season, newest first. */
export function headToHead(matches: Match[], a: number, b: number): Match[] {
  const ids = new Set([a, b]);
  return matches.filter((m) => finished(m) && ids.has(m.home.team?.id ?? -1) && ids.has(m.away.team?.id ?? -2)).sort(byStart).reverse();
}

export type RoundGroup = { round: number; matches: Match[] };

/** Group by round keeping the order of the input (callers sort ascending or descending first). */
export function groupByRound(matches: Match[]): RoundGroup[] {
  const out: RoundGroup[] = [];
  for (const m of matches) {
    const last = out[out.length - 1];
    if (last && last.round === m.round) last.matches.push(m);
    else out.push({ round: m.round, matches: [m] });
  }
  return out;
}

/** A team's calendar entry as the match it is, so the same card can draw it (the home team always first). */
export function matchOfEntry(e: CalendarEntry, me: TeamBrief): Match {
  const mine = e.score ? e.score.team : null, theirs = e.score ? e.score.opponent : null;
  return {
    id: e.match_id, round: e.round, start_utc: e.start_utc, date: e.date, time: e.time, status: e.state, state: e.state,
    status_label: e.status_label, quarter: null, time_left: null, quarter_scores: [],
    home: { team: e.is_home ? me : e.opponent, score: e.is_home ? mine : theirs },
    away: { team: e.is_home ? e.opponent : me, score: e.is_home ? theirs : mine },
  };
}

export type LeaderStat = 'points' | 'rebounds' | 'assists' | 'steals' | 'blocks' | 'plus_minus';
/** The stats to choose from above a list of players or games: a short word on screen, the full one for screen readers. */
export const STAT_WORDS: { key: LeaderStat; label: string; say: string }[] = [
  { key: 'points', label: 'stat.pts', say: 'info.leadersPoints' }, { key: 'rebounds', label: 'stat.reb', say: 'info.leadersRebounds' },
  { key: 'assists', label: 'stat.ast', say: 'info.leadersAssists' }, { key: 'steals', label: 'stat.stl', say: 'info.leadersSteals' },
  { key: 'blocks', label: 'stat.blk', say: 'info.leadersBlocks' }, { key: 'plus_minus', label: 'stat.pm', say: 'info.leadersPlusMinus' },
];
/** The season list with the fresher live copies swapped in (live scores poll faster than the full list). */
export function withLive(all: Match[], live: Match[]): Match[] {
  if (!live.length) return all;
  const byId = new Map(live.map((m) => [m.id, m]));
  return all.map((m) => byId.get(m.id) ?? m);
}

/** True when a match that was live before is no longer in the live list (it just ended). */
export function liveEnded(before: number[], now: number[]): boolean {
  const cur = new Set(now);
  return before.some((id) => !cur.has(id));
}

/** The one game the Today board shows: yours when it is live or today, else any live game, else your next one; without a
 * favourite team the day's next game (or its last, when all are done), and failing that the league's next. */
export function pickBoard(matches: Match[], today: string, favId: number | null): Match | null {
  const mine = (m: Match) => favId != null && (m.home.team?.id === favId || m.away.team?.id === favId);
  const live = matches.filter((m) => m.state === 'live').sort(byStart);
  const day = matches.filter((m) => m.date === today && m.state !== 'unscheduled').sort(byStart);
  const open = day.find((m) => m.state !== 'finished') ?? day[day.length - 1];
  return live.find(mine) ?? day.find(mine) ?? live[0]
    ?? (favId != null ? upcomingOf(matches, favId)[0] : open) ?? upcomingOf(matches, null)[0] ?? null;
}

/** The quarter in which the winner got furthest ahead, only when that was by 5 or more (a clear turning point): its number and the
 * quarter's score with the winner's points first. Overtime does not count. */
export function decisiveQuarter(m: Pick<Match, 'state' | 'home' | 'away' | 'quarter_scores'>): { winner: 'home' | 'away'; quarter: number; score: string } | null {
  const [h, a] = [m.home.score, m.away.score];
  if (m.state !== 'finished' || h == null || a == null || h === a) return null;
  const winner = h > a ? 'home' : 'away', loser = winner === 'home' ? 'away' : 'home';
  const best = m.quarter_scores.filter((q) => q.quarter <= 4).reduce<{ q: number; by: number; score: string } | null>((top, q) => {
    const by = q[winner] - q[loser];
    return !top || by > top.by ? { q: q.quarter, by, score: `${q[winner]}-${q[loser]}` } : top;
  }, null);
  return best && best.by >= 5 ? { winner, quarter: best.q, score: best.score } : null;
}

/** A player who has been on the floor (a bench player with 0:00 has not). */
export const played = (p: BoxPlayer) => !!p.minutes && !/^0?0:00$/.test(p.minutes);

export type BestKey = 'points' | 'rebounds' | 'assists';
/** The best of each team in points, rebounds and assists: the first one when two are level; a stat is left out when a side has nobody yet. */
export function bestPlayers(box: { home: BoxSide; away: BoxSide }): { key: BestKey; home: BoxPlayer; away: BoxPlayer }[] {
  const top = (side: BoxSide, key: BestKey) => [...side.on_court, ...side.bench].filter(played).reduce<BoxPlayer | null>((b, p) => (!b || p[key] > b[key] ? p : b), null);
  return (['points', 'rebounds', 'assists'] as const).flatMap((key) => { const home = top(box.home, key), away = top(box.away, key); return home && away ? [{ key, home, away }] : []; });
}
