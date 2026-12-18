import type { Match } from '@/api/types';
import { formatDayMonth } from '@/lib/format';
import { upcomingOf } from '@/lib/matches';

/** Everything the "Next match" widget shows, already translated and formatted: the widget itself runs in a separate,
 * minimal runtime that cannot translate, fetch or compute, so the app prepares it all. */
export type NextMatchProps = {
  label: string; emptyText: string; empty: boolean;
  home: string; away: string; homeColor: string; awayColor: string;
  time: string; day: string;
  url: string; // where a tap goes: that game's screen
};

type Say = (key: string) => string;
const GREY = '#8A8A85';

export const emptyProps = (t: Say): NextMatchProps => ({
  label: t('info.nextMatch'), emptyText: t('widget.empty'), empty: true,
  home: '', away: '', homeColor: GREY, awayColor: GREY, time: '', day: '', url: 'acbbasketball://today',
});

export function propsOf(m: Match, t: Say): NextMatchProps {
  return {
    label: t('info.nextMatch'), emptyText: t('widget.empty'), empty: false,
    home: m.home.team?.short_name ?? '', away: m.away.team?.short_name ?? '',
    homeColor: m.home.team?.color ?? GREY, awayColor: m.away.team?.color ?? GREY,
    time: m.time ?? '--:--', day: m.state === 'live' ? t('info.live') : formatDayMonth(m.date),
    url: `acbbasketball://match/${m.id}`,
  };
}

/** The next game of the favorite team, or of the league when there is no favorite (or it has nothing left to play). */
export function nextMatchProps(matches: Match[], favoriteId: number | null, t: Say): NextMatchProps {
  const m = (favoriteId != null ? upcomingOf(matches, favoriteId)[0] : null) ?? upcomingOf(matches, null)[0];
  return m ? propsOf(m, t) : emptyProps(t);
}

/** For iOS, which can switch content by itself: the next game now, then the one after it from the moment the first one starts. */
export function nextMatchTimeline(matches: Match[], favoriteId: number | null, t: Say, now: Date, count = 3): { date: Date; props: NextMatchProps }[] {
  const mine = favoriteId != null ? upcomingOf(matches, favoriteId) : [];
  const list = (mine.length ? mine : upcomingOf(matches, null)).slice(0, count);
  if (!list.length) return [{ date: now, props: emptyProps(t) }];
  return list.map((m, i) => ({ date: i === 0 ? now : new Date(list[i - 1].start_utc as string), props: propsOf(m, t) }));
}
