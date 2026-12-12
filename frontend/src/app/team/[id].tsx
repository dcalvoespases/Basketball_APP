import { Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { useStandings, useTeam } from '@/api/hooks';
import { TickRing } from '@/components/Charts';
import { Icon } from '@/components/Icon';
import { PressableScale, Swap } from '@/components/motion';
import { RefreshButton } from '@/components/Screen';
import { SettingsButton } from '@/components/SettingsButton';
import { CalendarTab, GamesTab, RosterTab, TeamNewsTab, useTeamRefresh } from '@/components/TeamTabs';
import { Card, ErrorState, Segmented, Skeleton, T, TeamLogo, TeamName } from '@/components/ui';
import { tableStatus } from '@/lib/insights';
import { formatNumber } from '@/lib/format';
import { tick } from '@/lib/haptics';
import { useStatusLine } from '@/components/useStatusLine';
import { plusMinusColor, signed } from '@/lib/colors';
import { useLang, usePrefs } from '@/state/prefs';
import { useTheme } from '@/theme';
import { space, touch } from '@/theme/tokens';

type Tab = 'calendar' | 'games' | 'roster' | 'news';

export default function TeamScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const teamId = Number(id);
  const { t } = useTranslation();
  const lang = useLang();
  const { colors } = useTheme();
  const { prefs, update } = usePrefs();
  const [tab, setTab] = useState<Tab>('calendar');
  const team = useTeam(teamId);
  const refresh = useTeamRefresh(teamId);
  const fav = prefs.favoriteTeamId === teamId;
  const d = team.data;
  const standings = useStandings();
  const line = useStatusLine();
  const status = standings.data ? tableStatus(standings.data, teamId) : null;

  return (
    <View style={{ flex: 1 }}>
      <Stack.Screen options={{ headerRight: () => <View style={{ flexDirection: 'row', alignItems: 'center' }}><RefreshButton refresh={refresh} /><SettingsButton /></View>, headerTitle: () => (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
          <TeamLogo uri={d?.logo} size={30} />
          {d ? <TeamName team={d} v="heading" /> : null}
        </View>) }} />
      {team.isPending ? <View style={{ padding: space.lg }}><Skeleton height={84} /></View>
        : !d ? <ErrorState onRetry={() => team.refetch()} />
        : (
          <View style={{ padding: space.lg, paddingBottom: space.sm, gap: space.md }}>
            <Card style={{ gap: space.md }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.lg }}>
                {d.standing ? (
                  <TickRing value={d.standing.played ? d.standing.wins / d.standing.played : 0} size={116} color={colors.win} rest={d.standing.played ? colors.loss : undefined}
                    label={`${t('team.record')} ${d.standing.wins}-${d.standing.losses}`}>
                    <TeamLogo uri={d.logo} size={46} />
                  </TickRing>
                ) : <TeamLogo uri={d.logo} size={64} />}
                <View style={{ flex: 1, gap: 4 }}>
                  {d.standing ? (
                    <>
                      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: space.sm }}>
                        <T v="display" num style={{ fontSize: 34, lineHeight: 38 }}>{d.standing.wins}-{d.standing.losses}</T>
                        <T v="label" color={colors.accent}>#{d.standing.position}</T>
                      </View>
                      {status ? <T v="caption">{line(status)}</T> : null}
                      <View style={{ flexDirection: 'row', gap: space.sm }}>
                        <T v="caption" num color={plusMinusColor(d.standing.plus_minus, colors)}>{signed(d.standing.plus_minus)}</T>
                        {d.standing.streak.type ? <T v="caption" muted num>{t('team.streak', { s: `${t(d.standing.streak.type === 'W' ? 'common.win' : 'common.loss')}${d.standing.streak.count}` })}</T> : null}
                      </View>
                    </>
                  ) : null}
                </View>
                <PressableScale accessibilityRole="button" accessibilityState={{ selected: fav }} accessibilityLabel={fav ? t('team.favoriteUnset') : t('team.favoriteSet')}
                  onPress={() => { tick(); update({ favoriteTeamId: fav ? null : teamId }); }}
                  style={{ minHeight: touch, minWidth: touch, alignItems: 'center', justifyContent: 'center', alignSelf: 'flex-start' }}>
                  <Icon name="star" size={24} color={fav ? colors.accent : colors.textMuted} filled={fav} />
                </PressableScale>
              </View>
              {d.stadium.name ? <T v="caption" muted numberOfLines={1}>{d.stadium.name}{d.stadium.capacity ? ` · ${t('team.capacity', { n: formatNumber(d.stadium.capacity, lang) })}` : ''}</T> : null}
            </Card>
            <Segmented<Tab> value={tab} onChange={setTab} options={[
              { key: 'calendar', label: t('team.calendar') }, { key: 'games', label: t('team.games') },
              { key: 'roster', label: t('team.roster') }, { key: 'news', label: t('team.news') }]} />
          </View>
        )}
      {d && (
        <Swap k={tab} style={{ flex: 1 }}>
          {tab === 'calendar' && <CalendarTab team={d} />}
          {tab === 'games' && <GamesTab team={d} />}
          {tab === 'roster' && <RosterTab teamId={teamId} />}
          {tab === 'news' && <TeamNewsTab teamId={teamId} />}
        </Swap>
      )}
    </View>
  );
}
