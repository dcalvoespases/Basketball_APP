import { useRouter } from 'expo-router';
import { Fragment, memo, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { useMatchesWithLive, useStandings } from '@/api/hooks';
import type { Match, Standing } from '@/api/types';
import { FormStrip, SegmentBar } from '@/components/Charts';
import { Icon } from '@/components/Icon';
import { LeadersView } from '@/components/Leaders';
import { MatchCard } from '@/components/MatchViews';
import { enter, Pane, PressableScale } from '@/components/motion';
import { Page, TabHeader, useRefresh } from '@/components/Screen';
import { Card, ErrorState, OfflineNotice, Section, Segmented, StandingsSkeleton, T, TeamLogo, TeamName } from '@/components/ui';
import { LEAGUE_RULES } from '@/config/leagueRules';
import { plusMinusColor, signed } from '@/lib/colors';
import { madridToday } from '@/lib/format';
import { seasonProgress } from '@/lib/insights';
import { teamForm } from '@/lib/matches';
import { standingZones, type RowZone } from '@/lib/zones';
import { usePrefs } from '@/state/prefs';
import { useTheme } from '@/theme';
import { space } from '@/theme/tokens';

type Mode = 'table' | 'leaders';

/** League table points: 2 a win, 1 a loss. */
const tablePoints = (s: Standing) => s.wins * LEAGUE_RULES.points.win + s.losses * LEAGUE_RULES.points.loss;
/** The Copa del Rey mark shows until the cup's final has been played. */
const copaOn = () => madridToday() <= LEAGUE_RULES.copa.lastDay;

function Row({ s, zone, form, favorite, copa, onPress }: { s: Standing; zone?: RowZone; form: ('W' | 'L')[]; favorite: boolean; copa: boolean; onPress: () => void }) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const pm = signed(s.plus_minus);
  const bar = zone?.relegation ? colors.negative : zone?.playoffs ? colors.accentFill : 'transparent';
  return (
    <PressableScale scaleTo={0.99} onPress={onPress} accessibilityRole="button"
      accessibilityLabel={t('standings.rowLabel', { pos: s.position, team: s.team.name, wins: s.wins, losses: s.losses, pm })}
      style={[styles.row, favorite && { backgroundColor: colors.accentSoft }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: GAP }}>
        <View style={[styles.zoneBar, { backgroundColor: bar }]} />
        <T v="label" num muted={!zone?.playoffs} numberOfLines={1} style={{ width: POS_W, textAlign: 'center' }}>{s.position}</T>
        <TeamLogo uri={s.team.logo} size={30} />
      </View>
      <View style={{ flex: 1, gap: 5 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <TeamName team={s.team} />
          {copa && zone?.copa ? <Icon name="trophy" size={13} color={colors.accent} /> : null}
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <FormStrip form={form} size={7} />
          {s.streak.type && s.streak.count ? <T v="tiny" muted num>{t(s.streak.type === 'W' ? 'common.win' : 'common.loss')}{s.streak.count}</T> : null}
        </View>
      </View>
      <View style={{ width: 56, alignItems: 'flex-end', gap: 4 }}>
        <T v="label" num><T v="label" num color={colors.plus}>{s.wins}</T>-<T v="label" num color={colors.minus}>{s.losses}</T></T>
        <T v="caption" num color={plusMinusColor(s.plus_minus, colors)}>{pm}</T>
      </View>
      <T v="heading" num style={{ width: 34, textAlign: 'right' }}>{tablePoints(s)}</T>
    </PressableScale>
  );
}

/** How many rounds of the season are played, right under the top strip: the total is the last round of the
 * calendar the backend sends (every competition's own data), never a number typed in here. */
function SeasonBar({ matches }: { matches: Match[] }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const p = seasonProgress(matches);
  if (!p.total) return null;
  return (
    <View style={{ marginTop: space.md, gap: 6, paddingHorizontal: space.xs }} accessible accessibilityLabel={t('insight.roundsOf', { done: p.done, total: p.total })}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
        <T v="caption" muted>{t('insight.season')}</T>
        <T v="caption" num muted>{t('insight.roundsOf', { done: p.done, total: p.total })}</T>
      </View>
      <SegmentBar parts={[{ value: p.done, color: colors.accentFill }, { value: p.total - p.done, color: colors.track }]} />
    </View>
  );
}

/** Thin labelled divider inside the table: where the playoff places end and the relegation places begin. */
function Cut({ label, color }: { label: string; color: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: space.lg, paddingVertical: 4 }} accessibilityRole="text">
      <View style={{ flex: 1, height: 1, backgroundColor: color, opacity: 0.6 }} />
      <T v="tiny" color={color}>{label}</T>
      <View style={{ width: 16, height: 1, backgroundColor: color, opacity: 0.6 }} />
    </View>
  );
}

function Legend() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const item = (swatch: React.ReactNode, label: string) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>{swatch}<T v="caption" muted>{label}</T></View>
  );
  return (
    <View style={{ marginTop: space.md, gap: space.sm, paddingHorizontal: space.xs }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.lg }}>
        {item(<View style={{ width: 4, height: 14, borderRadius: 2, backgroundColor: colors.accentFill }} />, `${t('standings.zonePlayoffs')} (1-${LEAGUE_RULES.playoffs.places})`)}
        {copaOn() ? item(<Icon name="trophy" size={13} color={colors.accent} />, t('standings.zoneCopa')) : null}
        {item(<View style={{ width: 4, height: 14, borderRadius: 2, backgroundColor: colors.negative }} />, t('standings.zoneRelegation'))}
        {item(<FormStrip form={['W', 'L']} size={7} />, t('standings.form'))}
      </View>
      {copaOn() ? <T v="caption" muted>{t('standings.copaNote', { host: LEAGUE_RULES.copa.hostName, n: LEAGUE_RULES.copa.places - 1, round: LEAGUE_RULES.copa.cutRound })}</T> : null}
      <T v="caption" muted>{t('standings.legend')}</T>
    </View>
  );
}

