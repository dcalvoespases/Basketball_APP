import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import * as WebBrowser from 'expo-web-browser';
import Constants from 'expo-constants';
import { useCallback, useEffect, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Platform } from 'react-native';

import type { Match } from '@/api/types';

import {
  authUrl, base64Url, codeFromRedirect, emailFromIdToken, eventBody, eventId, EVENTS_URL, redirectUri, REVOKE_URL, TOKEN_URL,
} from './gcalCore';

/** Google Calendar lives on the phone: the user signs in to Google from the app (PKCE, no client secret), the
 * refresh token stays in the phone's secure storage, and games go straight from the app to Google Calendar.
 * The OAuth client id is public by design; it is set at build time (EXPO_PUBLIC_GOOGLE_CLIENT_ID). */
const CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID ?? ''; // read literally so Expo can inline it
const PACKAGE = Constants.expoConfig?.android?.package ?? 'com.acbbasketball.app';
const KEY = 'gcal.account.v1', ADDED = 'gcal.added.v1';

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

async function addGame(m: Match): Promise<void> {
  if (!m.start_utc || !m.home.team || !m.away.team) throw new Error('no_time');
  const id = eventId(m.id);
  const body = eventBody(m.home.team.name, m.away.team.name, m.start_utc, id);
  const call = async (method: string, url: string) => {
    const send = async () => fetch(url, { method, headers: { Authorization: `Bearer ${await accessToken()}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const r = await send();
    if (r.status !== 401) return r;
    access = null; // the token expired on the way: get a fresh one and try once more
    return send();
  };
  let r = await call('POST', EVENTS_URL);
  if (r.status === 409) r = await call('PATCH', `${EVENTS_URL}/${id}`); // already there (or deleted there): update, which also restores it
  if (!r.ok) throw new Error(`calendar_${r.status}`);
  const added = { ...state.added, [m.id]: id };
  set({ added });
  await AsyncStorage.setItem(ADDED, JSON.stringify(added));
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
  const add = useCallback(async (m: Match) => {
    busy(m.id, true);
    try { await addGame(m); }
    catch (e) { notify(t(e instanceof Error && e.message === 'not_connected' ? 'gcal.connectError' : 'gcal.addError')); }
    finally { busy(m.id, false); }
  }, [t]);
  const disconnect = useCallback(async () => {
    if (refreshToken) await form(REVOKE_URL, { token: refreshToken }).catch(() => undefined); // best effort
    await forget();
  }, []);
  return {
    available: gcalAvailable, connected: s.email !== null, email: s.email, isBusy: (id: Busy) => s.busy.includes(id),
    added: (id: number) => id in s.added, add, connect, disconnect,
  };
}
