import * as Localization from 'expo-localization';
import { createInstance } from 'i18next';
import { initReactI18next } from 'react-i18next';

import { pickLanguage } from '@/lib/language';

import { DEFAULT_LANG, LANG_CODES, resources, type LangCode } from './languages';

export function deviceLanguage(): LangCode {
  const codes = Localization.getLocales().map((l) => l.languageCode);
  return pickLanguage(codes, LANG_CODES, DEFAULT_LANG) as LangCode;
}

const i18n = createInstance();
i18n.use(initReactI18next).init({
  resources: Object.fromEntries(LANG_CODES.map((c) => [c, { translation: resources[c] }])),
  lng: deviceLanguage(),
  fallbackLng: DEFAULT_LANG,
  interpolation: { escapeValue: false },
  returnNull: false,
});

export default i18n;
