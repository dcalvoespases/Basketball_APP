import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import type { Match, TeamBrief } from '@/api/types';
import { formatDate } from '@/lib/format';
import { useLang } from '@/state/prefs';
import { useTheme } from '@/theme';
import { radius, space } from '@/theme/tokens';

import { Badge, Card, T, TeamLogo } from './ui';

/** Status text on the right of a match: time, live quarter or "Final". */
export function useMatchStatus() {
  const { t } = useTranslation();
  const lang = useLang();
  const { colors } = useTheme();
  return (m: Match) => {
    if (m.state === 'live') {
      const q = m.quarter ? t('info.quarter', { n: m.quarter }) : '';
      return { label: `${q} ${m.time_left ?? ''}`.trim(), color: colors.negative, live: true };
    }
    if (m.state === 'finished') return { label: m.status_label, color: colors.textMuted, live: false };
    if (m.state === 'unscheduled' || !m.time) return { label: t('common.tbc'), color: colors.textMuted, live: false };
    return { label: `${formatDate(m.date, lang, { weekday: undefined, day: 'numeric', month: 'short' })} ${m.time}`, color: colors.text, live: false };
  };
}

function TeamLine({ team, score, bold, size = 26 }: { team: TeamBrief | null; score: number | null; bold: boolean; size?: number }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
      <TeamLogo uri={team?.logo} size={size} />
      <T v={bold ? 'label' : 'body'} numberOfLines={1} style={{ flex: 1, fontWeight: bold ? '700' : '500' }}>{team?.short_name ?? '—'}</T>
      <T v="heading" num style={{ minWidth: 30, textAlign: 'right' }}>{score ?? ''}</T>
    </View>
  );
}

const wins = (m: Match, side: 'home' | 'away') =>
  m.state === 'finished' && m[side].score != null && m.home.score !== m.away.score && (m[side].score! > m[side === 'home' ? 'away' : 'home'].score!);

/** Card used in the horizontal "Live / today" strip. */
export function MatchStripCard({ m }: { m: Match }) {
  const status = useMatchStatus()(m);
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <Card style={{ width: 210, gap: space.sm }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        {status.live ? <Badge text={t('info.live')} color="#fff" bg={colors.negative} /> : <T v="tiny" muted>{t('common.roundShort', { n: m.round })}</T>}
        <T v="caption" num color={status.color}>{status.label}</T>
      </View>
      <TeamLine team={m.home.team} score={m.home.score} bold={wins(m, 'home')} />
      <TeamLine team={m.away.team} score={m.away.score} bold={wins(m, 'away')} />
    </Card>
  );
}

/** Full-width row used in match lists grouped by round. */
export function MatchRow({ m, highlightTeam }: { m: Match; highlightTeam?: number | null }) {
  const status = useMatchStatus()(m);
  const { t } = useTranslation();
  const { colors } = useTheme();
  const mine = highlightTeam != null && (m.home.team?.id === highlightTeam || m.away.team?.id === highlightTeam);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.md, borderBottomWidth: 1, borderBottomColor: colors.border,
      backgroundColor: mine ? colors.surfaceAlt : undefined, paddingHorizontal: space.md, borderRadius: radius.sm }}>
      <View style={{ flex: 1, gap: 6 }}>
        <TeamLine team={m.home.team} score={m.home.score} bold={wins(m, 'home')} />
        <TeamLine team={m.away.team} score={m.away.score} bold={wins(m, 'away')} />
      </View>
      <View style={{ width: 96, alignItems: 'flex-end', gap: 4 }}>
        {status.live ? <Badge text={t('info.live')} color="#fff" bg={colors.negative} /> : null}
        <T v="caption" num color={status.color} style={{ textAlign: 'right' }}>{status.label}</T>
      </View>
    </View>
  );
}

/** Compact card for the "next matches" carousel: date and time on top, home team first. */
export function UpcomingCard({ m }: { m: Match }) {
  const { t } = useTranslation();
  const lang = useLang();
  const { colors } = useTheme();
  const live = m.state === 'live';
  const renderTeam = (team: TeamBrief | null) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
      <TeamLogo uri={team?.logo} size={30} />
      <T v="label" numberOfLines={1} style={{ flex: 1 }}>{team?.short_name ?? '—'}</T>
    </View>
  );
  return (
    <Card style={{ width: 176, gap: space.sm, padding: space.md }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
        <T v="caption" muted numberOfLines={1} style={{ flexShrink: 1 }}>{formatDate(m.date, lang)}</T>
        {live ? <Badge text={t('info.live')} color="#fff" bg={colors.negative} /> : <T v="label" num color={colors.accent}>{m.time ?? ''}</T>}
      </View>
      {renderTeam(m.home.team)}
      {renderTeam(m.away.team)}
      <T v="tiny" muted>{t('common.round', { n: m.round }).toUpperCase()}</T>
    </Card>
  );
}
