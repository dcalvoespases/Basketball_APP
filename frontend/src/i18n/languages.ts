// Adding a language = drop a JSON file in src/locales and add one line here.
import ca from '@/locales/ca.json';
import en from '@/locales/en.json';
import es from '@/locales/es.json';

export const resources = { ca, en, es } as const;
export type LangCode = keyof typeof resources;
export const LANG_CODES = Object.keys(resources) as LangCode[];
export const DEFAULT_LANG: LangCode = 'en';
