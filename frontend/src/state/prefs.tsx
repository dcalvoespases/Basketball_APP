import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import type { EventType } from '@/api/types';
import i18n, { deviceLanguage } from '@/i18n';
import { registerForPush, setPushPrefs, unregisterPush, type PushResult } from '@/lib/push';
import { LANG_CODES, type LangCode } from '@/i18n/languages';

export type ThemeMode = 'system' | 'light' | 'dark';
export type Prefs = {
  language: 'auto' | LangCode;
  theme: ThemeMode;
  favoriteTeamId: number | null;
  notif: Record<EventType, boolean>;
};

export const DEFAULT_PREFS: Prefs = {
  language: 'auto', theme: 'system', favoriteTeamId: null,
  notif: { match_start: true, quarter_end: true, match_end: true, top_player: true, trade: true, injury: true },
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
  const [pushState, setPushState] = useState<{ fav: number; result: PushResult } | null>(null);

  useEffect(() => {
    AsyncStorage.getItem(KEY).then((raw) => setPrefs(parsePrefs(raw))).finally(() => setReady(true));
  }, []);

  useEffect(() => setPushPrefs(prefs), [prefs]);

  const lang = prefs.language === 'auto' ? deviceLanguage() : prefs.language;
  useEffect(() => { if (i18n.language !== lang) i18n.changeLanguage(lang); }, [lang]);

  // Register the Expo push token whenever the favorite team (or language, used for the texts) changes.
  const fav = prefs.favoriteTeamId;
  useEffect(() => {
    if (!ready) return;
    if (fav == null) { unregisterPush(); return; }
    registerForPush(fav, lang).then((result) => setPushState({ fav, result }));
  }, [ready, fav, lang]);

  const push = pushState && pushState.fav === fav ? pushState.result : null;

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
