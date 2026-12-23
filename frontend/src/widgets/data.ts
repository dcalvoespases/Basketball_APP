import type { Match, TeamBrief } from '@/api/types';
import { formatDayMonth } from '@/lib/format';
import { upcomingOf } from '@/lib/matches';
import type { ThemeMode } from '@/state/prefs';

/** One side of the game. `logo` starts as the crest's web address; sync.ts swaps it for a file on the phone. '' = no crest. */
export type Side = { name: string; abbr: string; logo: string };

/** Everything the "Next match" widget shows, already formatted: the widget itself runs in a separate, minimal runtime that
 * cannot translate, fetch or compute, so the app prepares it all.
 * No null or undefined anywhere in here: Android's native side throws on one inside a nested object, and since the widget is
 * registered while the app starts, that closed the app on launch (1.3.0). An empty value is ''. */
export type NextMatchProps = {
  empty: boolean; emptyText: string;
  home: Side; away: Side;
  time: string; day: string;
  url: string; // where a tap goes: that game's screen
  theme: ThemeMode; // the app's own light/dark setting
  digits: { uri: string; width: number }[]; // the time drawn in the app's title font (Android widgets only have system fonts)
  court: string; // faint court lines behind everything
};

type Say = (key: string) => string;
const NOBODY: Side = { name: '', abbr: '', logo: '' };

export const emptyProps = (t: Say, theme: ThemeMode = 'system'): NextMatchProps => ({
  empty: true, emptyText: t('widget.empty'), home: NOBODY, away: NOBODY, time: '', day: '', url: 'acbbasketball://today', theme, digits: [], court: '',
});

const side = (team: TeamBrief | null): Side => (team ? { name: team.name ?? '', abbr: team.abbr ?? '', logo: team.logo ?? '' } : NOBODY);

function propsOf(m: Match, t: Say, theme: ThemeMode): NextMatchProps {
  return {
    ...emptyProps(t, theme), empty: false, home: side(m.home.team), away: side(m.away.team),
    time: m.time ?? '—', day: formatDayMonth(m.date), url: `acbbasketball://match/${m.id}`,
  };
}

/** The next games of the favorite team, or of the league when there is no favorite (or it has nothing left to play), each with
 * the moment it should appear: the first now, every other one when the game before it starts. Android shows only the first. */
export function nextMatches(matches: Match[], favoriteId: number | null, t: Say, theme: ThemeMode, now: Date, count: number): { date: Date; props: NextMatchProps }[] {
  const mine = favoriteId != null ? upcomingOf(matches, favoriteId) : [];
  const list = (mine.length ? mine : upcomingOf(matches, null)).slice(0, count);
  if (!list.length) return [{ date: now, props: emptyProps(t, theme) }];
  return list.map((m, i) => ({ date: i === 0 ? now : new Date(list[i - 1].start_utc as string), props: propsOf(m, t, theme) }));
}
