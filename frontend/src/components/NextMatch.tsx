import { router } from 'expo-router';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { usePrefetchMatch } from '@/api/hooks';
import type { Match, Standing, TeamBrief } from '@/api/types';
import { formatDayMonth } from '@/lib/format';
import { headToHead, nextMatchOf, teamForm } from '@/lib/matches';
import { scoreColors } from '@/lib/colors';
import { usePrefs } from '@/state/prefs';
import { useTheme } from '@/theme';
import { radius, space } from '@/theme/tokens';

import { FormStrip } from './Charts';
import { TeamLink } from './TeamLink';
import { Card, LiveDot, T, TeamLogo, TeamName } from './ui';

function Side({ team, standing, form }: { team: TeamBrief | null; standing?: Standing; form: ('W' | 'L')[] }) {
  return (
    <TeamLink team={team} style={{ flex: 1, alignItems: 'center', gap: 6 }}>
      <TeamLogo uri={team?.logo} size={52} />
      <TeamName team={team} center />
      {standing ? <T v="caption" muted num>#{standing.position} · {standing.wins}-{standing.losses}</T> : null}
      <FormStrip form={form} size={8} />
    </TeamLink>
  );
}

/** Next match of the favorite team: both records and recent form, kick-off in the middle, and this season's earlier meeting. */
export function NextMatchCard({ teamId, matches, standings }: { teamId: number; matches: Match[]; standings: Standing[] }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const next = nextMatchOf(matches, teamId);
  const { prefs } = usePrefs();
  const prefetch = usePrefetchMatch();
  const nextId = next?.id;
  useEffect(() => { if (nextId != null) prefetch(nextId, false); }, [nextId, prefetch]); // ready before the tap
  if (!next) return null;
  const st = (id?: number) => standings.find((s) => s.team.id === id);
  const prior = headToHead(matches, next.home.team?.id ?? 0, next.away.team?.id ?? 0);
  const live = next.state === 'live';
  return (
    <Card style={[{ gap: space.md }, prefs.attending.includes(next.id) && { backgroundColor: colors.accentSoft, borderColor: colors.goingBar }]} onPress={() => router.push(`/match/${next.id}`)} label={t('live.open')}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <T v="label" color={colors.accent}>{t('info.nextMatch')}</T>
        <T v="caption" muted>{t('common.round', { n: next.round })}</T>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Side team={next.home.team} standing={st(next.home.team?.id)} form={teamForm(matches, next.home.team?.id ?? 0)} />
        <View style={[styles.when, { backgroundColor: colors.surfaceAlt, transform: [{ translateY: -16 }] }]}>
          {live ? <LiveDot label={t('info.live')} /> : <T v="title" num>{next.time ?? '—'}</T>}
          <T v="caption" muted style={{ textAlign: 'center' }}>{live ? `${next.home.score ?? 0}-${next.away.score ?? 0}` : formatDayMonth(next.date)}</T>
        </View>
        <Side team={next.away.team} standing={st(next.away.team?.id)} form={teamForm(matches, next.away.team?.id ?? 0)} />
      </View>
      <View style={{ borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border, paddingTop: space.md, gap: 4 }}>
        <T v="caption" muted>{t('info.headToHead')}</T>
        {prior.length === 0 ? <T v="label">{t('info.noMeeting')}</T> : prior.map((m) => (
          <View key={m.id} style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, flexWrap: 'wrap' }}>
            <TeamLink team={m.home.team}><TeamName team={m.home.team} /></TeamLink>
            <T v="label" num>
              <T v="label" num color={scoreColors(m.home.score, m.away.score, colors)[0]}>{m.home.score}</T>-<T v="label" num color={scoreColors(m.home.score, m.away.score, colors)[1]}>{m.away.score}</T>
            </T>
            <TeamLink team={m.away.team}><TeamName team={m.away.team} /></TeamLink>
          </View>
        ))}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  when: { minWidth: 86, paddingVertical: space.sm, paddingHorizontal: space.sm, borderRadius: radius.md, alignItems: 'center', gap: 4 },
});
