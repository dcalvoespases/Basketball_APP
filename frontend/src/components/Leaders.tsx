import { useRouter } from 'expo-router';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useAllRosters, useTeams } from '@/api/hooks';
import { leaders, type LeaderStat } from '@/lib/matches';
import { formatNumber } from '@/lib/format';
import { useLang } from '@/state/prefs';
import { useTheme } from '@/theme';
import { space } from '@/theme/tokens';

import { TeamLink } from './TeamLink';
import { Avatar, Card, Section, SkeletonRows, T, TeamLogo } from './ui';

const STATS: { key: LeaderStat; label: string }[] = [
  { key: 'points', label: 'info.leadersPoints' }, { key: 'rebounds', label: 'info.leadersRebounds' }, { key: 'assists', label: 'info.leadersAssists' },
];

export function LeadersView() {
  const { t } = useTranslation();
  const lang = useLang();
  const router = useRouter();
  const { colors } = useTheme();
  const teams = useTeams();
  const ids = useMemo(() => (teams.data ?? []).map((x) => x.id), [teams.data]);
  const rosters = useAllRosters(ids, ids.length > 0);
  const byId = useMemo(() => new Map((teams.data ?? []).map((x) => [x.id, x])), [teams.data]);
  const loaded = useMemo(() => ids.map((teamId, i) => ({ teamId, players: rosters[i]?.data ?? [] })), [ids, rosters]);
  if (!ids.length || rosters.some((r) => r.isPending)) return <View><T v="caption" muted style={{ textAlign: 'center', marginTop: space.lg }}>{t('info.loadingLeaders')}</T><SkeletonRows n={5} /></View>;
  return (
    <View>
      {STATS.map((s) => (
        <Section key={s.key} title={t(s.label)}>
          <Card style={{ padding: 0 }}>
            {leaders(loaded, s.key).map((l, i) => (
              <Card flat key={l.player.id} onPress={() => router.push(`/player/${l.player.id}`)} label={l.player.name}
                style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, borderWidth: 0, borderRadius: 0, borderTopWidth: i ? StyleSheet.hairlineWidth : 0, borderTopColor: colors.border, minHeight: 56, backgroundColor: i === 0 ? colors.accentSoft : colors.surface }}>
                <T v="label" muted num style={{ width: 18 }}>{i + 1}</T>
                <Avatar uri={l.player.photo} name={l.player.name} size={38} />
                <T v="label" numberOfLines={1} style={{ flex: 1 }}>{l.player.name}</T>
                <TeamLink team={byId.get(l.teamId)}><TeamLogo uri={byId.get(l.teamId)?.logo} size={24} /></TeamLink>
                <T v="title" num color={colors.accent} style={{ minWidth: 48, textAlign: 'right' }}>{formatNumber(l.value, lang, 1)}</T>
              </Card>
            ))}
          </Card>
        </Section>
      ))}
    </View>
  );
}
