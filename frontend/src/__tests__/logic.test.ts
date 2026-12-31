import { QueryClient } from '@tanstack/react-query';

import { LEAGUE_RULES } from '@/config/leagueRules';
import { circleOf, teamCircles } from '@/lib/teamEmoji';
import { authUrl, base64Url, codeFromRedirect, DEFAULT_OPTIONS, emailFromIdToken, eventBody, eventId, parseOptions, redirectUri } from '@/lib/gcalCore';
import { applyLive, isLiveKey } from '@/api/hooks';
import { api, resolveBaseUrl } from '@/api/client';
import type { ApiEvent, CalendarEntry, Match, NewsItem, Standing, TeamBrief } from '@/api/types';
import { standingZones } from '@/lib/zones';
import { mix, plusMinusColor, readableOn, signed, volumeColor, zoneColor } from '@/lib/colors';
import { fromSvg, toSvg, zoneAt } from '@/lib/court';
import { buildFeed } from '@/lib/feed';
import { ageFromBirth, formatBirthDate, formatDate, formatDayMonth, formatNumber, madridToday, initialName, shortName, timeAgo } from '@/lib/format';
import { pickLanguage } from '@/lib/language';
import { counts } from '@/lib/open';
import { enabledTypes, notificationTarget, wantsPush } from '@/lib/push';
import { groupByRound, headToHead, liveEnded, liveOrToday, matchOfEntry, nextMatchOf, teamForm, withLive } from '@/lib/matches';
import { addDays, addMonths, defaultDay, matchDays, monthGrid, seasonProgress, tableStatus, weekOf } from '@/lib/insights';
import { fg2Pct, fgPct } from '@/lib/stats';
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
    expect(plusMinusColor(5, light)).toBe(light.win); // green
    expect(plusMinusColor(-1, dark)).toBe(dark.loss); // red
    expect(plusMinusColor(0, light)).toBe(light.textMuted);
    expect(plusMinusColor(null, light)).toBe(light.textMuted);
  });
  it('formats signed values', () => {
    expect(signed(12)).toBe('+12');
    expect(signed(-3)).toBe('-3');
    expect(signed(0)).toBe('0');
    expect(signed(12.5)).toBe('+12.5');
    expect(signed(undefined)).toBe('–');
    expect(signed(12.5, 'es')).toBe('+12,5');
  });
  it('zone color ramps from pale to deep and handles no data', () => {
    expect(zoneColor(10)).toBe('#fff1e6');
    expect(zoneColor(20)).toBe('#fff1e6');
    expect(zoneColor(70)).toBe('#6b2007');
    expect(zoneColor(95)).toBe('#6b2007');
    expect(zoneColor(null)).toBeNull();
    expect(zoneColor(45)).toBe('#ff8a3d');
    expect(zoneColor(20, true)).toBe('#3a2418'); // dark court: cold zones are dim, not pale
  });
  it('volume color needs attempts and grows with them', () => {
    expect(volumeColor(0, 10)).toBeNull();
    expect(volumeColor(10, 10)).toBe('#262321');
    expect(volumeColor(1, 10)).not.toBe(volumeColor(10, 10));
  });
  it('picks readable text and mixes colors', () => {
    expect(readableOn('#fff1e6')).toBe('#0A0A0A');
    expect(readableOn('#6b2007')).toBe('#FFFFFF');
    expect(mix('#000000', '#ffffff', 0.5)).toBe('#808080');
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
    expect(formatNumber(null, 'en')).toBe('–');
    expect(formatBirthDate('03-01-2001', 'en')).toContain('2001');
    expect(formatBirthDate('weird', 'en')).toBe('weird');
    expect(ageFromBirth('03-01-2001', Date.parse('2026-12-10T00:00:00Z'))).toBe(25);
    expect(ageFromBirth('15-12-2001', Date.parse('2026-12-10T00:00:00Z'))).toBe(24);
    expect(ageFromBirth('x')).toBeNull();
  });
  it('formats relative time', () => {
    const now = Date.parse('2026-12-10T12:00:00Z');
    expect(timeAgo('2026-12-10T11:00:00Z', 'en', now)).toBe('1 h ago');
    expect(timeAgo('2026-12-10T11:55:00Z', 'en', now)).toBe('5 min ago');
    expect(timeAgo('2026-12-10T09:00:00Z', 'es', now)).toBe('hace 3 h');
    expect(timeAgo('2026-12-08T12:00:00Z', 'ca', now)).toBe('fa 2 d');
    const intl = Intl as unknown as Record<string, unknown>; // the phone's engine (Hermes) has no RelativeTimeFormat
    const rtf = intl.RelativeTimeFormat;
    delete intl.RelativeTimeFormat;
    try { expect(timeAgo('2026-12-10T09:00:00Z', 'es', now)).toBe('hace 3 h'); } finally { intl.RelativeTimeFormat = rtf; }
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
    expect(buildFeed(events, items, 'general').map((i) => i.key)).toEqual(['n2', 'e2']);
    expect(buildFeed(events, items, 'transfer').map((i) => i.key)).toEqual(['e3', 'n3']);
    expect(buildFeed(events, items, 'injury').map((i) => i.key)).toEqual(['n1']);
  });
});

