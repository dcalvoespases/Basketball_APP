import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import * as WebBrowser from 'expo-web-browser';
import Constants from 'expo-constants';
import { useCallback, useEffect, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Platform } from 'react-native';

import type { Match, MatchState } from '@/api/types';
import { teamCircles } from './teamEmoji';

import {
  authUrl, base64Url, codeFromRedirect, emailFromIdToken, eventBody, eventId, EVENTS_URL, parseOptions, redirectUri, REVOKE_URL, TOKEN_URL,
  type EventOptions,
} from './gcalCore';

/** Google Calendar lives on the phone: the user signs in to Google from the app (PKCE, no client secret), the
 * refresh token stays in the phone's secure storage, and games go straight from the app to Google Calendar.
 * The OAuth client id is public by design; it is set at build time (EXPO_PUBLIC_GOOGLE_CLIENT_ID). */
const CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID ?? ''; // read literally so Expo can inline it
const PACKAGE = Constants.expoConfig?.android?.package ?? 'com.acbbasketball.app';
const KEY = 'gcal.account.v1', ADDED = 'gcal.added.v1', OPTIONS = 'gcal.options.v1';

/** What the user chose for the events (colour, extra information, reminder), saved on this phone. */
export const loadEventOptions = async (): Promise<EventOptions> => parseOptions(await AsyncStorage.getItem(OPTIONS));
export const saveEventOptions = (o: EventOptions) => AsyncStorage.setItem(OPTIONS, JSON.stringify(o));

/** Needs a phone build: the web build cannot keep a secret-free Google sign-in. */
export const gcalAvailable = Platform.OS !== 'web' && !!CLIENT_ID;

type Busy = number | 'connect';
type State = { loaded: boolean; email: string | null; added: Record<number, string>; busy: Busy[] };
let state: State = { loaded: false, email: null, added: {}, busy: [] };
let refreshToken: string | null = null;
let access: { token: string; until: number } | null = null;
const listeners = new Set<() => void>();
const set = (patch: Partial<State>) => { state = { ...state, ...patch }; listeners.forEach((l) => l()); };
const busy = (id: Busy, on: boolean) => set({ busy: on ? [...state.busy, id] : state.busy.filter((b) => b !== id) });
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

async function load() {
  if (state.loaded || !gcalAvailable) return;
  state = { ...state, loaded: true };
  try {
    const raw = await SecureStore.getItemAsync(KEY);
    if (raw) { const a = JSON.parse(raw) as { refresh: string; email: string | null }; refreshToken = a.refresh; set({ email: a.email ?? '' }); }
    set({ added: JSON.parse((await AsyncStorage.getItem(ADDED)) ?? '{}') as Record<number, string> });
  } catch { /* nothing saved yet */ }
}

async function form(url: string, body: Record<string, string>) {
  const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(body).toString() });
  return { ok: r.ok, status: r.status, json: (await r.json().catch(() => ({}))) as Record<string, string> };
}

async function accessToken(): Promise<string> {
  if (access && access.until > Date.now() + 30_000) return access.token;
  if (!refreshToken) throw new Error('not_connected');
  const r = await form(TOKEN_URL, { client_id: CLIENT_ID, refresh_token: refreshToken, grant_type: 'refresh_token' });
  if (!r.ok) {
    if (r.json.error === 'invalid_grant') await forget(); // access removed in the Google account (not a misconfigured client or a bad network)
    throw new Error(r.json.error === 'invalid_grant' ? 'not_connected' : `token_${r.status}`);
  }
  access = { token: r.json.access_token, until: Date.now() + Number(r.json.expires_in ?? 3000) * 1000 };
  return access.token;
}

async function forget() {
  refreshToken = null; access = null;
  await SecureStore.deleteItemAsync(KEY).catch(() => undefined);
  await AsyncStorage.removeItem(ADDED).catch(() => undefined);
  set({ email: null, added: {} });
}

