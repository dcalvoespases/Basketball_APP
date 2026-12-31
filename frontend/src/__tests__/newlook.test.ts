import type { BoxPlayer, BoxSide, Match, Standing, TeamBrief } from '@/api/types';
import { formatTitle, keepScores, usualName } from '@/lib/format';
import { heroOf } from '@/lib/insights';
import { bestPlayers, decisiveQuarter, pickBoard } from '@/lib/matches';
import ca from '@/locales/ca.json';
import en from '@/locales/en.json';
import es from '@/locales/es.json';

const team = (id: number): TeamBrief => ({ id, name: `T${id}`, short_name: `T${id}`, abbr: `T${id}`, logo: null, color: null, text_color: null });
let mid = 0;
const game = (home: number, away: number, hs: number | null, as: number | null, start: string, over: Partial<Match> = {}): Match => ({
  id: ++mid, round: 1, start_utc: start, date: start.slice(0, 10), time: '20:00', status: '', state: hs == null ? 'scheduled' : 'finished', status_label: '',
  quarter: null, time_left: null, quarter_scores: [], home: { team: team(home), score: hs }, away: { team: team(away), score: as }, ...over,
});
const q = (...s: [number, number][]) => s.map(([home, away], i) => ({ quarter: i + 1, home, away }));

describe('the quarter that decided a game', () => {
  it('is named when the winner got 5 or more ahead in a quarter', () => {
    const m = game(1, 2, 80, 70, '2026-12-10T18:00:00Z', { quarter_scores: q([20, 20], [15, 25], [30, 15], [15, 10]) });
    expect(decisiveQuarter(m)).toEqual({ winner: 'home', quarter: 3, score: '30-15' });
  });
  it('is the winner side even when the winner is away', () => {
    const m = game(1, 2, 70, 80, '2026-12-10T18:00:00Z', { quarter_scores: q([20, 25], [15, 18], [20, 17], [15, 20]) });
    expect(decisiveQuarter(m)).toEqual({ winner: 'away', quarter: 1, score: '25-20' });
  });
  it('is left out when the best margin is under 5, on a tie or before the end', () => {
    expect(decisiveQuarter(game(1, 2, 80, 78, '2026-12-10T18:00:00Z', { quarter_scores: q([20, 19], [20, 18], [20, 21], [20, 20]) }))).toBeNull();
    expect(decisiveQuarter(game(1, 2, 80, 80, '2026-12-10T18:00:00Z', { quarter_scores: q([30, 10], [10, 30], [20, 20], [20, 20]) }))).toBeNull();
    expect(decisiveQuarter(game(1, 2, 40, 30, '2026-12-10T18:00:00Z', { state: 'live', quarter_scores: q([40, 30]) }))).toBeNull();
  });
  it('does not count overtime', () => {
    const m = game(1, 2, 100, 95, '2026-12-10T18:00:00Z', { quarter_scores: [...q([20, 20], [20, 20], [20, 20], [20, 20]), { quarter: 5, home: 20, away: 15 }] });
    expect(decisiveQuarter(m)).toBeNull();
  });
});

describe('the game on the Today board', () => {
  const today = '2026-12-10';
  const mine = game(1, 2, null, null, '2026-12-10T19:00:00Z');
  const other = game(3, 4, null, null, '2026-12-10T17:00:00Z');
  const live = game(5, 6, 20, 18, '2026-12-10T16:00:00Z', { state: 'live' });
  const next = game(1, 7, null, null, '2026-12-20T19:00:00Z');
  it('is your live game, then your game today, then any live game', () => {
    expect(pickBoard([other, mine, live], today, 1)?.id).toBe(mine.id);
    expect(pickBoard([other, mine, game(1, 8, 5, 4, '2026-12-10T15:00:00Z', { state: 'live' })], today, 1)?.home.team?.id).toBe(1);
    expect(pickBoard([other, live], today, 1)?.id).toBe(live.id);
  });
  it('is the next game of your team on a day without one, and the first game of the day without a favourite', () => {
    expect(pickBoard([next, game(3, 4, null, null, '2026-12-11T17:00:00Z')], today, 1)?.id).toBe(next.id);
    expect(pickBoard([mine, other], today, null)?.id).toBe(other.id);
  });
  it('is nothing when there is no game at all', () => expect(pickBoard([], today, 1)).toBeNull());
});

describe('the team a Standings page is about', () => {
  const row = (id: number, position: number) => ({ position, team: team(id) }) as Standing;
  const rows = [row(3, 3), row(1, 1), row(2, 2)];
  it('is your team, or the leader without one', () => {
    expect(heroOf(rows, 2)?.team.id).toBe(2);
    expect(heroOf(rows, null)?.team.id).toBe(1);
    expect(heroOf(rows, 99)?.team.id).toBe(1);
    expect(heroOf([], 1)).toBeNull();
  });
});

describe('best players of a game', () => {
  const p = (id: number, points: number, rebounds: number, assists: number, minutes = '10:00'): BoxPlayer => ({ player_id: id, name: `P${id}`, number: null, photo: null, minutes, points, rebounds, assists } as BoxPlayer);
  const side = (...players: BoxPlayer[]): BoxSide => ({ on_court: players.slice(0, 1), bench: players.slice(1) } as BoxSide);
  it('takes the first of two level players and skips players who did not play', () => {
    const out = bestPlayers({ home: side(p(1, 10, 2, 2), p(2, 10, 7, 1), p(3, 30, 9, 9, '0:00')), away: side(p(4, 4, 4, 4)) });
    expect(out.map((r) => [r.key, r.home.player_id, r.away.player_id])).toEqual([['points', 1, 4], ['rebounds', 2, 4], ['assists', 1, 4]]);
  });
  it('leaves everything out while a side has nobody on the floor yet', () => {
    expect(bestPlayers({ home: side(p(1, 2, 2, 2)), away: side(p(4, 4, 4, 4, '0:00')) })).toEqual([]);
  });
});

describe('ordinals', () => {
  it('exist for 1 to 20 in every language', () => {
    for (const l of [en, es, ca]) for (let i = 1; i <= 20; i++) expect((l.ord as Record<string, string>)[String(i)]).toBeTruthy();
  });
});

describe('names and titles', () => {
  it('uses the usual name of a club in tight rows and keeps unknown ones', () => {
    expect(usualName('Casademont Zgz')).toBe('Zaragoza');
    expect(usualName('Real Madrid')).toBe('Real Madrid');
    expect(usualName(null)).toBe('–');
  });
  it('writes a date title with a capital in every language', () => {
    expect(formatTitle('2026-12-31', 'ca-ES', { weekday: 'long', day: 'numeric', month: 'long' })).toMatch(/^D/);
    expect(formatTitle('2026-12-01', 'es-ES', { weekday: undefined, day: undefined, month: 'long' })).toBe('Diciembre');
  });
});

describe('scores in a sentence', () => {
  it('hold together, and nothing else changes', () => {
    expect(keepScores('Unicaja won it, 30-15')).toBe('Unicaja won it, 30\u201115');
    expect(keepScores('88-70 and 101-99-3')).toBe('88\u201170 and 101\u201199\u20113');
    expect(keepScores('-3, +/-, home - away, Foo-Bar')).toBe('-3, +/-, home - away, Foo-Bar');
  });
});