describe('league zones', () => {
  const row = (position: number, name: string, id = position) => ({ position, team: { ...team(id), name } }) as unknown as Standing;
  const table = Array.from({ length: 18 }, (_, i) => row(i + 1, i === 10 ? 'Host FC' : `Team ${i + 1}`));
  it('marks playoffs, relegation and Copa with the host always in', () => {
    const z = standingZones(table, { ...LEAGUE_RULES, copa: { ...LEAGUE_RULES.copa, hostName: 'host fc' } });
    const flags = (pos: number) => z.get(pos)!;
    expect(flags(1)).toEqual({ playoffs: true, relegation: false, copa: true });
    expect(flags(7).copa).toBe(true);
    expect(flags(8)).toMatchObject({ playoffs: true, copa: false }); // host takes the 8th seat, so 1-7 plus the host
    expect(flags(11).copa).toBe(true); // host outside the top 8
    expect(flags(9)).toEqual({ playoffs: false, relegation: false, copa: false });
    expect(flags(17).relegation && flags(18).relegation && !flags(16).relegation).toBe(true);
    expect([...z.values()].filter((v) => v.copa)).toHaveLength(8);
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
    expect(parsePrefs('{"attending":[105500,"x",null]}').attending).toEqual([105500]);
    expect(parsePrefs('{"attending":7}').attending).toEqual([]);
  });
});

describe('push', () => {
  it('sends only switched-on types and needs a favorite team only for team alerts', () => {
    const types = enabledTypes({ ...DEFAULT_PREFS.notif, quarter_end: false });
    expect(types).not.toContain('quarter_end');
    expect(types).not.toContain('injury_all'); // off by default: only the favorite team's injuries
    expect(types).toContain('round_done');
    expect(wantsPush(null, ['match_end', 'injury'])).toBe(false);
    expect(wantsPush(null, ['match_end', 'copa_set'])).toBe(true);
    expect(wantsPush(7, ['match_end'])).toBe(true);
    expect(wantsPush(7, [])).toBe(false);
  });
  it('opens the right screen for a tapped notification', () => {
    expect(notificationTarget({ type: 'new_leader', team_id: 3 })).toBe('/');
    expect(notificationTarget({ type: 'match_end', match_id: 9, team_id: null })).toBe('/match/9');
    expect(notificationTarget({ type: 'trade', team_id: 3, link: 'https://acb.com/es/liga/noticias/x-1' })).toBe('https://acb.com/es/liga/noticias/x-1');
    expect(notificationTarget({ type: 'team_news', team_id: 3, link: 'javascript:alert(1)' })).toBe('/team/3'); // only web links open
    expect(notificationTarget({ type: 'team_news', match_id: null, team_id: 3 })).toBe('/team/3');
    expect(notificationTarget(undefined)).toBeNull();
  });
});

