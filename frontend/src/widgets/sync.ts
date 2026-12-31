import AsyncStorage from '@react-native-async-storage/async-storage';
import * as BackgroundTask from 'expo-background-task';
import * as TaskManager from 'expo-task-manager';
import { useEffect } from 'react';
import { Platform } from 'react-native';

import { api } from '@/api/client';
import { useAllMatches } from '@/api/hooks';
import type { Match } from '@/api/types';
import i18n, { deviceLanguage } from '@/i18n';
import { LANG_CODES, type LangCode } from '@/i18n/languages';
import { parsePrefs, usePrefs, type ThemeMode } from '@/state/prefs';
import { useTheme } from '@/theme';

import { nextMatches, type NextMatchProps } from './data';
import { crestFile } from './images';
import { DIGIT_HEIGHT, digitsOf } from './ink';

const TASK = 'widgets-refresh';
const native = Platform.OS === 'ios' || Platform.OS === 'android';

// Loading the widget registers it with the phone. It is an extra: if the phone refuses it, the app opens without it.
let NextMatch: typeof import('./NextMatch').default | null = null;
try {
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- an import cannot be caught
  NextMatch = (require('./NextMatch') as typeof import('./NextMatch')).default;
} catch (e) {
  console.warn('widget not available', e);
}

async function withImages(p: NextMatchProps): Promise<NextMatchProps> {
  const [home, away] = await Promise.all([crestFile(p.home.logo), crestFile(p.away.logo)]);
  const ink = Platform.OS === 'android' ? { digits: digitsOf(p.time), digitHeight: DIGIT_HEIGHT } : {};
  return { ...p, ...ink, home: { ...p.home, logo: home }, away: { ...p.away, logo: away } };
}

let latest = 0;
/** Hands the widget what it shows. iOS also gets the next few games so it moves on to the following one at each tip-off by itself. */
export async function pushToWidget(matches: Match[], favoriteId: number | null, lang: LangCode, theme: ThemeMode) {
  if (!native || !NextMatch) return;
  const mine = ++latest;
  const t = i18n.getFixedT(lang) as (key: string) => string;
  const games = nextMatches(matches, favoriteId, t, theme, new Date(), Platform.OS === 'ios' ? 3 : 1);
  const entries = await Promise.all(games.map(async (g) => ({ ...g, props: await withImages(g.props) })));
  if (mine !== latest) return; // a newer change (another favorite team, say) overtook this one while the crests downloaded
  if (Platform.OS === 'ios') NextMatch.updateTimeline(entries);
  else NextMatch.updateSnapshot(entries[0].props);
}

/** While the app is open: refresh the widget whenever the games, the favorite team, the language or the theme change. */
export function useWidgetSync() {
  const { data } = useAllMatches();
  const { prefs, lang } = usePrefs();
  const { scheme } = useTheme(); // also re-draws it when the phone itself goes dark or light
  useEffect(() => {
    if (data) pushToWidget(data, prefs.favoriteTeamId, lang, prefs.theme).catch(() => undefined);
  }, [data, prefs.favoriteTeamId, lang, prefs.theme, scheme]);
}

// With the app closed, the system wakes this task now and then (every 15 minutes at best, when it decides to) so the widget
// does not wait for the next time the app is opened. It has to be defined when the app's code loads, not inside a component.
if (native) {
  TaskManager.defineTask(TASK, async () => {
    try {
      const prefs = parsePrefs(await AsyncStorage.getItem('prefs.v1'));
      const lang: LangCode = prefs.language === 'auto' || !LANG_CODES.includes(prefs.language) ? deviceLanguage() : prefs.language;
      await pushToWidget(await api<Match[]>('/matches', { limit: 400, lang }), prefs.favoriteTeamId, lang, prefs.theme);
      return BackgroundTask.BackgroundTaskResult.Success;
    } catch {
      return BackgroundTask.BackgroundTaskResult.Failed;
    }
  });
}

export async function registerWidgetRefresh() {
  if (!native || (await TaskManager.isTaskRegisteredAsync(TASK))) return;
  await BackgroundTask.registerTaskAsync(TASK, { minimumInterval: 15 });
}
