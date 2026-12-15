import Constants from 'expo-constants';
import * as Device from 'expo-device';
import { Linking, Platform } from 'react-native';

import { post } from '@/api/client';
import { router } from 'expo-router';

import type { NotifType } from '@/api/types';

export type PushResult = 'registered' | 'unavailable' | 'denied' | 'error';
/** The system's notification permission for this app; 'unsupported' on the web, simulators and Expo Go. */
export type Permission = 'granted' | 'denied' | 'undetermined' | 'unsupported';

// Expo Go on Android (SDK 53+) and the web have no remote push; real devices need a development build.
const supported = () => Platform.OS !== 'web' && Device.isDevice && !(Platform.OS === 'android' && Constants.appOwnership === 'expo');

/** Loaded lazily: importing expo-notifications on web or Expo Go logs warnings. */
const notifications = () => import('expo-notifications');

const TEAM_TYPES: NotifType[] = ['match_start', 'quarter_end', 'match_end', 'top_player', 'trade', 'team_news', 'injury'];

export const enabledTypes = (notif: Record<NotifType, boolean>): NotifType[] =>
  (Object.keys(notif) as NotifType[]).filter((k) => notif[k]).sort();

/** Something to receive: a team alert with a favorite team, or any league-wide alert. */
export const wantsPush = (fav: number | null, types: NotifType[]): boolean =>
  types.some((t) => !TEAM_TYPES.includes(t) || fav != null);

/** Where a tapped notification leads: a news alert to its article (a web address), a game alert to that game,
 *  league news to the table, anything else about a team to the team. */
export function notificationTarget(data: Record<string, unknown> | undefined): string | null {
  const type = data?.type, team = data?.team_id, match = data?.match_id, link = data?.link;
  if (typeof link === 'string' && /^https?:\/\//.test(link)) return link;
  if (type === 'round_done' || type === 'new_leader' || type === 'copa_set') return '/';
  if (typeof match === 'number') return `/match/${match}`;
  if (typeof team === 'number') return `/team/${team}`;
  return null;
}

/** Show pushes while the app is open (the server already filtered them) and open the right screen on tap. */
export function installNotificationHandler() {
  if (!supported()) return;
  notifications().then((N) => {
    N.setNotificationHandler({
      handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
    });
    N.addNotificationResponseReceivedListener((r) => {
      const to = notificationTarget(r.notification.request.content.data as Record<string, unknown>);
      if (to?.startsWith('http')) Linking.openURL(to).catch(() => undefined);
      else if (to) router.push(to as never);
    });
  }).catch(() => undefined);
}

async function pushToken(N: typeof import('expo-notifications')): Promise<string> {
  const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
  return (await N.getExpoPushTokenAsync(projectId ? { projectId } : undefined)).data;
}

/** Stop notifications for this device (nothing left switched on). Best effort. */
export async function unregisterPush(): Promise<void> {
  if (!supported()) return;
  try {
    const N = await notifications();
    if ((await N.getPermissionsAsync()).status !== 'granted') return;
    await post('/push/unregister', { expo_push_token: await pushToken(N) });
  } catch { /* nothing to undo */ }
}

/** A switch shows on only when the system lets the app send notifications. */
export const effectiveNotif = (on: boolean, permission: Permission): boolean => (permission === 'unsupported' ? on : on && permission === 'granted');

export async function pushPermission(): Promise<Permission> {
  if (!supported()) return 'unsupported';
  try {
    const { status } = await (await notifications()).getPermissionsAsync();
    return status === 'granted' ? 'granted' : status === 'denied' ? 'denied' : 'undetermined';
  } catch { return 'unsupported'; }
}

/** Shows the system's "allow notifications" pop-up (once the system lets it) and returns the answer. */
export async function askPushPermission(): Promise<Permission> {
  if (!supported()) return 'unsupported';
  try {
    const { status } = await (await notifications()).requestPermissionsAsync();
    return status === 'granted' ? 'granted' : 'denied';
  } catch { return 'denied'; }
}

export const openSystemSettings = () => Linking.openSettings().catch(() => undefined);

export async function registerForPush(teamId: number | null, lang: string, types: NotifType[]): Promise<PushResult> {
  if (!supported()) return 'unavailable';
  try {
    const N = await notifications();
    const { status } = await N.getPermissionsAsync(); // asking is the Settings switches' job, never a surprise pop-up
    if (status !== 'granted') return 'denied';
    if (Platform.OS === 'android') {
      await N.setNotificationChannelAsync('default', { name: 'default', importance: N.AndroidImportance.DEFAULT });
    }
    const token = await pushToken(N);
    const res = await post('/push/register', { expo_push_token: token, favorite_team_id: teamId, lang, types });
    return res.ok ? 'registered' : 'error';
  } catch {
    return 'error';
  }
}
