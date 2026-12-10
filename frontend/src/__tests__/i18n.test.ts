import ca from '@/locales/ca.json';
import en from '@/locales/en.json';
import es from '@/locales/es.json';
import { resources } from '@/i18n/languages';

type Tree = { [k: string]: string | Tree };
const flatten = (o: Tree, prefix = ''): Record<string, string> =>
  Object.entries(o).reduce((acc, [k, v]) => (typeof v === 'string' ? { ...acc, [prefix + k]: v } : { ...acc, ...flatten(v, `${prefix}${k}.`) }), {});

const base = flatten(en as Tree);
const placeholders = (s: string) => (s.match(/{{\w+}}/g) ?? []).sort().join();

describe('translations', () => {
  for (const [name, lang] of [['ca', ca], ['es', es]] as const) {
    const flat = flatten(lang as Tree);
    it(`${name} has exactly the keys of en`, () => {
      expect(Object.keys(flat).sort()).toEqual(Object.keys(base).sort());
    });
    it(`${name} keeps the same {{placeholders}} as en`, () => {
      for (const k of Object.keys(base)) expect(`${k}: ${placeholders(flat[k])}`).toBe(`${k}: ${placeholders(base[k])}`);
    });
    it(`${name} has no empty text`, () => {
      for (const v of Object.values(flat)) expect(v.trim()).not.toBe('');
    });
  }
  it('every registered language is in the parity test', () => {
    expect(Object.keys(resources).sort()).toEqual(['ca', 'en', 'es']);
  });
});
