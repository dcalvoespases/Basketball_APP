// All user-facing dates and numbers go through Intl with the active language.

const ymd = (iso: string) => new Date(`${iso.slice(0, 10)}T12:00:00Z`);

/** "Sun, 27 Sep" from a backend "YYYY-MM-DD" (calendar date, no timezone shifts). */
export function formatDate(date: string | null | undefined, locale: string, opts?: Intl.DateTimeFormatOptions): string {
  if (!date) return '';
  return new Intl.DateTimeFormat(locale, { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC', ...opts }).format(ymd(date));
}

export function formatDay(date: string, locale: string): string {
  return formatDate(date, locale, { weekday: undefined, day: 'numeric', month: 'short' });
}

export function formatNumber(n: number | null | undefined, locale: string, digits = 0): string {
  if (n == null || Number.isNaN(n)) return '—';
  return new Intl.NumberFormat(locale, { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(n);
}

export function formatPct(n: number | null | undefined, locale: string): string {
  return n == null ? '—' : `${formatNumber(n, locale, 0)}%`;
}

/** "5 minutes ago" / "hace 5 minutos" / "fa 5 minuts". Falls back to an absolute date past a week. */
export function timeAgo(iso: string | null | undefined, locale: string, now: number = Date.now()): string {
  if (!iso) return '';
  const diffSec = Math.round((new Date(iso).getTime() - now) / 1000);
  const abs = Math.abs(diffSec);
  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: 'auto', style: 'short' });
  if (abs < 60) return rtf.format(0, 'second');
  if (abs < 3600) return rtf.format(Math.round(diffSec / 60), 'minute');
  if (abs < 86400) return rtf.format(Math.round(diffSec / 3600), 'hour');
  if (abs < 7 * 86400) return rtf.format(Math.round(diffSec / 86400), 'day');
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

/** Surname for a tight row, keeping suffixes with it: "Kendrick Perry Jr." -> "Perry Jr.". */
export function shortName(name: string): string {
  const w = name.trim().split(/\s+/);
  return /^(jr\.?|sr\.?|ii|iii|iv)$/i.test(w[w.length - 1] ?? '') && w.length > 2 ? w.slice(-2).join(' ') : w[w.length - 1] ?? name;
}
