// All user-facing dates and numbers go through Intl with the active language.
import i18n from '@/i18n';

const ymd = (iso: string) => new Date(`${iso.slice(0, 10)}T12:00:00Z`);

/** The day of a match as DD/MM, in every language. No year: a game in January is understood to be next year's. */
export function formatDayMonth(date: string | null | undefined): string {
  if (!date) return '';
  const d = ymd(date);
  return `${String(d.getUTCDate()).padStart(2, '0')}/${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

/** "Sun, 27 Sep" from a backend "YYYY-MM-DD" (calendar date, no timezone shifts). */
export function formatDate(date: string | null | undefined, locale: string, opts?: Intl.DateTimeFormatOptions): string {
  if (!date) return '';
  return new Intl.DateTimeFormat(locale, { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC', ...opts }).format(ymd(date));
}

/** A date used as a title or a heading starts with a capital in every language (Catalan and Spanish write them in lower case). */
export function formatTitle(date: string | null | undefined, locale: string, opts?: Intl.DateTimeFormatOptions): string {
  const s = formatDate(date, locale, opts);
  return s.charAt(0).toLocaleUpperCase(locale) + s.slice(1);
}

export function formatNumber(n: number | null | undefined, locale: string, digits = 0): string {
  if (n == null || Number.isNaN(n)) return '–';
  return new Intl.NumberFormat(locale, { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(n);
}

/** "5 min ago" / "hace 5 min" / "fa 5 min", from the language files: Hermes (the phone's JS engine) has no
 * Intl.RelativeTimeFormat, so it is not used. Falls back to an absolute date past a week. */
export function timeAgo(iso: string | null | undefined, locale: string, now: number = Date.now()): string {
  if (!iso) return '';
  const sec = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000)); // a future time counts as "now"
  const t = (key: string, n?: number) => i18n.t(`time.${key}`, { lng: locale, n });
  if (sec < 60) return t('now');
  if (sec < 3600) return t('minutes', Math.round(sec / 60));
  if (sec < 86400) return t('hours', Math.round(sec / 3600));
  if (sec < 7 * 86400) return t('days', Math.round(sec / 86400));
  return new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short' }).format(new Date(iso));
}

/** Madrid calendar date "YYYY-MM-DD" for "today" comparisons (the backend dates are Madrid time). */
export function madridToday(now: number = Date.now()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}

/** Backend birth dates look like "03-01-2001" (dd-mm-yyyy); anything else is returned as is. */
export function formatBirthDate(raw: string | null | undefined, locale: string): string {
  const m = raw?.match(/^(\d{2})-(\d{2})-(\d{4})$/);
  if (!m) return raw ?? '';
  return formatDate(`${m[3]}-${m[2]}-${m[1]}`, locale, { weekday: undefined, year: 'numeric', day: 'numeric', month: 'short' });
}

/** Whole years between a backend birth date ("dd-mm-yyyy") and now; null when the date is not in that format. */
export function ageFromBirth(raw: string | null | undefined, now: number = Date.now()): number | null {
  const m = raw?.match(/^(\d{2})-(\d{2})-(\d{4})$/);
  if (!m) return null;
  const today = new Date(now);
  let age = today.getUTCFullYear() - Number(m[3]);
  if (today.getUTCMonth() + 1 < Number(m[2]) || (today.getUTCMonth() + 1 === Number(m[2]) && today.getUTCDate() < Number(m[1]))) age -= 1;
  return age;
}

/** Holds a score on one line: 88-70 with a hyphen that never breaks (the app's text font has it). */
export const keepScores = (s: string) => s.replace(/(\d)-(?=\d)/g, '$1\u2011');

const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

/** First initial and the surname: "Joel Parra" -> "J. Parra", "Alberto Díaz Ortiz" -> "A. Díaz Ortiz". With the
 * first name(s) known, every one of them goes: "Juan Pablo Vaulet" (first name "Juan Pablo") -> "J. Vaulet". */
export function initialName(name: string, firstName?: string | null): string {
  const w = name.trim().split(/\s+/);
  const given = new Set(norm(firstName ?? '').split(' ').filter(Boolean));
  let k = 1;
  while (k < w.length - 1 && given.has(norm(w[k]))) k++; // keep at least one word as the surname
  return w.length > 1 ? `${w[0][0]}. ${w.slice(k).join(' ')}` : w[0];
}

/** The name a fan says out loud, for rows where room is tight: the city or the club without its sponsor. Unknown names stay as they are. */
const USUAL: Record<string, string> = {
  'Asisa Joventut': 'Joventut', 'Casademont Zgz': 'Zaragoza', 'FIATC Girona': 'Girona', 'Kids&Us Manresa': 'Manresa', 'Kosner Baskonia': 'Baskonia',
  'La Laguna TFE': 'La Laguna', 'Leyma Coruña': 'Coruña', 'Monbus Obra': 'Obradoiro', 'MoraBanc And': 'Andorra', 'Recoletas Salud': 'Burgos',
  'Surne Bilbao': 'Bilbao', 'UCAM Murcia': 'Murcia', 'Valencia Basket': 'Valencia', 'iLERNA Lleida': 'Lleida', 'Río Breogán': 'Breogán',
};
export function usualName(shortName: string | null | undefined): string {
  return shortName ? USUAL[shortName] ?? shortName : '–';
}

/** Surname for a tight row, keeping suffixes with it: "Kendrick Perry Jr." -> "Perry Jr.". */
export function shortName(name: string): string {
  const w = name.trim().split(/\s+/);
  return /^(jr\.?|sr\.?|ii|iii|iv)$/i.test(w[w.length - 1] ?? '') && w.length > 2 ? w.slice(-2).join(' ') : w[w.length - 1] ?? name;
}

/** A position as the language says it: 2nd, 2º, 2n. The words are in the language files; beyond the table it is just the number. */
export function ordinal(n: number, locale: string): string {
  return i18n.t(`ord.${n}`, { lng: locale, defaultValue: String(n) });
}