describe('insights', () => {
  const row = (id: number, position: number, wins: number, losses: number): Standing => ({
    position, team: team(id), played: wins + losses, wins, losses, points_for: 0, points_against: 0, plus_minus: 0,
    home: { wins: 0, losses: 0 }, away: { wins: 0, losses: 0 }, streak: { type: null, count: null },
  });
  // 12 teams, wins 11..0 by position; rules: top 8 playoffs, bottom 2 relegated.
  const table = Array.from({ length: 12 }, (_, i) => row(i + 1, i + 1, 11 - i, i));
  const rules = { ...LEAGUE_RULES, copa: { ...LEAGUE_RULES.copa, hostName: 'none' } };

  it('counts rounds played and the current round', () => {
    const ms = [
      match(1, 2, 80, 70, '2026-10-01T18:00:00Z', { round: 1 }), match(3, 4, 70, 60, '2026-10-01T18:00:00Z', { round: 1 }),
      match(1, 3, 90, 85, '2026-10-08T18:00:00Z', { round: 2 }), match(2, 4, null, null, '2026-10-08T18:00:00Z', { round: 2 }),
      match(1, 4, null, null, '2026-10-15T18:00:00Z', { round: 3 }),
    ];
    expect(seasonProgress(ms)).toEqual({ total: 3, done: 1, current: 2 });
    expect(seasonProgress([])).toEqual({ total: 0, done: 0, current: null });
  });
  it('says how far a team is from the playoff and relegation lines', () => {
    const top = tableStatus(table, 1, rules)!;
    expect([top.zone, top.playoffGap, top.safetyGap]).toEqual(['playoffs', 8, 10]);
    const eighth = tableStatus(table, 8, rules)!;
    expect([eighth.zone, eighth.playoffGap]).toEqual(['playoffs', 1]);
    const ninth = tableStatus(table, 9, rules)!;
    expect([ninth.zone, ninth.playoffGap, ninth.safetyGap]).toEqual(['middle', -1, 2]);
    const last = tableStatus(table, 12, rules)!;
    expect([last.zone, last.safetyGap, last.winPct]).toEqual(['relegation', -2, 0]);
    expect(tableStatus(table, 99, rules)).toBeNull();
  });
  it('builds match days and weeks', () => {
    const ms = [
      match(1, 2, 80, 70, '2026-12-12T18:00:00Z'), match(3, 4, null, null, '2026-12-12T20:00:00Z'),
      match(5, 6, null, null, '2026-12-13T18:00:00Z', { state: 'live' }), match(7, 8, null, null, '2026-12-20T18:00:00Z', { state: 'unscheduled' }),
    ];
    const days = matchDays(ms);
    expect(days.get('2026-12-12')).toEqual({ total: 2, finished: 1, live: 0 });
    expect(days.get('2026-12-13')).toEqual({ total: 1, finished: 0, live: 1 });
    expect(days.has('2026-12-20')).toBe(false);
    expect(weekOf('2026-12-11')).toEqual(['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13']);
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    const dec = monthGrid('2026-12-19');
    expect(dec.length).toBe(5);
    expect(dec[0][0]).toBe('2026-11-30');
    expect(dec[4][6]).toBe('2027-01-03');
    expect(monthGrid('2027-02-10').flat()).toContain('2027-02-28');
    expect(addMonths('2026-12-19', 1)).toBe('2027-01-01');
    expect(addMonths('2027-01-31', -1)).toBe('2026-12-01');
    expect(defaultDay(days, '2026-12-12')).toBe('2026-12-12');
    expect(defaultDay(days, '2026-12-11')).toBe('2026-12-12');
    expect(defaultDay(days, '2027-01-05')).toBe('2026-12-13');
  });
});

describe('player charts', () => {
  const st = { games: 10, minutes: '25:00', points: 30, rebounds: 4, assists: 0, steals: null, blocks: 3, turnovers: 1, valuation: 10,
    fg2_made: 30, fg2_attempted: 60, fg3_made: 10, fg3_attempted: 40, fg3_pct: 25, ft_pct: 80, plus_minus: 2 };
  it('computes 2-point percentage', () => {
    expect(fg2Pct(st)).toBe(50);
    expect(fg2Pct({ ...st, fg2_attempted: 0 })).toBeNull();
  });
});

