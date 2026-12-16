// Google Calendar, pure parts: no native modules, so they run in tests.

export const AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
export const TOKEN_URL = 'https://oauth2.googleapis.com/token';
export const REVOKE_URL = 'https://oauth2.googleapis.com/revoke';
export const EVENTS_URL = 'https://www.googleapis.com/calendar/v3/calendars/primary/events';
export const SCOPES = 'openid email https://www.googleapis.com/auth/calendar.events';

const MATCH_MS = 2.5 * 3_600_000;

/** What the user can change about the events the app creates. */
export type EventOptions = { note: string; colorId: string; reminder: number | null; circles: boolean }; // reminder: minutes before, null = none
export const DEFAULT_OPTIONS: EventOptions = { note: '', colorId: '6', reminder: 30, circles: true }; // Tangerine, the orange one; team circles in the title

/** Google Calendar's eleven event colours (a fixed palette: events cannot take any other colour). */
export const EVENT_COLORS: { id: string; hex: string }[] = [
  { id: '6', hex: '#ffb878' }, { id: '11', hex: '#dc2127' }, { id: '4', hex: '#ff887c' }, { id: '5', hex: '#fbd75b' },
  { id: '10', hex: '#51b749' }, { id: '2', hex: '#7ae7bf' }, { id: '7', hex: '#46d6db' }, { id: '9', hex: '#5484ed' },
  { id: '1', hex: '#a4bdfc' }, { id: '3', hex: '#dbadff' }, { id: '8', hex: '#e1e1e1' },
];
export const REMINDER_CHOICES: (number | null)[] = [null, 0, 10, 30, 60, 120, 1440];

/** Saved options as stored (anything malformed falls back to the defaults). */
export function parseOptions(raw: string | null): EventOptions {
  try {
    const o = JSON.parse(raw ?? '{}') as Partial<EventOptions>;
    return {
      note: typeof o.note === 'string' ? o.note.slice(0, 500) : DEFAULT_OPTIONS.note,
      colorId: EVENT_COLORS.some((c) => c.id === o.colorId) ? o.colorId! : DEFAULT_OPTIONS.colorId,
      reminder: o.reminder === null || (typeof o.reminder === 'number' && REMINDER_CHOICES.includes(o.reminder)) ? o.reminder! : DEFAULT_OPTIONS.reminder,
      circles: typeof o.circles === 'boolean' ? o.circles : DEFAULT_OPTIONS.circles,
    };
  } catch { return DEFAULT_OPTIONS; }
}

/** Standard base64 -> the URL-safe form PKCE needs. */
export const base64Url = (b64: string) => b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

/** Where Google sends the browser back: the app's own package name as the scheme (what an Android client allows). */
export const redirectUri = (pkg: string) => `${pkg}:/oauth2redirect`;

export function authUrl(p: { clientId: string; redirect: string; challenge: string; state: string }): string {
  const q = new URLSearchParams({
    client_id: p.clientId, redirect_uri: p.redirect, response_type: 'code', scope: SCOPES,
    code_challenge: p.challenge, code_challenge_method: 'S256', state: p.state,
    access_type: 'offline', prompt: 'consent select_account',
  });
  return `${AUTH_URL}?${q}`;
}

/** The code from Google's redirect, only if it carries the state we sent (anything else is not our sign-in). */
export function codeFromRedirect(url: string, state: string): string | null {
  const q = new URLSearchParams(url.split('?')[1]?.split('#')[0] ?? '');
  return q.get('state') === state && !q.get('error') ? q.get('code') : null;
}

/** The account's email from the ID token Google just returned over TLS (no signature check needed). */
export function emailFromIdToken(idToken: string | undefined): string | null {
  try {
    const part = idToken!.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const json = atob(part + '='.repeat((4 - (part.length % 4)) % 4));
    return (JSON.parse(json) as { email?: string }).email ?? null;
  } catch { return null; }
}

/** One stable id per game, so adding it again updates the same event. Google ids: a-v and 0-9 only. */
export const eventId = (matchId: number) => `acb${matchId}`;

/** `homeTag`/`awayTag`: each team's two colour circles, put before its name when the option is on. */
export function eventBody(home: string, away: string, startUtc: string, id: string, o: EventOptions = DEFAULT_OPTIONS, homeTag = '', awayTag = '') {
  const start = new Date(startUtc);
  const name = (tag: string, n: string) => (o.circles && tag ? `${tag} ${n}` : n);
  return {
    id, summary: `${name(homeTag, home)} vs ${name(awayTag, away)}`, status: 'confirmed', colorId: o.colorId,
    ...(o.note.trim() ? { description: o.note.trim() } : {}),
    start: { dateTime: start.toISOString() }, end: { dateTime: new Date(start.getTime() + MATCH_MS).toISOString() },
    reminders: { useDefault: false, overrides: o.reminder == null ? [] : [{ method: 'popup', minutes: o.reminder }] },
  };
}
