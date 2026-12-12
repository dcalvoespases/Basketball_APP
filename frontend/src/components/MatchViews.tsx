import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import type { Match, TeamBrief } from '@/api/types';
import { scoreColors } from '@/lib/colors';
import { formatDate } from '@/lib/format';
import { useLang } from '@/state/prefs';
import { useTheme } from '@/theme';
import { radius, space } from '@/theme/tokens';

import { Icon } from './Icon';
import { TeamLink } from './TeamLink';
import { CalendarButton } from './CalendarButton';
import { PressableScale } from './motion';
import { Card, HomeAway, LiveDot, T, TeamLogo } from './ui';

/** Status of a match: time, live quarter or the final label. */
export function useMatchStatus() {
  const { t } = useTranslation();
  const lang = useLang();
  const { colors } = useTheme();
  return (m: Match) => {
    if (m.state === 'live') {
      const q = m.quarter ? t('info.quarter', { n: m.quarter }) : '';
      return { label: `${q} ${m.time_left ?? ''}`.trim(), color: colors.live, live: true };
    }
    if (m.state === 'finished') return { label: t('calendar.final'), color: colors.textMuted, live: false };
    if (m.state === 'unscheduled' || !m.time) return { label: t('common.tbc'), color: colors.textMuted, live: false };
    return { label: m.time, color: colors.text, live: false, date: formatDate(m.date, lang, { weekday: 'short', day: 'numeric', month: 'short' }) };
  };
}

const winner = (m: Match): 'home' | 'away' | null =>
  m.state !== 'finished' || m.home.score == null || m.away.score == null || m.home.score === m.away.score ? null : m.home.score > m.away.score ? 'home' : 'away';

/** One side of a match: logo, name, home/away marker and score; a finished loser is dimmed. */
function TeamLine({ team, score, scoreColor, win, dim, side, mine }: { team: TeamBrief | null; score: number | null; scoreColor: string; win: boolean; dim: boolean; side: 'home' | 'away'; mine: boolean }) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 28 }}>
      <TeamLink team={team} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
        <TeamLogo uri={team?.logo} size={24} />
        <T v="label" numberOfLines={1} muted={dim} style={{ flexShrink: 1, fontWeight: win || mine ? '700' : '500' }}>{team?.short_name ?? '—'}</T>
        {mine ? <Icon name="star" size={13} color={colors.accentFill} filled /> : null}
        <HomeAway home={side === 'home'} />
      </TeamLink>
      <T v="heading" num color={scoreColor} style={{ minWidth: 34, textAlign: 'right' }}>{score ?? ''}</T>
    </View>
  );
}

/** Rounded square on the left of a match card: kick-off time, the live quarter, or "Final". */
function TimeTile({ m }: { m: Match }) {
  const s = useMatchStatus()(m);
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <View style={[styles.tile, { backgroundColor: s.live ? colors.accentSoft : colors.surfaceAlt }]}
      accessible={s.live} accessibilityLabel={s.live ? `${t('info.live')} ${s.label}` : undefined}>
      {s.live ? <LiveDot /> : null}
      <T v={s.live ? 'tiny' : 'caption'} num color={s.color} style={{ textAlign: 'center' }} numberOfLines={2}>{s.label}</T>
    </View>
  );
}

/** A match as a card: time tile, then home and away with scores (winner green, loser red). The favorite team's
 * games get an orange outline and a star by its name. */
export function MatchCard({ m, highlightTeam, width, showDate }: { m: Match; highlightTeam?: number | null; width?: number; showDate?: boolean }) {
  const lang = useLang();
  const { t } = useTranslation();
  const { colors } = useTheme();
  const w = winner(m);
  const [hc, ac] = scoreColors(m.home.score, m.away.score, colors);
  const mine = (id?: number) => highlightTeam != null && id === highlightTeam;
  const hero = mine(m.home.team?.id) || mine(m.away.team?.id);
  return (
    <Card hero={hero} style={{ width, padding: 0, flexDirection: 'row', alignItems: 'center' }}>
      {/* the calendar button sits beside the pressable part, not inside it: no button within a button on web */}
      <PressableScale scaleTo={0.99} accessibilityRole="button" onPress={() => router.push(`/match/${m.id}`)}
        accessibilityLabel={`${t('live.open')}: ${m.home.team?.short_name ?? ''} - ${m.away.team?.short_name ?? ''}`}
        style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.md }}>
      <TimeTile m={m} />
      <View style={{ flex: 1, gap: 2 }}>
        {showDate && m.date ? <T v="tiny" muted>{formatDate(m.date, lang)} · {t('common.roundShort', { n: m.round })}</T> : null}
        <TeamLine team={m.home.team} score={m.home.score} scoreColor={hc} win={w === 'home'} dim={w === 'away'} side="home" mine={mine(m.home.team?.id)} />
        <TeamLine team={m.away.team} score={m.away.score} scoreColor={ac} win={w === 'away'} dim={w === 'home'} side="away" mine={mine(m.away.team?.id)} />
      </View>
      </PressableScale>
      <CalendarButton m={m} />
    </Card>
  );
}

const styles = StyleSheet.create({
  tile: { width: 62, minHeight: 62, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', gap: 4, paddingHorizontal: 4 },
});