describe('initialName', () => {
  it('keeps the first initial and every other name', () => {
    expect(initialName('Joel Parra')).toBe('J. Parra');
    expect(initialName(' Alberto  Díaz Ortiz ')).toBe('A. Díaz Ortiz');
    expect(initialName('Neymar')).toBe('Neymar');
    expect(initialName('Juan Pablo Vaulet', 'Juan Pablo')).toBe('J. Vaulet');
    expect(initialName('Otis Livingston', 'Otis Antoine')).toBe('O. Livingston');
    expect(initialName('Jonathan Kasibabu', 'Jonathan Kasibabu')).toBe('J. Kasibabu'); // the surname is never dropped
  });
});

describe('shortName', () => {
  it('keeps name suffixes with the surname', () => {
    expect(shortName('Kendrick Perry Jr.')).toBe('Perry Jr.');
    expect(shortName('Ricky Rubio')).toBe('Rubio');
    expect(shortName('Tavares')).toBe('Tavares');
  });
});

describe('live scores', () => {
  const m = (id: number, state: string, home: number | null) =>
    ({ id, state, home: { team: null, score: home }, away: { team: null, score: 0 } }) as unknown as Match;
  it('replaces season games with their fresher live copy', () => {
    const merged = withLive([m(1, 'scheduled', null), m(2, 'finished', 80)], [m(1, 'live', 12)]);
    expect(merged.map((x) => [x.id, x.state, x.home.score])).toEqual([[1, 'live', 12], [2, 'finished', 80]]);
    expect(withLive([m(1, 'scheduled', null)], [])[0].state).toBe('scheduled');
  });
  it('notices a game leaving the live list', () => {
    expect(liveEnded([1, 2], [2])).toBe(true);
    expect(liveEnded([2], [2, 3])).toBe(false);
    expect(liveEnded([], [])).toBe(false);
  });
});

describe('live feed', () => {
  it('refreshes only the queries that show live data', () => {
    expect(isLiveKey(['match', 1, 'en'])).toBe(true);
    expect(isLiveKey(['matches', 'live', 'en'])).toBe(true);
    expect(isLiveKey(['team', 4, 'calendar', 'en'])).toBe(true);
    expect(isLiveKey(['events', 'en'])).toBe(true);
    expect(isLiveKey(['matches', 'all', 'en'])).toBe(false);
    expect(isLiveKey(['news', 'en'])).toBe(false);
    expect(isLiveKey(['team', 4, 'roster', 'en'])).toBe(false);
  });

  const game = (home: number) => ({ id: 1, state: 'live', home: { team: null, score: home }, away: { team: null, score: 0 } }) as unknown as Match;
  const stale = (qc: QueryClient, key: unknown[]) => qc.getQueryState(key)?.isInvalidated;
  it('shows the score that came with the change and refetches only the rest', async () => {
    const qc = new QueryClient();
    qc.setQueryData(['matches', 'live', 'en'], [game(10)]);
    qc.setQueryData(['match', 1, 'en'], { ...game(10), boxscore: 'kept' });
    await applyLive(qc, 'en', [game(12)]);
    expect(qc.getQueryData(['matches', 'live', 'en'])).toEqual([game(12)]);
    expect(qc.getQueryData(['match', 1, 'en'])).toEqual({ ...game(12), boxscore: 'kept' });
    expect(stale(qc, ['matches', 'live', 'en'])).toBe(false);
    expect(stale(qc, ['match', 1, 'en'])).toBe(true); // the box score still has to be asked for
    qc.clear();
  });
  it('never lets an older answer on its way put the previous score back', async () => {
    const qc = new QueryClient();
    qc.setQueryData(['match', 1, 'en'], game(10));
    let answer: (m: Match) => void = () => undefined;
    const slow = qc.fetchQuery({ queryKey: ['match', 1, 'en'], queryFn: () => new Promise<Match>((r) => { answer = r; }), staleTime: 0 }).catch(() => undefined);
    await applyLive(qc, 'en', [game(12)]);
    answer(game(10));
    await slow;
    expect((qc.getQueryData(['match', 1, 'en']) as Match).home.score).toBe(12);
    qc.clear();
  });
  it('refetches everything live when the backend sends no games', async () => {
    const qc = new QueryClient();
    qc.setQueryData(['matches', 'live', 'en'], [game(10)]);
    await applyLive(qc, 'en');
    expect(stale(qc, ['matches', 'live', 'en'])).toBe(true);
    qc.clear();
  });
});

