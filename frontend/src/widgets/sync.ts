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
import { parsePrefs, usePrefs } from '@/state/prefs';

import NextMatch from './NextMatch';
import { nextMatchProps, nextMatchTimeline } from './data';

const TASK = 'widgets-refresh';
const native = Platform.OS === 'ios' || Platform.OS === 'android';

/** Hands the widget what it shows. iOS also gets the next few games so it moves on to the following one at each tip-off by itself. */
export function pushToWidget(matches: Match[], favoriteId: number | null, lang: LangCode) {
  if (!native) return;
  const t = i18n.getFixedT(lang) as (key: string) => string;
  if (Platform.OS === 'ios') NextMatch.updateTimeline(nextMatchTimeline(matches, favoriteId, t, new Date()));
  else NextMatch.updateSnapshot(nextMatchProps(matches, favoriteId, t));
}

/** While the app is open: refresh the widget whenever the games, the favorite team or the language change. */
export function useWidgetSync() {
  const { data } = useAllMatches();
  const { prefs, lang } = usePrefs();
  useEffect(() => { if (data) pushToWidget(data, prefs.favoriteTeamId, lang); }, [data, prefs.favoriteTeamId, lang]);
}

// With the app closed, the system wakes this task now and then (every 15 minutes at best, when it decides to) so the widget
// does not wait for the next time the app is opened. It has to be defined when the app's code loads, not inside a component.
if (native) {
  TaskManager.defineTask(TASK, async () => {
    try {
      const prefs = parsePrefs(await AsyncStorage.getItem('prefs.v1'));
      const lang: LangCode = prefs.language === 'auto' || !LANG_CODES.includes(prefs.language) ? deviceLanguage() : prefs.language;
      pushToWidget(await api<Match[]>('/matches', { limit: 400, lang }), prefs.favoriteTeamId, lang);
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
