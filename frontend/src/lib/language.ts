/** First device language we support (device list is ordered by preference), else the fallback. */
export function pickLanguage(deviceCodes: (string | null | undefined)[], supported: readonly string[], fallback: string): string {
  for (const raw of deviceCodes) {
    const base = raw?.toLowerCase().split(/[-_]/)[0];
    if (base && supported.includes(base)) return base;
  }
  return fallback;
}
