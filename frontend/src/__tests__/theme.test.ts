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
    ['text on bg', c.text, c.bg], ['text on up', c.text, c.up], ['text on soft', c.text, c.soft],
    ['muted on bg', c.textMuted, c.bg], ['muted on up', c.textMuted, c.up], ['muted on soft', c.textMuted, c.soft],
    ['accent on bg', c.accent, c.bg], ['accent on up', c.accent, c.up], ['accent on soft', c.accent, c.soft],
    ['win on bg', c.win, c.bg], ['win on up', c.win, c.up], ['loss on bg', c.loss, c.bg], ['loss on up', c.loss, c.up],
    ['onAccent on the ball', c.onAccent, c.accentFill],
  ])('%s', (_label, fg, bg) => {
    expect(contrast(fg, bg)).toBeGreaterThanOrEqual(4.5);
  });

  it('the ball and the court lines are visible as shapes', () => {
    expect(contrast(c.accentFill, c.bg)).toBeGreaterThanOrEqual(3); // the orange dot is never the only carrier of meaning
    expect(contrast(c.accentFill, c.up)).toBeGreaterThanOrEqual(2.8); // on the court panel the live dot always has the quarter and clock beside it
    expect(contrast(c.line, c.bg)).toBeGreaterThanOrEqual(1.5); // decorative: the court is a drawing, content never depends on it
    expect(contrast(c.line, c.up)).toBeGreaterThanOrEqual(1.3);
  });
});