/** The league table card with its rows and legend. Memoized: switching to Leaders and back does not redraw it. */
const StandingsTable = memo(function StandingsTable({ data, forms, zones, favoriteId, offline }: {
  data: Standing[]; forms: Map<number, ('W' | 'L')[]>; zones: Map<number, RowZone>; favoriteId: number | null; offline: boolean;
}) {
  const { t } = useTranslation();
  const router = useRouter();
  const { colors } = useTheme();
  const n = data.length;
  return (
    <>
      <Card style={{ padding: 0, paddingVertical: space.sm }}>
        <View style={styles.head}>
          <T v="tiny" muted style={{ flex: 1, marginLeft: 3 + GAP + POS_W + GAP + 30 + GAP }}>{t('standings.team')}</T>
          <T v="tiny" muted style={{ width: 56, textAlign: 'right' }}>{`${t('standings.wins')}-${t('standings.losses')} · ${t('standings.plusMinus')}`}</T>
          <T v="tiny" muted style={{ width: 34, textAlign: 'right' }}>{t('standings.points')}</T>
        </View>
        {data.map((s, i) => (
          <Fragment key={s.team.id}>
            {i === n - LEAGUE_RULES.relegation.places ? <Cut label={t('standings.relegationLine')} color={colors.negative} /> : null}
            {i > 0 && i !== n - LEAGUE_RULES.relegation.places && i !== LEAGUE_RULES.playoffs.places
              ? <View style={[styles.line, { backgroundColor: colors.border }]} /> : null}
            <Animated.View entering={enter(i)}>
              <Row s={s} zone={zones.get(s.team.id)} form={forms.get(s.team.id) ?? []} favorite={s.team.id === favoriteId}
                copa={copaOn()} onPress={() => router.push(`/team/${s.team.id}`)} />
            </Animated.View>
            {i === LEAGUE_RULES.playoffs.places - 1 ? <Cut label={t('standings.playoffLine')} color={colors.accent} /> : null}
          </Fragment>
        ))}
      </Card>
      <Legend />
      <OfflineNotice offline={offline} />
    </>
  );
});

/** The strip of the next games at the top. Memoized for the same reason. */
const UpcomingStrip = memo(function UpcomingStrip({ games, favoriteId }: { games: Match[]; favoriteId: number | null }) {
  const { t } = useTranslation();
  if (!games.length) return null;
  return (
    <Section title={t('standings.nextMatches')} first>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm, paddingHorizontal: space.xs }} style={{ marginHorizontal: -space.xs }}>
        {games.map((m) => <MatchCard key={m.id} m={m} width={284} showDate highlightTeam={favoriteId} />)}
      </ScrollView>
    </Section>
  );
});

export default function StandingsScreen() {
  const { t } = useTranslation();
  const { prefs } = usePrefs();
  const [mode, setMode] = useState<Mode>('table');
  const standings = useStandings();
  const matches = useMatchesWithLive();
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
  const [leadersBuilt, setLeadersBuilt] = useState(false);
  useEffect(() => { const h = setTimeout(() => setLeadersBuilt(true), 700); return () => clearTimeout(h); }, []); // after the table has appeared

  return (
    <View style={{ flex: 1 }}>
      <TabHeader title={t('standings.title')} refresh={refresh} />
      <Page refresh={refresh} tight>
        <UpcomingStrip games={upcoming} favoriteId={prefs.favoriteTeamId} />
        <SeasonBar matches={matches.data ?? []} />
        <View style={{ height: space.lg }} />
        <Segmented<Mode> value={mode} onChange={setMode} options={[{ key: 'table', label: t('standings.table') }, { key: 'leaders', label: t('info.leaders') }]} />
        <View style={{ height: space.lg }} />
        {/* both views stay built: switching is a fade, not a rebuild (the Leaders view is built quietly just after the screen appears) */}
        <Pane show={mode === 'table'}>
        {standings.isPending ? <StandingsSkeleton />
          : !standings.data ? <ErrorState onRetry={() => standings.refetch()} />
          : <StandingsTable data={standings.data} forms={forms} zones={zones} favoriteId={prefs.favoriteTeamId} offline={standings.isError} />}
        </Pane>
        <Pane show={mode === 'leaders'} built={leadersBuilt}><LeadersView /></Pane>
      </Page>
    </View>
  );
}

// Place bar, position, logo and name sit at the same distance from each other, close to the left edge.
const ROW_LEFT = 6, ROW_RIGHT = 10, GAP = 6, POS_W = 20;
const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: GAP, paddingLeft: ROW_LEFT, paddingRight: ROW_RIGHT, paddingTop: space.xs, paddingBottom: space.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: GAP, paddingRight: ROW_RIGHT, paddingLeft: ROW_LEFT, minHeight: 64, paddingVertical: 6 },
  zoneBar: { width: 3, height: 28, borderRadius: 2 },
  line: { height: StyleSheet.hairlineWidth, marginLeft: ROW_LEFT + 3 + GAP + POS_W + GAP, marginRight: ROW_RIGHT, borderRadius: 1 },
});
