import { useRouter } from 'expo-router';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { useRosteredPlayers, useTeams } from '@/api/hooks';
import type { RosterPlayer } from '@/api/types';
import { leaders, type LeaderStat } from '@/lib/matches';
import { formatNumber, initialName } from '@/lib/format';
import { useLang } from '@/state/prefs';
import { space } from '@/theme/tokens';

import { StageBar } from './Charts';
import { PressableScale } from './motion';
import { Avatar, Card, ErrorState, SkeletonRows, T, TeamLogo } from './ui';

const STATS: { key: LeaderStat; label: string; hint: string }[] = [
  { key: 'points', label: 'info.leadersPoints', hint: 'info.leadersPointsHint' },
  { key: 'rebounds', label: 'info.leadersRebounds', hint: 'info.leadersReboundsHint' },
  { key: 'assists', label: 'info.leadersAssists', hint: 'info.leadersAssistsHint' },
  { key: 'steals', label: 'info.leadersSteals', hint: 'info.leadersAssistsHint' },
  { key: 'blocks', label: 'info.leadersBlocks', hint: 'info.leadersAssistsHint' },
  { key: 'plus_minus', label: 'info.leadersPlusMinus', hint: 'info.leadersAssistsHint' },
];

/** Top five of the league per stat as stage bars: the leader in orange, the bar length relative to the leader. */
export function LeadersView() {
  const { t } = useTranslation();
  const lang = useLang();
  const router = useRouter();
  const teams = useTeams();
  const players = useRosteredPlayers();
  const byId = useMemo(() => new Map((teams.data ?? []).map((x) => [x.id, x])), [teams.data]);
  const loaded = useMemo(() => {
    const m = new Map<number, RosterPlayer[]>();
    for (const p of players.data ?? []) m.set(p.team_id, [...(m.get(p.team_id) ?? []), p]);
    return [...m].map(([teamId, list]) => ({ teamId, players: list }));
  }, [players.data]);
  if (players.isError && !players.data) return <ErrorState onRetry={() => players.refetch()} />;
  if (players.isPending) return <View><T v="caption" muted style={{ textAlign: 'center' }}>{t('info.loadingLeaders')}</T><SkeletonRows n={5} /></View>;
  return (
    <View style={{ gap: space.md }}>
      {STATS.map((s) => {
        const top = leaders(loaded, s.key);
        const max = top[0]?.value ?? 0;
        return (
          <Card key={s.key} style={{ gap: space.sm }}>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: space.xs }}>
              <T v="title">{t(s.label)}</T>
              <T v="caption" muted>{t(s.hint)}</T>
            </View>
            {top.map((l, i) => (
              <PressableScale key={l.player.id} scaleTo={0.98} accessibilityRole="button" accessibilityLabel={l.player.name} onPress={() => router.push(`/player/${l.player.id}`)}>
                <StageBar label={`${l.player.number ? `${l.player.number}  ` : ''}${initialName(l.player.name, l.player.first_name)}`} value={l.value} max={max} display={`${s.key === 'plus_minus' && l.value > 0 ? '+' : ''}${formatNumber(l.value, lang, 1)}`} highlight={i === 0}
                  left={(
                    <View>
                      <Avatar uri={l.player.photo} name={l.player.name} size={30} />
                      <View style={{ position: 'absolute', right: -4, bottom: -2 }}><TeamLogo uri={byId.get(l.teamId)?.logo} size={14} /></View>
                    </View>
                  )} />
              </PressableScale>
            ))}
          </Card>
        );
      })}
    </View>
  );
}
