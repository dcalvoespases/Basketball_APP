import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import type { Match, TeamBrief } from '@/api/types';
import { scoreColors } from '@/lib/colors';
import { formatDayMonth } from '@/lib/format';
import { useTheme } from '@/theme';
import { space } from '@/theme/tokens';

import { Icon } from './Icon';
import { TeamLink } from './TeamLink';
import { usePrefetchMatch } from '@/api/hooks';
import { gameOf } from '@/lib/gcal';
import { usePrefs } from '@/state/prefs';
import { CalendarButton } from './CalendarButton';
import { PressableScale } from './motion';
import { Card, LiveDot, ResultBadge, T, TeamLogo } from './ui';

/** Status of a match: time, live quarter or the final label. */
export function useMatchStatus() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (m: Match) => {
    if (m.state === 'live') {
      const q = m.quarter ? t('info.quarter', { n: m.quarter }) : '';
      return { label: `${q} ${m.time_left ?? ''}`.trim(), color: colors.live, live: true };
    }
    if (m.state === 'finished') return { label: t('calendar.final'), color: colors.textMuted, live: false };
    if (m.state === 'unscheduled' || !m.time) return { label: t('common.tbc'), color: colors.textMuted, live: false };
    return { label: m.time, color: colors.text, live: false, date: formatDayMonth(m.date) };
  };
}

const winner = (m: Match): 'home' | 'away' | null =>
  m.state !== 'finished' || m.home.score == null || m.away.score == null || m.home.score === m.away.score ? null : m.home.score > m.away.score ? 'home' : 'away';

/** One side of a match: logo, full name and score; a finished loser is dimmed. Home is always the first line.
 * Only the crest and the name open the team; the rest of the row opens the game. */
function TeamLine({ team, score, scoreColor, win, dim, mine }: { team: TeamBrief | null; score: number | null; scoreColor: string; win: boolean; dim: boolean; mine: boolean }) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 36 }}>
      <View style={{ flex: 1, flexDirection: 'row' }}>
        <TeamLink team={team} style={{ flexShrink: 1, flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
          <TeamLogo uri={team?.logo} size={26} />
          {/* no ellipsis: a long name takes a second line */}
          <T v="label" muted={dim} style={{ flexShrink: 1, fontWeight: win || mine ? '700' : '500' }}>{team?.short_name ?? '—'}</T>
          {mine ? <Icon name="star" size={13} color={colors.accentFill} filled /> : null}
        </TeamLink>
      </View>
      <T v="heading" num color={scoreColor} style={{ minWidth: 34, textAlign: 'right' }}>{score ?? ''}</T>
    </View>
  );
}

/** Bar across the top of a match card: kick-off time, the live quarter, or "Final" with the day it was played. */
function TimeBar({ m, date }: { m: Match; date?: string }) {
  const s = useMatchStatus()(m);
  const { t } = useTranslation();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}
      accessible={s.live} accessibilityLabel={s.live ? `${t('info.live')} ${s.label}` : undefined}>
      {s.live ? <LiveDot /> : <Icon name="clock" size={14} color={s.color} />}
      <T v="label" num color={s.color}>{s.label}</T>
      {date ? <T v="caption" muted numberOfLines={1} style={{ flexShrink: 1 }}>{date}</T> : null}
    </View>
  );
}

/** The one match card of the app (the Standings strip's style): time bar on top, the two teams on the left with
 * the score on the right, home first. With `teamId` (a team's own lists) a finished game shows that team's W or L
 * where an upcoming game has the calendar button. A game you attend is tinted orange. */
export function MatchCard({ m, highlightTeam, width, showDate, teamId }: { m: Match; highlightTeam?: number | null; width?: number; showDate?: boolean; teamId?: number }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const status = useMatchStatus()(m);
  const w = winner(m);
  const [hc, ac] = scoreColors(m.home.score, m.away.score, colors);
  const mine = (id?: number) => highlightTeam != null && id === highlightTeam;
  const hero = mine(m.home.team?.id) || mine(m.away.team?.id);
  const going = usePrefs().prefs.attending.includes(m.id);
  const prefetch = usePrefetchMatch();
  const warm = () => prefetch(m.id, m.state === 'finished');
  const open = () => router.push(`/match/${m.id}`);
  const label = `${t('live.open')}: ${m.home.team?.short_name ?? ''} - ${m.away.team?.short_name ?? ''}${going ? `. ${t('attend.on')}` : ''}`;
  const day = m.date && (m.state === 'finished' || showDate)
    ? `${formatDayMonth(m.date)}${showDate && m.state !== 'finished' ? ` · ${t('common.roundShort', { n: m.round })}` : ''}` : undefined;
  const result = teamId != null && w ? ((w === 'home') === (m.home.team?.id === teamId) ? 'W' : 'L') : null;
  return (
    <Card hero={hero} style={[{ width, padding: 0, overflow: 'hidden' }, going && { backgroundColor: colors.accentSoft }, going && !hero && { borderColor: colors.goingBar }]}>
      {/* the time as a bar across the top; the button on its right sits beside the pressable part (no button within a button on web) */}
      <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: status.live ? colors.accentSoft : going ? colors.goingBar : colors.surfaceAlt }}>
        <PressableScale scaleTo={0.99} accessibilityRole="button" onPress={open} onPressIn={warm} accessibilityLabel={label}
          style={{ flex: 1, minHeight: 44, justifyContent: 'center', paddingHorizontal: space.md }}>
          <TimeBar m={m} date={day} />
        </PressableScale>
        {m.state === 'finished' ? (result ? <View style={{ marginRight: space.md }}><ResultBadge result={result} size={28} /></View> : null) : <View style={{ marginRight: space.md }}><CalendarButton m={gameOf(m)} /></View>}
      </View>
      <PressableScale scaleTo={0.99} accessibilityRole="button" onPress={open} onPressIn={warm} accessibilityLabel={label}
        style={{ paddingHorizontal: space.md, paddingVertical: space.md, gap: 2 }}>
        <TeamLine team={m.home.team} score={m.home.score} scoreColor={hc} win={w === 'home'} dim={w === 'away'} mine={mine(m.home.team?.id)} />
        <TeamLine team={m.away.team} score={m.away.score} scoreColor={ac} win={w === 'away'} dim={w === 'home'} mine={mine(m.away.team?.id)} />
      </PressableScale>
    </Card>
  );
}
