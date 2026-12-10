import Constants from 'expo-constants';
import * as Device from 'expo-device';
import { Platform } from 'react-native';

import { post } from '@/api/client';
import type { EventType } from '@/api/types';
import type { Prefs } from '@/state/prefs';

export type PushResult = 'registered' | 'unavailable' | 'denied' | 'error';

// Expo Go on Android (SDK 53+) and the web have no remote push; real devices need a development build.
const supported = () => Platform.OS !== 'web' && Device.isDevice && !(Platform.OS === 'android' && Constants.appOwnership === 'expo');

/** Loaded lazily: importing expo-notifications on web or Expo Go logs warnings. */
const notifications = () => import('expo-notifications');

let currentPrefs: Pick<Prefs, 'notif'> | null = null;
export const setPushPrefs = (p: Pick<Prefs, 'notif'>) => { currentPrefs = p; };

/** Hide foreground notifications of a type the user switched off (the server cannot filter by type yet). */
export function installNotificationHandler() {
  if (!supported()) return;
  notifications().then((N) => N.setNotificationHandler({
    handleNotification: async (n) => {
      const type = n.request.content.data?.type as EventType | undefined;
      const show = !type || currentPrefs?.notif[type] !== false;
      return { shouldShowBanner: show, shouldShowList: show, shouldPlaySound: show, shouldSetBadge: false };
    },
  })).catch(() => undefined);
}

async function pushToken(N: typeof import('expo-notifications')): Promise<string> {
  const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
  return (await N.getExpoPushTokenAsync(projectId ? { projectId } : undefined)).data;
}

/** Stop notifications for this device (favorite team cleared). Best effort. */
export async function unregisterPush(): Promise<void> {
  if (!supported()) return;
  try {
    const N = await notifications();
    if ((await N.getPermissionsAsync()).status !== 'granted') return;
    await post('/push/unregister', { expo_push_token: await pushToken(N) });
  } catch { /* nothing to undo */ }
}

export async function registerForPush(teamId: number, lang: string): Promise<PushResult> {
  if (!supported()) return 'unavailable';
  try {
    const N = await notifications();
    let { status } = await N.getPermissionsAsync();
    if (status !== 'granted') status = (await N.requestPermissionsAsync()).status;
    if (status !== 'granted') return 'denied';
    if (Platform.OS === 'android') {
      await N.setNotificationChannelAsync('default', { name: 'default', importance: N.AndroidImportance.DEFAULT });
    }
    const token = await pushToken(N);
    const res = await post('/push/register', { expo_push_token: token, favorite_team_id: teamId, lang });
    return res.ok ? 'registered' : 'error';
  } catch {
    return 'error';
  }
}
