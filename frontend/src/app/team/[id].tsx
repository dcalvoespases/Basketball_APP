import { Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { useTeam } from '@/api/hooks';
import { Icon } from '@/components/Icon';
import { CalendarTab, RosterTab, TeamNewsTab } from '@/components/TeamTabs';
import { Card, ErrorState, Segmented, Skeleton, T, TeamLogo } from '@/components/ui';
import { formatNumber } from '@/lib/format';
import { plusMinusColor, signed } from '@/lib/colors';
import { useLang, usePrefs } from '@/state/prefs';
import { useTheme } from '@/theme';
import { space, touch } from '@/theme/tokens';

type Tab = 'calendar' | 'roster' | 'news';

export default function TeamScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const teamId = Number(id);
  const { t } = useTranslation();
  const lang = useLang();
  const { colors } = useTheme();
  const { prefs, update } = usePrefs();
  const [tab, setTab] = useState<Tab>('calendar');
  const team = useTeam(teamId);
  const fav = prefs.favoriteTeamId === teamId;
  const d = team.data;

  return (
    <View style={{ flex: 1 }}>
      <Stack.Screen options={{ headerTitle: () => (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
          <TeamLogo uri={d?.logo} size={30} />
          <T v="heading" numberOfLines={1}>{d?.name ?? ''}</T>
        </View>) }} />
      {team.isPending ? <View style={{ padding: space.lg }}><Skeleton height={84} /></View>
        : !d ? <ErrorState onRetry={() => team.refetch()} />
        : (
          <View style={{ padding: space.lg, paddingBottom: space.sm, gap: space.md }}>
            <Card style={{ gap: space.sm, borderLeftWidth: 4, borderLeftColor: d.color && d.color !== '#000000' ? d.color : colors.accent }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
                <View style={{ flex: 1, gap: 2 }}>
                  <T v="label" numberOfLines={1}>{d.stadium.name ?? ''}</T>
                  <T v="caption" muted numberOfLines={1}>{d.stadium.capacity ? t('team.capacity', { n: formatNumber(d.stadium.capacity, lang) }) : ''}</T>
                </View>
                <Pressable accessibilityRole="button" accessibilityState={{ selected: fav }} accessibilityLabel={fav ? t('team.favoriteUnset') : t('team.favoriteSet')}
                  onPress={() => update({ favoriteTeamId: fav ? null : teamId })}
                  style={{ minHeight: touch, minWidth: touch, alignItems: 'center', justifyContent: 'center' }}>
                  <Icon name="star" size={24} color={fav ? colors.accent : colors.textMuted} filled={fav} />
                </Pressable>
              </View>
              {d.standing ? (
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <View><T v="tiny" muted>{t('team.position').toUpperCase()}</T><T v="title" num>#{d.standing.position}</T></View>
                  <View><T v="tiny" muted>{t('team.record').toUpperCase()}</T><T v="title" num>{d.standing.wins}-{d.standing.losses}</T></View>
                  <View><T v="tiny" muted>{t('standings.plusMinus')}</T><T v="title" num color={plusMinusColor(d.standing.plus_minus, colors)}>{signed(d.standing.plus_minus)}</T></View>
                  {d.standing.streak.type ? <View><T v="tiny" muted>{t('standings.streak').toUpperCase()}</T><T v="title" num>{d.standing.streak.type}{d.standing.streak.count}</T></View> : null}
                </View>
              ) : null}
            </Card>
            <Segmented<Tab> value={tab} onChange={setTab} options={[
              { key: 'calendar', label: t('team.calendar') }, { key: 'roster', label: t('team.roster') }, { key: 'news', label: t('team.news') }]} />
          </View>
        )}
      {d && (
        <View style={{ flex: 1 }}>
          {tab === 'calendar' && <CalendarTab team={d} />}
          {tab === 'roster' && <RosterTab teamId={teamId} />}
          {tab === 'news' && <TeamNewsTab teamId={teamId} />}
        </View>
      )}
    </View>
  );
}
