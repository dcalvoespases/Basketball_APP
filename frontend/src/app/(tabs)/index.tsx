import { useRouter } from 'expo-router';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { useAllMatches, useStandings } from '@/api/hooks';
import type { Standing } from '@/api/types';
import { FormDots } from '@/components/FormDots';
import { Icon } from '@/components/Icon';
import { Page, TabHeader, useRefresh } from '@/components/Screen';
import { Card, ErrorState, SkeletonRows, T, TeamLogo, UpdatedStamp } from '@/components/ui';
import { plusMinusColor, signed } from '@/lib/colors';
import { teamForm } from '@/lib/matches';
import { usePrefs } from '@/state/prefs';
import { useTheme } from '@/theme';
import { radius, space, touch } from '@/theme/tokens';

const COL = 32;

function Row({ s, form, favorite, onPress }: { s: Standing; form: ('W' | 'L')[]; favorite: boolean; onPress: () => void }) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const pm = signed(s.plus_minus);
  return (
    <Pressable onPress={onPress} accessibilityRole="button"
      accessibilityLabel={t('standings.rowLabel', { pos: s.position, team: s.team.name, wins: s.wins, losses: s.losses, pm })}
      style={({ pressed }) => [styles.row, { borderBottomColor: colors.border, opacity: pressed ? 0.7 : 1 },
        favorite && { backgroundColor: colors.surfaceAlt, borderLeftColor: colors.accent, borderLeftWidth: 3 }]}>
      <T v="label" num muted style={styles.pos}>{s.position}</T>
      <TeamLogo uri={s.team.logo} size={34} />
      <View style={{ flex: 1, gap: 3 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <T v="label" numberOfLines={1} style={{ flexShrink: 1 }}>{s.team.short_name || s.team.name}</T>
          {favorite && <Icon name="star" size={13} color={colors.accent} filled />}
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
          <FormDots form={form} />
          {s.streak.type && s.streak.count ? <T v="tiny" muted num>{s.streak.type}{s.streak.count}</T> : null}
        </View>
      </View>
      <T v="label" num style={styles.num}>{s.played}</T>
      <T v="label" num style={styles.num}>{s.wins}</T>
      <T v="label" num style={styles.num}>{s.losses}</T>
      <T v="label" num color={plusMinusColor(s.plus_minus, colors)} style={styles.pm}>{pm}</T>
    </Pressable>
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

  return (
    <View style={{ flex: 1 }}>
      <TabHeader title={t('standings.title')} />
      {standings.isPending ? <SkeletonRows n={12} height={52} />
        : !standings.data ? <ErrorState onRetry={() => standings.refetch()} />
        : (
          <Page refresh={refresh}>
            <Card style={{ padding: 0, overflow: 'hidden' }}>
              <View style={styles.head}>
                <T v="tiny" muted style={styles.pos}>{t('standings.position')}</T>
                <T v="tiny" muted style={{ flex: 1, marginLeft: 34 + space.sm }}>{t('standings.team')}</T>
                <T v="tiny" muted style={styles.num}>{t('standings.played')}</T>
                <T v="tiny" muted style={styles.num}>{t('standings.wins')}</T>
                <T v="tiny" muted style={styles.num}>{t('standings.losses')}</T>
                <T v="tiny" muted style={styles.pm}>{t('standings.plusMinus')}</T>
              </View>
              {standings.data.map((s) => (
                <Row key={s.team.id} s={s} form={forms.get(s.team.id) ?? []} favorite={s.team.id === prefs.favoriteTeamId}
                  onPress={() => router.push(`/team/${s.team.id}`)} />
              ))}
            </Card>
            <T v="caption" muted style={{ marginTop: space.md, paddingHorizontal: space.xs }}>{t('standings.legend')}</T>
            <UpdatedStamp updatedAt={standings.dataUpdatedAt} offline={standings.isError} />
          </Page>
        )}
    </View>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: space.md, paddingVertical: space.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: space.md, minHeight: touch + 12, borderBottomWidth: StyleSheet.hairlineWidth, borderRadius: radius.sm * 0 },
  pos: { width: 22, textAlign: 'center' },
  num: { width: COL - 6, textAlign: 'center' },
  pm: { width: 44, textAlign: 'right' },
});
