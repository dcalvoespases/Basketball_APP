import Constants from 'expo-constants';
import { Platform } from 'react-native';

const API_PORT = 8000;

type Env = { env: string | undefined; os: string; hostUri: string | null | undefined };

/** Base URL without the /api/v1 suffix. An empty string means "same origin" (web build served by the backend). */
export function resolveBaseUrl({ env, os, hostUri }: Env): string {
  if (env !== undefined) return env.replace(/\/+$/, '');
  if (os === 'web') return `http://localhost:${API_PORT}`;
  const host = hostUri?.split(':')[0]; // Expo dev server host = the PC on the LAN
  if (host) return `http://${host}:${API_PORT}`;
  return os === 'android' ? `http://10.0.2.2:${API_PORT}` : `http://localhost:${API_PORT}`;
}

export const API_BASE_URL = resolveBaseUrl({
  env: process.env.EXPO_PUBLIC_API_URL, // must be read literally so Expo can inline it
  os: Platform.OS,
  hostUri: Constants.expoConfig?.hostUri,
});

export class ApiError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

export async function api<T>(path: string, params: Record<string, string | number | undefined> = {}): Promise<T> {
  const qs = Object.entries(params).filter(([, v]) => v !== undefined && v !== '')
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`).join('&');
  const url = `${API_BASE_URL}/api/v1${path}${qs ? `?${qs}` : ''}`;
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 20000);
  try {
    const res = await fetch(url, { signal: ctl.signal, headers: { Accept: 'application/json' } });
    if (!res.ok) throw new ApiError(res.status, `${res.status} ${res.statusText}`);
    return (await res.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

export function post(path: string, body: unknown): Promise<Response> {
  return fetch(`${API_BASE_URL}/api/v1${path}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
}
