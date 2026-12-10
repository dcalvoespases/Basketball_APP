import { resolveBaseUrl } from '@/api/client';
import type { ApiEvent, Match, NewsItem, RosterPlayer, TeamBrief } from '@/api/types';
import { plusMinusColor, signed, volumeOpacity, zoneColor } from '@/lib/colors';
import { fromSvg, toSvg, zoneAt } from '@/lib/court';
import { buildFeed } from '@/lib/feed';
import { formatBirthDate, formatDate, formatNumber, madridToday, timeAgo } from '@/lib/format';
import { pickLanguage } from '@/lib/language';
import { groupByRound, headToHead, leaders, liveOrToday, nextMatchOf, teamForm } from '@/lib/matches';
import { fgPct } from '@/lib/stats';
import { parsePrefs, DEFAULT_PREFS } from '@/state/prefs';
import { dark, light } from '@/theme/tokens';

const team = (id: number): TeamBrief => ({ id, name: `T${id}`, short_name: `T${id}`, abbr: `T${id}`, logo: null, color: null, text_color: null });
let mid = 0;
const match = (home: number, away: number, hs: number | null, as: number | null, start: string, over: Partial<Match> = {}): Match => ({
  id: ++mid, round: 1, start_utc: start, date: start.slice(0, 10), time: '20:00', status: hs == null ? 'NOT_STARTED' : 'FINALIZED',
  state: hs == null ? 'scheduled' : 'finished', status_label: '', quarter: null, time_left: null, quarter_scores: [],
  home: { team: team(home), score: hs }, away: { team: team(away), score: as }, ...over,
});

describe('colors', () => {
  it('colors plus/minus by sign', () => {
    expect(plusMinusColor(5, light)).toBe(light.positive);
    expect(plusMinusColor(-1, dark)).toBe(dark.negative);
    expect(plusMinusColor(0, light)).toBe(light.textMuted);
    expect(plusMinusColor(null, light)).toBe(light.textMuted);
  });
  it('formats signed values', () => {
    expect(signed(12)).toBe('+12');
    expect(signed(-3)).toBe('-3');
    expect(signed(0)).toBe('0');
    expect(signed(12.5)).toBe('+12.5');
    expect(signed(undefined)).toBe('—');
  });
  it('zone color goes cold to hot and handles no data', () => {
    expect(zoneColor(10)).toBe('rgb(59,130,246)');
    expect(zoneColor(90)).toBe('rgb(242,107,29)');
    expect(zoneColor(45)).toBe('rgb(148,163,184)');
    expect(zoneColor(null)).toContain('rgba');
  });
  it('volume opacity grows with attempts', () => {
    expect(volumeOpacity(0, 10)).toBeLessThan(volumeOpacity(1, 10));
    expect(volumeOpacity(10, 10)).toBeCloseTo(0.9);
  });
});

describe('language and formatting', () => {
  it('picks the first supported device language', () => {
    expect(pickLanguage(['fr-FR', 'ca-ES', 'es'], ['ca', 'es', 'en'], 'en')).toBe('ca');
    expect(pickLanguage(['de', 'fr'], ['ca', 'es', 'en'], 'en')).toBe('en');
    expect(pickLanguage([null, undefined], ['en'], 'en')).toBe('en');
  });
  it('formats dates and numbers with the active locale', () => {
    expect(formatDate('2026-09-27', 'en', { weekday: undefined })).toBe('Sep 27');
    expect(formatDate('2026-09-27', 'es', { weekday: undefined })).toContain('sept');
    expect(formatNumber(12.5, 'es', 1)).toBe('12,5');
    expect(formatNumber(null, 'en')).toBe('—');
    expect(formatBirthDate('03-01-2001', 'en')).toContain('2001');
    expect(formatBirthDate('weird', 'en')).toBe('weird');
  });
  it('formats relative time', () => {
    const now = Date.parse('2026-12-10T12:00:00Z');
    expect(timeAgo('2026-12-10T11:00:00Z', 'en', now)).toMatch(/1 hr\. ago/);
    expect(timeAgo('2026-12-10T11:55:00Z', 'en', now)).toMatch(/5 min\. ago/);
    expect(timeAgo('2026-12-10T11:59:50Z', 'en', now)).toBe('now');
    expect(timeAgo('2026-11-01T12:00:00Z', 'en', now)).toBe('Nov 1');
  });
  it('gives the Madrid calendar day', () => {
    expect(madridToday(Date.parse('2026-12-10T23:30:00Z'))).toBe('2026-12-11');
  });
});

