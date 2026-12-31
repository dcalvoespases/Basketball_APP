/// <reference types="node" />
import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';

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
  it('every key written in the code exists (names ending in .v1 are storage keys)', () => {
    const src = join(__dirname, '..');
    const code = (readdirSync(src, { recursive: true }) as string[]).filter((f) => /\.tsx?$/.test(f) && !f.includes('__tests__')).map((f) => readFileSync(join(src, f), 'utf8')).join('\n');
    const groups = Object.keys(en).filter((k) => typeof (en as Tree)[k] === 'object').join('|');
    const used = new Set([...code.matchAll(new RegExp(`'((?:${groups})\\.[A-Za-z0-9_.]+)'`, 'g'))].map((m) => m[1]));
    expect(used.size).toBeGreaterThan(100);
    expect([...used].filter((k) => !k.endsWith('.v1') && !(k in base) && !(`${k}_other` in base))).toEqual([]);
  });
});
