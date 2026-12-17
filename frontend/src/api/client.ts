import Constants from 'expo-constants';
import { Platform } from 'react-native';

const API_PORT = 8000;

type Env = { env: string | undefined; os: string; hostUri: string | null | undefined; dev: boolean };

/** Base URL without the /api suffix. An empty string means "same origin" (exported web build served by the backend). */
export function resolveBaseUrl({ env, os, hostUri, dev }: Env): string {
  if (env !== undefined) return env.replace(/\/+$/, '');
  if (os === 'web') return dev ? `http://localhost:${API_PORT}` : ''; // exported web build is served by the backend itself
  const host = hostUri?.split(':')[0]; // Expo dev server host = the PC on the LAN
  if (host) return `http://${host}:${API_PORT}`;
  return os === 'android' ? `http://10.0.2.2:${API_PORT}` : `http://localhost:${API_PORT}`;
}

export const API_BASE_URL = resolveBaseUrl({
  env: process.env.EXPO_PUBLIC_API_URL, // must be read literally so Expo can inline it
  os: Platform.OS,
  hostUri: Constants.expoConfig?.hostUri,
  dev: __DEV__,
});

/** Sent as X-App-Key when the backend is on the internet (APP_KEY there); empty for a local backend. */
const APP_KEY = process.env.EXPO_PUBLIC_APP_KEY ?? ''; // read literally so Expo can inline it
export const keyHeader: Record<string, string> = APP_KEY ? { 'X-App-Key': APP_KEY } : {};

export class ApiError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

/** The last answer per address with its ETag: asking again sends the tag, and an unchanged answer (304) costs no body. */
const copies = new Map<string, { tag: string; data: unknown }>();

export async function api<T>(path: string, params: Record<string, string | number | undefined> = {}, timeoutMs = 20000): Promise<T> {
  const qs = Object.entries(params).filter(([, v]) => v !== undefined && v !== '')
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`).join('&');
  const url = `${API_BASE_URL}/api${path}${qs ? `?${qs}` : ''}`;
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const known = copies.get(url);
    const res = await fetch(url, { signal: ctl.signal, headers: { Accept: 'application/json', ...keyHeader, ...(known ? { 'If-None-Match': known.tag } : {}) } });
    if (res.status === 304 && known) return known.data as T;
    if (!res.ok) throw new ApiError(res.status, `${res.status} ${res.statusText}`);
    const data = (await res.json()) as T;
    const tag = res.headers.get('ETag');
    if (tag) {
      copies.delete(url);
      copies.set(url, { tag, data });
      if (copies.size > 80) copies.delete(copies.keys().next().value as string); // oldest first
    }
    return data;
  } finally {
    clearTimeout(timer);
  }
}

export function post(path: string, body: unknown): Promise<Response> {
  return fetch(`${API_BASE_URL}/api${path}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', ...keyHeader }, body: JSON.stringify(body),
  });
}