describe('matches', () => {
  const ms = [
    match(1, 2, 90, 80, '2026-10-01T18:00:00Z'), match(3, 1, 70, 75, '2026-10-08T18:00:00Z'),
    match(1, 4, 60, 70, '2026-10-15T18:00:00Z'), match(1, 2, null, null, '2026-12-10T18:00:00Z'),
    match(2, 1, 88, 80, '2026-10-20T18:00:00Z', { round: 4 }), match(1, 5, null, null, '2027-01-10T18:00:00Z', { round: 9 }),
  ];
  it('computes form oldest first', () => expect(teamForm(ms, 1)).toEqual(['W', 'W', 'L', 'L']));
  it('keeps only the last n results', () => expect(teamForm(ms, 1, 2)).toEqual(['L', 'L']));
  it('finds head to head and next match', () => {
    expect(headToHead(ms, 1, 2)).toHaveLength(2);
    expect(nextMatchOf(ms, 1)?.date).toBe('2026-12-10');
  });
  it('picks live and today matches', () => {
    expect(liveOrToday(ms, '2026-12-10')).toHaveLength(1);
    expect(liveOrToday([match(1, 2, null, null, '2026-12-11T10:00:00Z', { state: 'live' })], '2026-12-10')).toHaveLength(1);
  });
  it('groups by consecutive round', () => expect(groupByRound(ms).map((g) => g.round)).toEqual([1, 4, 9]));
  it('ranks leaders and skips low sample sizes', () => {
    const p = (id: number, pts: number, games: number) => ({ id, name: `P${id}`, averages: { games, points: pts } }) as unknown as RosterPlayer;
    const out = leaders([{ teamId: 1, players: [p(1, 20, 10), p(2, 30, 1), p(3, 25, 5)] }], 'points', 2);
    expect(out.map((l) => l.player.id)).toEqual([3, 1]);
  });
});

describe('feed', () => {
  const news = (id: number, category: NewsItem['category'], at: string, link = `l${id}`) => ({ id, category, published_at: at, link }) as NewsItem;
  const ev = (id: number, type: ApiEvent['type'], at: string, link?: string) => ({ id, type, created_at: at, data: { link } }) as ApiEvent;
  const events = [ev(1, 'injury', '2026-12-10T10:00:00Z', 'l1'), ev(2, 'match_end', '2026-12-10T09:00:00Z'), ev(3, 'trade', '2026-12-10T08:00:00Z', 'x')];
  const items = [news(1, 'injury', '2026-12-10T10:00:00Z'), news(2, 'general', '2026-12-10T11:00:00Z'), news(3, 'transfer', '2026-12-09T10:00:00Z')];
  it('drops events duplicated by a news item and sorts newest first', () => {
    const all = buildFeed(events, items, 'all');
    expect(all.map((i) => i.key)).toEqual(['n2', 'n1', 'e2', 'e3', 'n3']);
  });
  it('filters by bucket', () => {
    expect(buildFeed(events, items, 'match').map((i) => i.key)).toEqual(['e2']);
    expect(buildFeed(events, items, 'trade').map((i) => i.key)).toEqual(['e3', 'n3']);
    expect(buildFeed(events, items, 'injury').map((i) => i.key)).toEqual(['n1']);
  });
});

describe('court and stats', () => {
  it('classifies points like the backend', () => {
    expect(zoneAt(344, 393)).toBe('restricted_area');
    expect(zoneAt(3909, 6147)).toBe('wing_three_right');
    expect(zoneAt(1000, -7000)).toBe('corner_three_left');
    expect(zoneAt(7600, 100)).toBe('top_three');
    expect(zoneAt(2500, 1000)).toBe('paint');
    expect(zoneAt(5000, 0)).toBe('mid_range_center');
    expect(zoneAt(2500, -4500)).toBe('mid_range_left');
    expect(zoneAt(0, 99999)).toBeNull();
  });
  it('maps svg coordinates back and forth', () => {
    const p = toSvg(1234, -2345);
    const [x, y] = fromSvg(p.x, p.y);
    expect([Math.round(x), Math.round(y)]).toEqual([1234, -2345]);
  });
  it('computes FG% from 2 and 3 pointers', () => {
    expect(fgPct({ fg2_made: 30, fg2_attempted: 40, fg3_made: 9, fg3_attempted: 19 } as never)).toBe(66.1);
    expect(fgPct({ fg2_attempted: 0, fg3_attempted: 0 } as never)).toBeNull();
    expect(fgPct(null)).toBeNull();
  });
});

describe('config', () => {
  it('resolves the API base URL', () => {
    expect(resolveBaseUrl({ env: 'http://10.0.0.5:8000/', os: 'ios', hostUri: null, dev: true })).toBe('http://10.0.0.5:8000');
    expect(resolveBaseUrl({ env: '', os: 'web', hostUri: null, dev: true })).toBe('');
    expect(resolveBaseUrl({ env: undefined, os: 'web', hostUri: null, dev: true })).toBe('http://localhost:8000');
    expect(resolveBaseUrl({ env: undefined, os: 'android', hostUri: '192.168.1.7:8081', dev: true })).toBe('http://192.168.1.7:8000');
    expect(resolveBaseUrl({ env: undefined, os: 'android', hostUri: null, dev: true })).toBe('http://10.0.2.2:8000');
    expect(resolveBaseUrl({ env: undefined, os: 'web', hostUri: null, dev: false })).toBe('');
  });
  it('parses saved preferences defensively', () => {
    expect(parsePrefs(null)).toEqual(DEFAULT_PREFS);
    expect(parsePrefs('not json')).toEqual(DEFAULT_PREFS);
    const p = parsePrefs('{"language":"ca","theme":"dark","favoriteTeamId":4476,"notif":{"injury":false}}');
    expect([p.language, p.theme, p.favoriteTeamId, p.notif.injury, p.notif.trade]).toEqual(['ca', 'dark', 4476, false, true]);
    expect(parsePrefs('{"language":"xx","theme":"neon"}')).toEqual(DEFAULT_PREFS);
  });
});
