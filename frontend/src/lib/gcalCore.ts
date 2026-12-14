// Google Calendar, pure parts: no native modules, so they run in tests.

export const AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
export const TOKEN_URL = 'https://oauth2.googleapis.com/token';
export const REVOKE_URL = 'https://oauth2.googleapis.com/revoke';
export const EVENTS_URL = 'https://www.googleapis.com/calendar/v3/calendars/primary/events';
export const SCOPES = 'openid email https://www.googleapis.com/auth/calendar.events';

const TANGERINE = '6'; // Google's event colours have no pale orange; Tangerine is the orange one
const MATCH_MS = 2.5 * 3_600_000;
const REMINDER_MINUTES = 30;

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

export function eventBody(home: string, away: string, startUtc: string, id: string) {
  const start = new Date(startUtc);
  return {
    id, summary: `${home} vs ${away}`, status: 'confirmed', colorId: TANGERINE,
    start: { dateTime: start.toISOString() }, end: { dateTime: new Date(start.getTime() + MATCH_MS).toISOString() },
    reminders: { useDefault: false, overrides: [{ method: 'popup', minutes: REMINDER_MINUTES }] },
  };
}
