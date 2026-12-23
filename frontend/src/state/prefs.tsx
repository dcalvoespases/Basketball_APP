import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';

import type { NotifType } from '@/api/types';
import i18n, { deviceLanguage } from '@/i18n';
import { askPushPermission, effectiveNotif, enabledTypes, pushPermission, registerForPush, unregisterPush, wantsPush, type Permission, type PushResult } from '@/lib/push';
import { LANG_CODES, type LangCode } from '@/i18n/languages';

export type ThemeMode = 'system' | 'light' | 'dark';
export type Prefs = {
  language: 'auto' | LangCode;
  theme: ThemeMode;
  favoriteTeamId: number | null;
  attending: number[]; // games you said you are going to
  notif: Record<NotifType, boolean>;
};

export const DEFAULT_PREFS: Prefs = {
  language: 'auto', theme: 'system', favoriteTeamId: null, attending: [],
  notif: {
    match_start: true, quarter_end: true, match_end: true, top_player: true, trade: true, team_news: true,
    injury: true, injury_all: false, round_done: true, copa_set: true, coach: true,
  },
};

const KEY = 'prefs.v1';

/** Merge stored JSON over the defaults, ignoring anything malformed. */
export function parsePrefs(raw: string | null): Prefs {
  try {
    const p = JSON.parse(raw ?? '{}');
    return {
      language: p.language === 'auto' || LANG_CODES.includes(p.language) ? p.language : DEFAULT_PREFS.language,
      theme: ['system', 'light', 'dark'].includes(p.theme) ? p.theme : DEFAULT_PREFS.theme,
      favoriteTeamId: typeof p.favoriteTeamId === 'number' ? p.favoriteTeamId : null,
      attending: Array.isArray(p.attending) ? p.attending.filter((id: unknown) => typeof id === 'number') : [],
      notif: { ...DEFAULT_PREFS.notif, ...(p.notif && typeof p.notif === 'object' ? p.notif : {}) },
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

type Ctx = {
  prefs: Prefs; update: (patch: Partial<Prefs>) => void; lang: LangCode; push: PushResult | null;
  permission: Permission; setNotif: (k: NotifType, on: boolean) => Promise<void>;
};
const PrefsContext = createContext<Ctx | null>(null);

export function PrefsProvider({ children }: { children: ReactNode }) {
  const [prefs, setPrefs] = useState<Prefs>(DEFAULT_PREFS);
  const [ready, setReady] = useState(false);
  const [push, setPush] = useState<PushResult | null>(null);
  const [permission, setPermission] = useState<Permission>('undetermined');

  // The system permission can change outside the app (system settings): look again whenever the app comes forward.
  useEffect(() => {
    const look = () => pushPermission().then(setPermission);
    look();
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') look(); });
    return () => sub.remove();
  }, []);

  useEffect(() => {
    AsyncStorage.getItem(KEY).then((raw) => setPrefs(parsePrefs(raw))).finally(() => setReady(true));
  }, []);

  const lang = prefs.language === 'auto' ? deviceLanguage() : prefs.language;
  useEffect(() => { if (i18n.language !== lang) i18n.changeLanguage(lang); }, [lang]);

  // Register the Expo push token with the switched-on types whenever they, the favorite team or the language
  // (used for the texts) change. Nothing left to receive -> unregister.
  const fav = prefs.favoriteTeamId;
  const types = enabledTypes(Object.fromEntries(Object.entries(prefs.notif).map(([k, v]) => [k, effectiveNotif(v, permission)])) as Prefs['notif']).join(',');
  useEffect(() => {
    if (!ready) return;
    const list = types ? types.split(',') as NotifType[] : [];
    if (!wantsPush(fav, list)) { unregisterPush(); return; }
    // the last result stays on screen while the next registration runs: the message must not blink at every switch
    registerForPush(fav, lang, list).then(setPush);
  }, [ready, fav, types, lang]);

  const update = useCallback((patch: Partial<Prefs>) => {
    setPrefs((cur) => {
      const next = { ...cur, ...patch };
      AsyncStorage.setItem(KEY, JSON.stringify(next));
      return next;
    });
  }, []);

  /** A switch turns on only once the system has said yes: without permission the pop-up comes first. */
  const setNotif = useCallback(async (k: NotifType, on: boolean) => {
    if (on && permission !== 'granted' && permission !== 'unsupported') {
      const answer = await askPushPermission();
      setPermission(answer);
      if (answer !== 'granted') return; // refused (or the system will not ask again): the switch stays off
      // the first yes: only the switch tapped is on, the others (on by default) stay off until chosen
      update({ notif: { ...Object.fromEntries(Object.keys(prefs.notif).map((n) => [n, false])), [k]: true } as Prefs['notif'] });
      return;
    }
    update({ notif: { ...prefs.notif, [k]: on } });
  }, [permission, prefs.notif, update]);

  const wanted = wantsPush(fav, types ? types.split(',') as NotifType[] : []); // nothing switched on: no status to show
  const shown = wanted ? push : null;
  const value = useMemo(() => ({ prefs, update, lang, push: shown, permission, setNotif }), [prefs, update, lang, shown, permission, setNotif]);
  if (!ready) return null; // the splash screen stays up until the saved choices are loaded
  return <PrefsContext.Provider value={value}>{children}</PrefsContext.Provider>;
}

export function usePrefs(): Ctx {
  const c = useContext(PrefsContext);
  if (!c) throw new Error('usePrefs outside PrefsProvider');
  return c;
}

export const useLang = () => usePrefs().lang;