describe('google calendar (on the phone)', () => {
  it('builds the sign-in address with PKCE and a redirect to the app itself', () => {
    const u = new URL(authUrl({ clientId: 'cid', redirect: redirectUri('com.acbbasketball.app'), challenge: 'ch', state: 'st' }));
    expect(u.searchParams.get('code_challenge_method')).toBe('S256');
    expect(u.searchParams.get('redirect_uri')).toBe('com.acbbasketball.app:/oauth2redirect');
    expect(u.searchParams.get('scope')).toContain('calendar.events');
    expect(u.searchParams.get('access_type')).toBe('offline');
  });
  it('takes the code only from our own sign-in', () => {
    expect(codeFromRedirect('com.acbbasketball.app:/oauth2redirect?state=st&code=abc', 'st')).toBe('abc');
    expect(codeFromRedirect('com.acbbasketball.app:/oauth2redirect?state=other&code=abc', 'st')).toBeNull();
    expect(codeFromRedirect('com.acbbasketball.app:/oauth2redirect?state=st&error=access_denied', 'st')).toBeNull();
  });
  it('turns base64 into the URL-safe form', () => expect(base64Url('a+b/c==')).toBe('a-b_c'));
  it('derives the PKCE challenge exactly as the standard says (RFC 7636 test vector)', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const digest = require('crypto').createHash('sha256').update('dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk').digest('base64');
    expect(base64Url(digest)).toBe('E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM');
  });
  it('reads the email from an ID token', () => {
    const payload = btoa(JSON.stringify({ email: 'fan@example.com' })).replace(/=+$/, '');
    expect(emailFromIdToken(`x.${payload}.y`)).toBe('fan@example.com');
    expect(emailFromIdToken(undefined)).toBeNull();
  });
  it('makes an orange 2 h 30 event with one 30-minute reminder and a stable id', () => {
    const id = eventId(105474);
    expect(id).toBe('acb105474');
    expect(/^[a-v0-9]{5,}$/.test(id)).toBe(true);
    const e = eventBody('Manresa', 'Valencia', '2026-12-13T17:00:00Z', id);
    expect(e.summary).toBe('Manresa vs Valencia');
    expect(e.start.dateTime).toBe('2026-12-13T17:00:00.000Z');
    expect(e.end.dateTime).toBe('2026-12-13T19:30:00.000Z');
    expect(e.colorId).toBe('6');
    expect(e.reminders.overrides).toEqual([{ method: 'popup', minutes: 30 }]);
  });
});

describe('team calendar entries as match cards', () => {
  const me = { id: 1, name: 'Mine' } as TeamBrief, them = { id: 2, name: 'Theirs' } as TeamBrief;
  const entry = (is_home: boolean, score: CalendarEntry['score']) => ({ match_id: 9, round: 3, date: '2026-12-01', time: '18:00', start_utc: null, is_home, opponent: them, score, state: 'finished', status_label: '', result: null }) as CalendarEntry;
  it('puts the home team first and the right score on each side', () => {
    const away = matchOfEntry(entry(false, { team: 80, opponent: 70 }), me);
    expect([away.home.team?.id, away.home.score, away.away.team?.id, away.away.score]).toEqual([2, 70, 1, 80]);
    const home = matchOfEntry(entry(true, { team: 60, opponent: 65 }), me);
    expect([home.home.team?.id, home.home.score, home.away.score]).toEqual([1, 60, 65]);
  });
});

