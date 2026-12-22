import type { Match } from '@/api/types';
import { nextMatches } from '@/widgets/data';

const team = (id: number) => ({ id, name: `Team ${id}`, short_name: `T${id}`, abbr: `T${id}`, logo: `https://x/${id}.png`, color: null, text_color: null });
const game = (id: number, h: number, a: number, start: string, state: Match['state'] = 'scheduled'): Match => ({
  id, round: 1, start_utc: start, date: start.slice(0, 10), time: '20:30', status: '', state, status_label: '', quarter: null, time_left: null,
  quarter_scores: [], home: { team: team(h), score: null }, away: { team: team(a), score: null },
});
const t = (k: string) => k;
const list = [game(1, 1, 2, '2026-01-10T19:30:00Z'), game(2, 3, 4, '2026-01-09T19:30:00Z'), game(3, 2, 3, '2026-01-12T19:30:00Z'), game(4, 1, 4, '2026-01-01T19:30:00Z', 'finished')];

const now = new Date('2026-01-08T00:00:00Z');
const first = (fav: number | null, from = list) => nextMatches(from, fav, t, 'system', now, 1)[0].props;

test('favorite team: its own next game, home first, time and DD/MM, finished games ignored', () => {
  const p = first(3);
  expect([p.home.abbr, p.away.abbr, p.time, p.day]).toEqual(['T3', 'T4', '20:30', '09/01']);
  expect(p.url).toBe('acbbasketball://match/2');
});
test('no favorite: the soonest game of the league', () => expect(first(null).url).toBe('acbbasketball://match/2'));
test('favorite with nothing left: falls back to the league', () => expect(first(99).empty).toBe(false));
test('nothing to play: empty text', () => expect(first(null, [list[3]]).empty).toBe(true));
test('iOS timeline: first now, then each game from the start of the one before', () => {
  const tl = nextMatches(list, 2, t, 'system', now, 3);
  expect(tl.map((e) => e.props.url)).toEqual(['acbbasketball://match/1', 'acbbasketball://match/3']);
  expect(tl[0].date).toBe(now);
  expect(tl[1].date.toISOString()).toBe('2026-01-10T19:30:00.000Z');
});
