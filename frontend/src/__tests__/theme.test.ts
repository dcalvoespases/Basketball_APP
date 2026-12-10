import { dark, light, type ThemeColors } from '@/theme/tokens';

const lum = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

describe.each([['light', light], ['dark', dark]] as [string, ThemeColors][])('%s theme meets WCAG AA for text', (_name, c) => {
  it.each([
    ['text on bg', c.text, c.bg], ['text on surface', c.text, c.surface],
    ['muted on bg', c.textMuted, c.bg], ['muted on surface', c.textMuted, c.surface], ['muted on alt', c.textMuted, c.surfaceAlt],
    ['accent on surface', c.accent, c.surface], ['accent on soft', c.accent, c.accentSoft], ['accent on segment', c.accent, c.segmentActive],
    ['onAccent on fill', c.onAccent, c.accentFill],
    ['positive on surface', c.positive, c.surface], ['negative on surface', c.negative, c.surface], ['negative on its bg', c.negative, c.negativeBg],
  ])('%s', (_label, fg, bg) => {
    expect(contrast(fg, bg)).toBeGreaterThanOrEqual(4.5);
  });
});
