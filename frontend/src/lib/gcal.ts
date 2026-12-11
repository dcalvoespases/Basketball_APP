import AsyncStorage from '@react-native-async-storage/async-storage';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import * as Crypto from 'expo-crypto';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Platform } from 'react-native';

import { API_BASE_URL, ApiError, keyHeader } from '@/api/client';
import type { GoogleStatus } from '@/api/types';
import { useLang } from '@/state/prefs';

const KEY = 'device-id.v1';
let device: Promise<string> | null = null;

/** A random id for this install: the server keeps this phone's Google connection under it. */
export function deviceId(): Promise<string> {
  device ??= AsyncStorage.getItem(KEY).then(async (v) => {
    if (v) return v;
    const id = Crypto.randomUUID().replace(/-/g, '');
    await AsyncStorage.setItem(KEY, id);
    return id;
  });
  return device;
}

async function google<T>(path: string, body?: unknown): Promise<T> {
  const res = await fetch(`${API_BASE_URL}/api/v1/google${path}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'X-Device-Id': await deviceId(), ...keyHeader },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!res.ok) throw new ApiError(res.status, `${res.status} ${res.statusText}`);
  return (await res.json()) as T;
}

export function notify(message: string) {
  if (Platform.OS === 'web') window.alert(message); // Alert does nothing on web
  else Alert.alert(message);
}

/** Google Calendar for this phone: whether it is connected, which games are in it, connect and add. */
export function useGoogleCalendar() {
  const qc = useQueryClient();
  const { t } = useTranslation();
  const lang = useLang();
  const status = useQuery({
    queryKey: ['google', 'status'], queryFn: () => google<GoogleStatus>('/status'),
    staleTime: 60_000, refetchOnWindowFocus: true, // on web, coming back from the sign-in tab
  });
  const [busy, setBusy] = useState<number | 'connect' | null>(null);
  const pending = useRef<number | null>(null); // the game tapped before connecting: added once connected

  const connect = useCallback(async () => {
    setBusy('connect');
    try {
      const back = Platform.OS === 'web' ? undefined : Linking.createURL('google');
      const { url } = await google<{ url: string }>('/connect', { return_url: back, lang });
      if (Platform.OS === 'web') window.open(url, '_blank');
      else await WebBrowser.openAuthSessionAsync(url, back);
      await qc.invalidateQueries({ queryKey: ['google', 'status'] });
    } catch {
      notify(t('gcal.connectError'));
    } finally {
      setBusy(null);
    }
  }, [lang, qc, t]);

  const add = useCallback(async (matchId: number) => {
    if (!status.data?.connected) {
      pending.current = matchId;
      return connect();
    }
    setBusy(matchId);
    try {
      await google('/events', { match_id: matchId });
      await qc.invalidateQueries({ queryKey: ['google', 'status'] });
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) { // access removed in the Google account: sign in again
        pending.current = matchId;
        await qc.invalidateQueries({ queryKey: ['google', 'status'] });
        return connect();
      }
      notify(t('gcal.addError'));
    } finally {
      setBusy(null);
    }
  }, [connect, qc, status.data?.connected, t]);

  useEffect(() => {
    if (status.data?.connected && pending.current != null) {
      const id = pending.current;
      pending.current = null;
      add(id);
    }
  }, [status.data?.connected, add]);

  const disconnect = useCallback(async () => {
    await google('/disconnect', {}).catch(() => undefined);
    await qc.invalidateQueries({ queryKey: ['google', 'status'] });
  }, [qc]);

  const s = status.data;
  return {
    available: !!s?.available, connected: !!s?.connected, email: s?.email ?? null, busy,
    added: (id: number) => !!s?.match_ids.includes(id), add, connect, disconnect,
  };
}
