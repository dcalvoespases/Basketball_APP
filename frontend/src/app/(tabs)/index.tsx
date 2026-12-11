import { useRouter } from 'expo-router';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { useAllMatches, useStandings } from '@/api/hooks';
import type { Standing } from '@/api/types';
import { FormDots } from '@/components/FormDots';
import { Icon } from '@/components/Icon';
import { UpcomingCard } from '@/components/MatchViews';
import { enter, PressableScale } from '@/components/motion';
import { Page, TabHeader, useRefresh } from '@/components/Screen';
import { Card, ErrorState, OfflineNotice, Section, StandingsSkeleton, T, TeamLogo } from '@/components/ui';
import { LEAGUE_RULES } from '@/config/leagueRules';
import { plusMinusColor, signed } from '@/lib/colors';
import { teamForm } from '@/lib/matches';
import { standingZones, type RowZone } from '@/lib/zones';
import { usePrefs } from '@/state/prefs';
import { useTheme } from '@/theme';
import { space, touch } from '@/theme/tokens';

const NUM = 23;

function Row({ s, zone, form, favorite, onPress }: { s: Standing; zone?: RowZone; form: ('W' | 'L')[]; favorite: boolean; onPress: () => void }) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const pm = signed(s.plus_minus);
  const bar = zone?.relegation ? colors.negative : zone?.playoffs ? colors.positive : 'transparent';
  return (
    <PressableScale scaleTo={0.99} onPress={onPress} accessibilityRole="button"
      accessibilityLabel={t('standings.rowLabel', { pos: s.position, team: s.team.name, wins: s.wins, losses: s.losses, pm })}
      style={[styles.row, { backgroundColor: favorite ? colors.accentSoft : undefined }]}>
      <View style={[styles.pos, zone?.copa && { backgroundColor: colors.accentFill }]}>
        <T v="label" num style={{ fontWeight: '700' }} color={zone?.copa ? colors.onAccent : bar === 'transparent' ? colors.textMuted : bar}>{s.position}</T>
      </View>
      <TeamLogo uri={s.team.logo} size={36} />
      <View style={{ flex: 1, gap: 3 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <T v="label" numberOfLines={1} style={{ flexShrink: 1 }}>{s.team.short_name || s.team.name}</T>
          {favorite && <Icon name="star" size={13} color={colors.accent} filled />}
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
          <FormDots form={form} />
          {s.streak.type && s.streak.count ? <T v="tiny" muted num>{s.streak.type}{s.streak.count}</T> : null}
        </View>
        <T v="tiny" muted num numberOfLines={1}>{`${t('common.homeShort')} ${s.home.wins}-${s.home.losses}  ·  ${t('common.awayShort')} ${s.away.wins}-${s.away.losses}`}</T>
      </View>
      <T v="label" num muted style={styles.num}>{s.played}</T>
      <T v="heading" num style={styles.num}>{s.wins}</T>
      <T v="label" num muted style={styles.num}>{s.losses}</T>
      <T v="label" num color={plusMinusColor(s.plus_minus, colors)} style={styles.pm}>{pm}</T>
    </PressableScale>
  );
}

function Legend() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const item = (swatch: React.ReactNode, label: string) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>{swatch}<T v="caption" muted>{label}</T></View>
  );
  const bar = (c: string) => <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: c }} />;
  return (
    <View style={{ marginTop: space.md, gap: space.xs, paddingHorizontal: space.xs }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.lg }}>
        {item(bar(colors.positive), `${t('standings.zonePlayoffs')} (1-${LEAGUE_RULES.playoffs.places})`)}
        {item(<View style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: colors.accent }} />, t('standings.zoneCopa'))}
        {item(bar(colors.negative), t('standings.zoneRelegation'))}
      </View>
      <T v="caption" muted>{t('standings.copaNote', { host: LEAGUE_RULES.copa.hostName, n: LEAGUE_RULES.copa.places - 1, round: LEAGUE_RULES.copa.cutRound })}</T>
      <T v="caption" muted>{t('standings.legend')}</T>
    </View>
  );
}

export default function StandingsScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const { prefs } = usePrefs();
  const standings = useStandings();
  const matches = useAllMatches();
  const refresh = useRefresh([standings.refetch, matches.refetch]);
  const forms = useMemo(() => {
    const m = new Map<number, ('W' | 'L')[]>();
    if (matches.data && standings.data) for (const s of standings.data) m.set(s.team.id, teamForm(matches.data, s.team.id));
    return m;
  }, [matches.data, standings.data]);
  const zones = useMemo(() => standingZones(standings.data ?? []), [standings.data]);
  const upcoming = useMemo(() => (matches.data ?? [])
    .filter((m) => (m.state === 'scheduled' || m.state === 'live') && m.start_utc)
    .sort((a, b) => a.start_utc!.localeCompare(b.start_utc!) || a.id - b.id).slice(0, 6), [matches.data]);

  return (
    <View style={{ flex: 1 }}>
      <TabHeader title={t('standings.title')} refresh={refresh} />
      {standings.isPending ? <StandingsSkeleton />
        : !standings.data ? <Page refresh={refresh}><ErrorState onRetry={() => standings.refetch()} /></Page>
        : (
          <Page refresh={refresh}>
            {upcoming.length > 0 && (
              <View style={{ marginTop: -space.sm, marginBottom: space.lg }}>
                <Section title={t('standings.nextMatches')}>
                  <ScrollView horizontal bounces showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.md, paddingVertical: space.md, paddingHorizontal: space.xs }} style={{ marginVertical: -space.md }}>
                    {upcoming.map((m) => <UpcomingCard key={m.id} m={m} />)}
                  </ScrollView>
                </Section>
              </View>
            )}
            <View>
              <Card style={{ padding: 0, paddingBottom: space.sm, overflow: 'hidden' }}>
                <View style={styles.head}>
                  <T v="tiny" muted style={{ width: 24 + 8 }}>{t('standings.position')}</T>
                  <T v="tiny" muted style={{ flex: 1, marginLeft: 36 + 8 }}>{t('standings.team')}</T>
                  <T v="tiny" muted style={styles.num}>{t('standings.played')}</T>
                  <T v="tiny" muted style={styles.num}>{t('standings.wins')}</T>
                  <T v="tiny" muted style={styles.num}>{t('standings.losses')}</T>
                  <T v="tiny" muted style={styles.pm}>{t('standings.plusMinus')}</T>
                </View>
                {standings.data.map((s, i) => (
                  <Animated.View key={s.team.id} entering={enter(i)}>
                    <Row s={s} zone={zones.get(s.team.id)} form={forms.get(s.team.id) ?? []} favorite={s.team.id === prefs.favoriteTeamId}
                      onPress={() => router.push(`/team/${s.team.id}`)} />
                  </Animated.View>
                ))}
              </Card>
            </View>
            <Legend />
            <OfflineNotice offline={standings.isError} />
          </Page>
        )}
    </View>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: space.lg, paddingTop: space.lg, paddingBottom: space.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: space.lg, minHeight: touch + 24 },
  pos: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  num: { width: NUM, textAlign: 'center' },
  pm: { width: 38, textAlign: 'right' },
});
