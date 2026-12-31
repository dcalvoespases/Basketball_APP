import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { usePrefetchMatch } from '@/api/hooks';
import type { Match } from '@/api/types';
import { formatDayMonth, usualName } from '@/lib/format';
import { openPage } from '@/lib/open';
import { useTheme } from '@/theme';
import { GAME_ROW, SIDE } from '@/theme/tokens';

import { Ball, ResultScore, Rule, Star } from './Row';
import { T, TeamLogo } from './ui';
import { usePrefs } from '@/state/prefs';

/** Status of a match: time, live quarter or the final label. */
export function useMatchStatus() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (m: Match) => {
    if (m.state === 'live') {
      const q = m.quarter ? t('info.quarter', { n: m.quarter }) : '';
      return { label: `${q} ${m.time_left ?? ''}`.trim(), color: colors.accent, live: true };
    }
    if (m.state === 'finished') return { label: t('calendar.final'), color: colors.textMuted, live: false };
    if (m.state === 'unscheduled' || !m.time) return { label: t('common.tbc'), color: colors.textMuted, live: false };
    return { label: m.time, color: colors.text, live: false, date: formatDayMonth(m.date) };
  };
}

const winner = (m: Match): 'home' | 'away' | null =>
  m.state !== 'finished' || m.home.score == null || m.away.score == null || m.home.score === m.away.score ? null : m.home.score > m.away.score ? 'home' : 'away';

/** The one game line of the app (Today, Calendar, a team's games). Two teams around the middle: the name and crest of each, and in the
 * centre the score, or the time before the game, with a small line under it: the live quarter and clock (with the ball), the day, or the word
 * Going when you attend. With `teamId` (a team's own list) the line is about that team: the day, the opponent, and the result or the time.
 * The winner is bold and the loser quiet; your team has a star by its name. A game you are going to stands on a tinted ground. */
export function MatchCard({ m, highlightTeam, showDate, teamId, line }: { m: Match; highlightTeam?: number | null; showDate?: boolean; teamId?: number; line?: boolean }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const status = useMatchStatus()(m);
  const w = winner(m);
  const going = usePrefs().prefs.attending.includes(m.id);
  const prefetch = usePrefetchMatch();
  const warm = () => prefetch(m.id, m.state === 'finished');
  const show = () => openPage(`/match/${m.id}`);
  const label = `${t('live.open')}: ${m.home.team?.short_name ?? ''} - ${m.away.team?.short_name ?? ''}${going ? `. ${t('attend.on')}` : ''}${highlightTeam != null && [m.home.team?.id, m.away.team?.id].includes(highlightTeam) ? `. ${t('calendar.favoritePlays')}` : ''}`;
  const day = m.date ? formatDayMonth(m.date) : '';
  const style = { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: GAME_ROW, paddingHorizontal: teamId != null ? SIDE : 12, paddingVertical: 4, backgroundColor: going ? colors.going : undefined } as const; // a little less on the sides: long club names need the room
  const press = ({ pressed }: { pressed: boolean }) => [style, { opacity: pressed ? 0.55 : 1 }];

  if (teamId != null) {
    const home = m.home.team?.id === teamId;
    const other = home ? m.away : m.home;
    const own = home ? m.home.score : m.away.score, against = home ? m.away.score : m.home.score;
    const result = w ? ((w === 'home') === home ? 'W' : 'L') : null;
    return (
      <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={show} onPressIn={warm} style={press}>
        {line ? <Rule /> : null}
        <T v="body" muted num style={{ width: 52 }}>{day}</T>
        <TeamLogo uri={other.team?.logo} size={28} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <T v={result === 'L' ? 'label' : 'body'} numberOfLines={2}>{other.team?.short_name ?? '–'}</T>
          <T v="caption" muted>{t(home ? 'common.home' : 'common.away')}{going ? <T v="caption" color={colors.accent}>{`, ${t('attend.on')}`}</T> : null}</T>
        </View>
        {status.live ? (
          <View style={{ alignItems: 'flex-end' }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><Ball /><T v="label" num>{`${own ?? '–'}-${against ?? '–'}`}</T></View>
            <T v="caption" muted num>{status.label}</T>
          </View>
        ) : result ? (
          <View style={{ alignItems: 'flex-end' }}>
            <ResultScore result={result} score={`${own}-${against}`} />
          </View>
        ) : <T v="label" num>{status.label}</T>}
      </Pressable>
    );
  }

  const fav = (id?: number) => highlightTeam != null && id === highlightTeam;
  const tbc = m.state === 'unscheduled' || (m.state === 'scheduled' && !m.time); // no time yet: a dash, and the words below
  const under = status.live ? status.label : going ? t('attend.on') : tbc ? t('common.tbc') : showDate && day ? day : '';
  const mid = m.state === 'finished' || status.live ? m.home.score == null || m.away.score == null ? '–' : `${m.home.score}-${m.away.score}` : tbc ? '–' : status.label;
  const name = (side: 'home' | 'away', align: 'left' | 'right') => {
    const team = m[side].team, mine = fav(team?.id);
    return (
      <View style={{ flex: 1, minWidth: 0, flexDirection: side === 'home' ? 'row' : 'row-reverse', alignItems: 'center', gap: 3 }}>
        <T v={(w ? w === side : mine) ? 'label' : 'body'} muted={w != null && w !== side} numberOfLines={2} style={{ flex: 1, minWidth: 0, textAlign: align }}>{usualName(team?.short_name)}</T>
        {mine ? <View style={side === 'home' ? { marginRight: -4 } : { marginLeft: -4 }}><Star /></View> : null}
      </View>
    );
  };
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={show} onPressIn={warm} style={press}>
      {line ? <Rule /> : null}
      {name('home', 'right')}
      <TeamLogo uri={m.home.team?.logo} size={24} />
      <View style={{ width: 72, alignItems: 'center' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          {status.live ? <Ball size={8} /> : null}
          <T v="label" num numberOfLines={1}>{mid}</T>
        </View>
        {under ? <T v="caption" num color={going && !status.live ? colors.accent : colors.textMuted} numberOfLines={2} style={{ textAlign: 'center' }}>{under}</T> : null}
      </View>
      <TeamLogo uri={m.away.team?.logo} size={24} />
      {name('away', 'left')}
    </Pressable>
  );
}