async function signIn(): Promise<boolean> {
  const random = (n: number) => base64Url(btoa(String.fromCharCode(...Crypto.getRandomBytes(n))));
  const verifier = random(32);
  const challenge = base64Url(await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, verifier, { encoding: Crypto.CryptoEncoding.BASE64 }));
  const state_ = random(16);
  const redirect = redirectUri(PACKAGE);
  const res = await WebBrowser.openAuthSessionAsync(authUrl({ clientId: CLIENT_ID, redirect, challenge, state: state_ }), redirect);
  if (res.type !== 'success') return false; // the user closed the sign-in
  const code = codeFromRedirect(res.url, state_);
  if (!code) throw new Error('bad_redirect');
  const t = await form(TOKEN_URL, { client_id: CLIENT_ID, code, code_verifier: verifier, redirect_uri: redirect, grant_type: 'authorization_code' });
  if (!t.ok || !t.json.refresh_token) throw new Error('no_token');
  const email = emailFromIdToken(t.json.id_token);
  refreshToken = t.json.refresh_token;
  access = { token: t.json.access_token, until: Date.now() + Number(t.json.expires_in ?? 3000) * 1000 };
  await SecureStore.setItemAsync(KEY, JSON.stringify({ refresh: refreshToken, email }));
  set({ email: email ?? '' });
  return true;
}

/** What the calendar button needs to know about a game: both the match lists and a team's own calendar give it. */
export type CalendarGame = { id: number; state: MatchState; start_utc: string | null; time: string | null; home: string | null; away: string | null; homeTag?: string; awayTag?: string };
export const gameOf = (m: Match): CalendarGame => ({ id: m.id, state: m.state, start_utc: m.start_utc, time: m.time, home: m.home.team?.name ?? null, away: m.away.team?.name ?? null, homeTag: teamCircles(m.home.team), awayTag: teamCircles(m.away.team) });

/** One Google Calendar request with the saved sign-in; a token that expired on the way is renewed once. */
async function calendarCall(method: string, url: string, body?: unknown) {
  const send = async () => fetch(url, { method, headers: { Authorization: `Bearer ${await accessToken()}`, 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
  const r = await send();
  if (r.status !== 401) return r;
  access = null;
  return send();
}

async function remember(added: Record<number, string>) {
  set({ added });
  await AsyncStorage.setItem(ADDED, JSON.stringify(added));
}

async function addGame(g: CalendarGame): Promise<void> {
  if (!g.start_utc || !g.home || !g.away) throw new Error('no_time');
  const id = eventId(g.id);
  const body = eventBody(g.home, g.away, g.start_utc, id, await loadEventOptions(), g.homeTag, g.awayTag);
  let r = await calendarCall('POST', EVENTS_URL, body);
  if (r.status === 409) r = await calendarCall('PATCH', `${EVENTS_URL}/${id}`, body); // already there (or deleted there): update, which also restores it
  if (!r.ok) throw new Error(`calendar_${r.status}`);
  await remember({ ...state.added, [g.id]: id });
}

/** Takes the game out of the calendar again (a tap by mistake). Already gone in Google counts as done. */
async function removeGame(gameId: number): Promise<void> {
  const r = await calendarCall('DELETE', `${EVENTS_URL}/${eventId(gameId)}`);
  if (!r.ok && r.status !== 404 && r.status !== 410) throw new Error(`calendar_${r.status}`);
  const { [gameId]: _gone, ...rest } = state.added;
  await remember(rest);
}

function notify(message: string) { Alert.alert(message); }

/** Google Calendar for this phone: connect and disconnect from Settings, add games from the game cards. */
export function useGoogleCalendar() {
  const { t } = useTranslation();
  const s = useSyncExternalStore(subscribe, () => state);
  useEffect(() => { void load(); }, []);
  const connect = useCallback(async () => {
    busy('connect', true);
    try { await signIn(); } catch { notify(t('gcal.connectError')); } finally { busy('connect', false); }
  }, [t]);
  const add = useCallback(async (g: CalendarGame) => {
    busy(g.id, true);
    try { await addGame(g); }
    catch (e) { notify(t(e instanceof Error && e.message === 'not_connected' ? 'gcal.connectError' : 'gcal.addError')); }
    finally { busy(g.id, false); }
  }, [t]);
  const remove = useCallback(async (id: number) => {
    busy(id, true);
    try { await removeGame(id); }
    catch (e) { notify(t(e instanceof Error && e.message === 'not_connected' ? 'gcal.connectError' : 'gcal.removeError')); }
    finally { busy(id, false); }
  }, [t]);
  const disconnect = useCallback(async () => {
    if (refreshToken) await form(REVOKE_URL, { token: refreshToken }).catch(() => undefined); // best effort
    await forget();
  }, []);
  return {
    available: gcalAvailable, connected: s.email !== null, email: s.email, isBusy: (id: Busy) => s.busy.includes(id),
    added: (id: number) => id in s.added, add, remove, connect, disconnect,
  };
}