describe('calendar event options', () => {
  it('uses the saved note, colour and reminder, or no reminder at all', () => {
    const o = { note: ' Bring the scarf ', colorId: '9', reminder: 60, circles: true };
    const e = eventBody('A', 'B', '2026-12-13T17:00:00Z', 'acb1', o);
    expect([e.colorId, (e as { description?: string }).description, e.reminders.overrides]).toEqual(['9', 'Bring the scarf', [{ method: 'popup', minutes: 60 }]]);
    expect(eventBody('A', 'B', '2026-12-13T17:00:00Z', 'acb1', { ...o, reminder: null }).reminders.overrides).toEqual([]);
    expect('description' in eventBody('A', 'B', '2026-12-13T17:00:00Z', 'acb1')).toBe(false); // no note, no description
  });
  it('falls back to the defaults for anything malformed', () => {
    expect(parseOptions('not json')).toEqual(DEFAULT_OPTIONS);
    expect(parseOptions(JSON.stringify({ colorId: 'zzz', reminder: 7, note: 5 }))).toEqual(DEFAULT_OPTIONS);
    expect(parseOptions(JSON.stringify({ colorId: '11', reminder: null, note: 'x' }))).toEqual({ note: 'x', colorId: '11', reminder: null, circles: true });
  });
});

describe('team colour circles', () => {
  it('names the circle nearest to a colour', () => {
    expect([circleOf('#c8102e'), circleOf('#fc6c0f'), circleOf('#e9cd5f'), circleOf('#2f8e62'), circleOf('#0165ba'), circleOf('#ab1254'), circleOf('#000000'), circleOf('#999999'), circleOf(null)])
      .toEqual(['🔴', '🟠', '🟡', '🟢', '🔵', '🟣', '⚫', '⚪', '⚪']);
  });
  it('gives two circles: the kit for known two-colour clubs, the same circle twice for the rest', () => {
    expect(teamCircles({ name: 'Barça', color: '#154284' })).toBe('🔵🔴');
    expect(teamCircles({ name: 'Real Madrid', color: '#999999' })).toBe('⚪⚪');
    expect(teamCircles({ name: 'Unicaja', color: '#3d9c35' })).toBe('🟢🟢');
    expect(teamCircles(null)).toBe('');
  });
  it('puts them before each name in the event title, unless switched off', () => {
    const tags: [string, string] = ['🔵🔴', '⚪⚪'];
    expect(eventBody('Barça', 'Real Madrid', '2026-12-13T17:00:00Z', 'x', DEFAULT_OPTIONS, ...tags).summary).toBe('🔵🔴 Barça vs ⚪⚪ Real Madrid');
    expect(eventBody('Barça', 'Real Madrid', '2026-12-13T17:00:00Z', 'x', { ...DEFAULT_OPTIONS, circles: false }, ...tags).summary).toBe('Barça vs Real Madrid');
  });
});

describe('api conditional requests', () => {
  it('sends the ETag it was given and reuses its copy when the answer is unchanged (304)', async () => {
    const sent: Record<string, string>[] = [];
    globalThis.fetch = jest.fn(async (_url: unknown, init?: { headers?: Record<string, string> }) => {
      sent.push(init?.headers ?? {});
      return sent.length === 1 ? new Response(JSON.stringify({ a: 1 }), { status: 200, headers: { ETag: '"t1"' } }) : new Response(null, { status: 304 });
    }) as unknown as typeof fetch;
    const first = await api<{ a: number }>('/etag-test');
    const again = await api<{ a: number }>('/etag-test');
    expect(first).toEqual({ a: 1 });
    expect(again).toBe(first); // the very same copy, nothing downloaded
    expect(sent[0]['If-None-Match']).toBeUndefined();
    expect(sent[1]['If-None-Match']).toBe('"t1"');
  });
});

describe('match dates', () => {
  it('shows DD/MM with two digits and no year, in every language', () => {
    expect(formatDayMonth('2026-12-19')).toBe('19/12');
    expect(formatDayMonth('2027-01-02')).toBe('02/01'); // next year's game: same style, no year
    expect(formatDayMonth('2027-06-05T18:00:00Z')).toBe('05/06');
    expect(formatDayMonth(null)).toBe('');
  });
});

describe('a page opens once however fast it is tapped', () => {
  it('ignores the second tap of a double tap, and one that arrives late on a slow phone', () => {
    expect(counts('/team/1', '/today', 5000)).toBe(true);
    expect(counts('/team/1', '/today', 120)).toBe(false); // the same double tap
    expect(counts('/team/1', '/team/1', 2000)).toBe(false); // the page is already on screen
  });
});
