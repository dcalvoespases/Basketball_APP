import type { Match } from '@/api/types';
import { nextMatchProps, nextMatchTimeline } from '@/widgets/data';

const team = (id: number, name: string) => ({ id, short_name: name, color: '#112233' }) as never;
const game = (id: number, h: number, a: number, start: string, state: Match['state'] = 'scheduled'): Match => ({
  id, round: 1, start_utc: start, date: start.slice(0, 10), time: '20:30', status: '', state, status_label: '', quarter: null, time_left: null,
  quarter_scores: [], home: { team: team(h, `T${h}`), score: null }, away: { team: team(a, `T${a}`), score: null },
});
const t = (k: string) => k;
const list = [game(1, 1, 2, '2026-01-10T19:30:00Z'), game(2, 3, 4, '2026-01-09T19:30:00Z'), game(3, 2, 3, '2026-01-12T19:30:00Z'), game(4, 1, 4, '2026-01-01T19:30:00Z', 'finished')];

test('favorite team: its own next game, finished games ignored', () => {
  const p = nextMatchProps(list, 3, t);
  expect(p.home + p.away).toBe('T3T4');
  expect(p.url).toBe('acbbasketball://match/2');
});
test('no favorite: the soonest game of the league', () => expect(nextMatchProps(list, null, t).url).toBe('acbbasketball://match/2'));
test('favorite with nothing left: falls back to the league', () => expect(nextMatchProps(list, 99, t).empty).toBe(false));
test('nothing to play: empty text', () => expect(nextMatchProps([list[3]], null, t).empty).toBe(true));
test('iOS timeline: first now, then each game from the start of the one before', () => {
  const now = new Date('2026-01-08T00:00:00Z');
  const tl = nextMatchTimeline(list, 2, t, now);
  expect(tl.map((e) => e.props.url)).toEqual(['acbbasketball://match/1', 'acbbasketball://match/3']);
  expect(tl[0].date).toBe(now);
  expect(tl[1].date.toISOString()).toBe('2026-01-10T19:30:00.000Z');
});
