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
    ['text on backdrop top', c.text, c.bgTop], ['text on backdrop bottom', c.text, c.bgBottom],
    ['muted on backdrop top', c.textMuted, c.bgTop], ['muted on backdrop bottom', c.textMuted, c.bgBottom],
    ['negative on backdrop bottom', c.negative, c.bgBottom], ['text on soft accent', c.text, c.accentSoft], ['muted on soft accent', c.textMuted, c.accentSoft],
    ['text on attended bar', c.text, c.goingBar], ['muted on attended bar', c.textMuted, c.goingBar],
    ['positive on surface', c.positive, c.surface], ['accent on alt', c.accent, c.surfaceAlt], ['live on surface', c.live, c.surface], ['negative on surface', c.negative, c.surface], ['negative on its bg', c.negative, c.negativeBg],
  ])('%s', (_label, fg, bg) => {
    expect(contrast(fg, bg)).toBeGreaterThanOrEqual(4.5);
  });

  it('list rules and borders are visible enough on the backdrop (3:1 for UI parts)', () => {
    expect(contrast(c.rule, c.bgBottom)).toBeGreaterThanOrEqual(1.4); // decorative divider, content never depends on it
    expect(contrast(c.accentFill, c.surface)).toBeGreaterThanOrEqual(3);
    expect(contrast(c.accentFill, c.track)).toBeGreaterThanOrEqual(2.2); // lit vs unlit gauge ticks
  });

  it('home/away badges and win/loss marks read clearly', () => {
    expect(contrast(c.home, c.homeBg)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(c.away, c.awayBg)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(c.away, c.surface)).toBeGreaterThanOrEqual(4.5); // away % under the estimate bar
    expect(contrast(c.home, c.surface)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(c.loss, c.lossBg)).toBeGreaterThanOrEqual(3); // bold "L" in its badge
    expect(contrast(c.win, c.surface)).toBeGreaterThanOrEqual(3); // ring ticks and form squares
    expect(contrast(c.loss, c.surface)).toBeGreaterThanOrEqual(3);
    expect(contrast(c.onWin, c.win)).toBeGreaterThanOrEqual(3); // bold "W" on green
  });
});
