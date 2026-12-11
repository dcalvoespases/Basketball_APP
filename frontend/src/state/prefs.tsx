import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import type { NotifType } from '@/api/types';
import i18n, { deviceLanguage } from '@/i18n';
import { enabledTypes, registerForPush, unregisterPush, wantsPush, type PushResult } from '@/lib/push';
import { LANG_CODES, type LangCode } from '@/i18n/languages';

export type ThemeMode = 'system' | 'light' | 'dark';
export type Prefs = {
  language: 'auto' | LangCode;
  theme: ThemeMode;
  favoriteTeamId: number | null;
  notif: Record<NotifType, boolean>;
};

export const DEFAULT_PREFS: Prefs = {
  language: 'auto', theme: 'system', favoriteTeamId: null,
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
      notif: { ...DEFAULT_PREFS.notif, ...(p.notif && typeof p.notif === 'object' ? p.notif : {}) },
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

type Ctx = { prefs: Prefs; update: (patch: Partial<Prefs>) => void; lang: LangCode; push: PushResult | null };
const PrefsContext = createContext<Ctx | null>(null);

export function PrefsProvider({ children }: { children: ReactNode }) {
  const [prefs, setPrefs] = useState<Prefs>(DEFAULT_PREFS);
  const [ready, setReady] = useState(false);
  const [pushState, setPushState] = useState<{ key: string; result: PushResult } | null>(null);

  useEffect(() => {
    AsyncStorage.getItem(KEY).then((raw) => setPrefs(parsePrefs(raw))).finally(() => setReady(true));
  }, []);

  const lang = prefs.language === 'auto' ? deviceLanguage() : prefs.language;
  useEffect(() => { if (i18n.language !== lang) i18n.changeLanguage(lang); }, [lang]);

  // Register the Expo push token with the switched-on types whenever they, the favorite team or the language
  // (used for the texts) change. Nothing left to receive -> unregister.
  const fav = prefs.favoriteTeamId;
  const types = enabledTypes(prefs.notif).join(',');
  const pushKey = `${fav}|${types}|${lang}`;
  useEffect(() => {
    if (!ready) return;
    const list = types ? types.split(',') as NotifType[] : [];
    if (!wantsPush(fav, list)) { unregisterPush(); return; }
    registerForPush(fav, lang, list).then((result) => setPushState({ key: `${fav}|${types}|${lang}`, result }));
  }, [ready, fav, types, lang]);

  const push = pushState && pushState.key === pushKey ? pushState.result : null;

  const update = useCallback((patch: Partial<Prefs>) => {
    setPrefs((cur) => {
      const next = { ...cur, ...patch };
      AsyncStorage.setItem(KEY, JSON.stringify(next));
      return next;
    });
  }, []);

  const value = useMemo(() => ({ prefs, update, lang, push }), [prefs, update, lang, push]);
  if (!ready) return null; // the splash screen stays up until the saved choices are loaded
  return <PrefsContext.Provider value={value}>{children}</PrefsContext.Provider>;
}

export function usePrefs(): Ctx {
  const c = useContext(PrefsContext);
  if (!c) throw new Error('usePrefs outside PrefsProvider');
  return c;
}

export const useLang = () => usePrefs().lang;
