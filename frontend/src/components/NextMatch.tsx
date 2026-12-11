import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import type { Match, Standing, TeamBrief } from '@/api/types';
import { formatDate } from '@/lib/format';
import { headToHead, nextMatchOf } from '@/lib/matches';
import { useLang } from '@/state/prefs';
import { useTheme } from '@/theme';
import { space } from '@/theme/tokens';

import { TeamLink } from './TeamLink';
import { Badge, Card, T, TeamLogo } from './ui';

function Side({ team, standing, side }: { team: TeamBrief | null; standing?: Standing; side: 'home' | 'away' }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <TeamLink team={team} style={{ flex: 1, alignItems: 'center', gap: 4 }}>
      <TeamLogo uri={team?.logo} size={52} />
      <T v="label" numberOfLines={1} style={{ textAlign: 'center' }}>{team?.short_name}</T>
      {standing ? <T v="caption" muted num>#{standing.position} · {standing.wins}-{standing.losses}</T> : null}
      <Badge text={t(side === 'home' ? 'common.home' : 'common.away').toUpperCase()} color={colors.text} bg={colors.surfaceAlt} />
    </TeamLink>
  );
}

/** Next match of the favorite team with both records and this season's earlier meetings. */
export function NextMatchCard({ teamId, matches, standings }: { teamId: number; matches: Match[]; standings: Standing[] }) {
  const { t } = useTranslation();
  const lang = useLang();
  const { colors } = useTheme();
  const next = nextMatchOf(matches, teamId);
  if (!next) return null;
  const st = (id?: number) => standings.find((s) => s.team.id === id);
  const prior = headToHead(matches, next.home.team?.id ?? 0, next.away.team?.id ?? 0);
  return (
    <Card style={{ gap: space.md, borderColor: colors.accent }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <T v="tiny" color={colors.accent}>{t('info.nextMatch').toUpperCase()}</T>
        <T v="caption" muted num>{t('common.roundShort', { n: next.round })}{next.date ? ` · ${formatDate(next.date, lang)}` : ''}{next.time ? ` · ${next.time}` : ''}</T>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Side team={next.home.team} standing={st(next.home.team?.id)} side="home" />
        <T v="title" muted>{t('common.vs')}</T>
        <Side team={next.away.team} standing={st(next.away.team?.id)} side="away" />
      </View>
      <View style={{ borderTopWidth: 1, borderTopColor: colors.border, paddingTop: space.sm, gap: 2 }}>
        <T v="caption" muted>{t('info.headToHead')}</T>
        {prior.length === 0 ? <T v="label">{t('info.noMeeting')}</T> : prior.map((m) => (
          <View key={m.id} style={{ flexDirection: 'row', alignItems: 'center', gap: space.xs, flexWrap: 'wrap' }}>
            <TeamLink team={m.home.team}><T v="label" num>{m.home.team?.short_name}</T></TeamLink>
            <T v="label" num>{m.home.score} - {m.away.score}</T>
            <TeamLink team={m.away.team}><T v="label" num>{m.away.team?.short_name}</T></TeamLink>
          </View>
        ))}
      </View>
    </Card>
  );
}
