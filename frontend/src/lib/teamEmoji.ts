// Two coloured circles for a team, used in the title of its calendar events: "🔵🔴 Barça vs ⚪⚪ Real Madrid".

/** The circle emoji nearest to a colour: white for pale or grey, black for very dark, otherwise by hue. */
export function circleOf(hex: string | null | undefined): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex ?? '');
  if (!m) return '⚪';
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, d = max - min;
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  if (l < 0.17) return '⚫';
  if (l > 0.88 || s < 0.14) return l < 0.3 ? '⚫' : '⚪';
  let h = d === 0 ? 0 : max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h = (h * 60 + 360) % 360;
  if ((h < 20 || h >= 345) && l < 0.36 && s < 0.7) return '🟤';
  if (h >= 345 || h < 15) return '🔴';
  if (h < 40) return l < 0.3 ? '🟤' : '🟠';
  if (h < 70) return '🟡';
  if (h < 170) return '🟢';
  if (h < 255) return '🔵';
  return '🟣';
}

// Clubs whose kit is really two colours (the club's own colour from acb.com is only one). Matched on the name.
const TWO_COLOURS: [RegExp, string][] = [
  [/barca|barcelona/, '🔵🔴'], [/real madrid/, '⚪⚪'], [/valencia/, '🟠⚫'], [/joventut|penya/, '🟢⚫'],
  [/tenerife|laguna/, '🟡🔵'], [/baskonia/, '🔴🔵'],
];

/** The team's two circles; a team with one main colour gets the same circle twice. */
export function teamCircles(team: { name?: string | null; short_name?: string | null; color?: string | null } | null | undefined): string {
  if (!team) return '';
  const key = `${team.name ?? ''} ${team.short_name ?? ''}`.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const known = TWO_COLOURS.find(([re]) => re.test(key));
  if (known) return known[1];
  const c = circleOf(team.color);
  return c + c;
}
