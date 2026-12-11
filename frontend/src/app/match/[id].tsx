import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, View } from 'react-native';

import { useMatch } from '@/api/hooks';
import type { BoxPlayer, BoxSide, BoxTotals, MatchDetail, TeamBrief } from '@/api/types';
import { MatchPreview, StatRows } from '@/components/MatchPreview';
import { useMatchStatus } from '@/components/MatchViews';
import { PressableScale } from '@/components/motion';
import { Page, RefreshButton, useRefresh } from '@/components/Screen';
import { SettingsButton } from '@/components/SettingsButton';
import { TeamLink } from '@/components/TeamLink';
import { Card, EmptyState, ErrorState, HomeAway, LiveDot, OfflineNotice, Section, Skeleton, T, TeamLogo } from '@/components/ui';
import { plusMinusColor, signed } from '@/lib/colors';
import { formatDate, shortName } from '@/lib/format';
import { useLang } from '@/state/prefs';
import { useTheme } from '@/theme';
import { radius, space } from '@/theme/tokens';

// Away on the left and home on the right everywhere on this screen, as in the header.

function TeamHead({ team, home }: { team: TeamBrief | null; home: boolean }) {
  return (
    <TeamLink team={team} style={{ flex: 1, alignItems: 'center', gap: space.xs }}>
      <TeamLogo uri={team?.logo} size={56} />
      <T v="label" numberOfLines={2} style={{ textAlign: 'center' }}>{team?.short_name ?? '—'}</T>
      <HomeAway home={home} />
    </TeamLink>
  );
}

function Scoreboard({ m }: { m: MatchDetail }) {
  const s = useMatchStatus()(m);
  const { t } = useTranslation();
  const { colors } = useTheme();
  const lang = useLang();
  const lead = (a: number | null, b: number | null) => (a != null && b != null && a > b ? colors.accent : colors.text);
  const before = m.state === 'scheduled' || m.state === 'unscheduled';
  return (
    <Card style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
      <TeamHead team={m.away.team} home={false} />
      {before ? (
        <View style={{ alignItems: 'center', gap: space.xs, minWidth: 128 }} accessible
          accessibilityLabel={`${t('preview.tipOff')} ${m.date ?? ''} ${m.time ?? ''}`}>
          <T v="tiny" muted style={{ textTransform: 'uppercase', letterSpacing: 0.6 }}>{t('preview.tipOff')}</T>
          <T v="display" num color={colors.accent}>{m.state === 'scheduled' && m.time ? m.time : '–'}</T>
          <T v="caption" muted style={{ textAlign: 'center' }}>
            {m.date ? formatDate(m.date, lang, { weekday: 'long', day: 'numeric', month: 'long' }) : t('common.tbc')}
          </T>
          {m.state === 'unscheduled' ? <T v="tiny" muted>{t('common.tbc')}</T> : null}
        </View>
      ) : (
      <View style={{ alignItems: 'center', gap: space.xs, minWidth: 128 }}>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: space.sm }}>
          <T v="display" num color={lead(m.away.score, m.home.score)}>{m.away.score ?? '–'}</T>
          <T v="title" muted>-</T>
          <T v="display" num color={lead(m.home.score, m.away.score)}>{m.home.score ?? '–'}</T>
        </View>
        {s.live ? <LiveDot label={t('info.live')} /> : null}
        <T v="caption" num color={s.color}>{s.label}</T>
      </View>
      )}
      <TeamHead team={m.home.team} home />
    </Card>
  );
}

function TeamStats({ away, home }: { away: BoxTotals; home: BoxTotals }) {
  const { t } = useTranslation();
  type Row = [string, string, string, number, number, boolean];
  const shots = (k: 'fg' | 'fg2' | 'fg3' | 'ft'): Row => [t(`live.${k}`), `${away[k][0]}/${away[k][1]}`, `${home[k][0]}/${home[k][1]}`, away[k][0], home[k][0], true];
  const count = (label: string, a: number, h: number, up = true): Row => [label, String(a), String(h), a, h, up];
  return (
    <StatRows rows={[
      shots('fg'), shots('fg2'), shots('fg3'), shots('ft'),
      count(t('live.reb'), away.rebounds, home.rebounds), count(t('live.stl'), away.steals, home.steals),
      count(t('live.blk'), away.blocks, home.blocks), count(t('live.fouls'), away.fouls, home.fouls, false),
      count(t('live.to'), away.turnovers, home.turnovers, false),
    ]} />
  );
}

const played = (p: BoxPlayer) => !!p.minutes && !/^0?0:00$/.test(p.minutes);
const NAME_W = 124;
const ROW_H = 38;

/** Finished game: one team's players who played, a fixed name column and the stats scrolling sideways. */
function BoxTable({ side, team }: { side: BoxSide; team: TeamBrief | null }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const lang = useLang();
  const list = [...side.on_court, ...side.bench].filter(played);
  const ma = (v?: [number, number]) => (v ? `${v[0]}/${v[1]}` : '–'); // data saved by an older server may lack it
  const cols: [string, number, (p: BoxPlayer) => string, ((p: BoxPlayer) => string | undefined)?][] = [
    [t('stat.min'), 46, (p) => p.minutes ?? ''], [t('stat.pts'), 38, (p) => String(p.points)],
    [t('stat.reb'), 38, (p) => String(p.rebounds)], [t('stat.ast'), 38, (p) => String(p.assists)],
    [t('stat.stl'), 38, (p) => String(p.steals ?? '–')], [t('stat.blk'), 38, (p) => String(p.blocks ?? '–')],
    [t('stat.to'), 38, (p) => String(p.turnovers ?? '–')], [t('live.pf'), 38, (p) => String(p.fouls)],
    [t('live.t2'), 46, (p) => ma(p.fg2)], [t('live.t3'), 46, (p) => ma(p.fg3)], [t('live.t1'), 46, (p) => ma(p.ft)],
    [t('stat.pm'), 42, (p) => signed(p.plus_minus, lang), (p) => plusMinusColor(p.plus_minus, colors)],
    [t('stat.val'), 40, (p) => String(p.rating ?? 0)],
  ];
  const line = { height: ROW_H, alignItems: 'center' as const, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border };
  return (
    <Card style={{ paddingHorizontal: space.md, paddingVertical: space.sm }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingBottom: space.sm }}>
        <TeamLogo uri={team?.logo} size={22} />
        <T v="label" numberOfLines={1} style={{ flex: 1 }}>{team?.short_name ?? '—'}</T>
        {side.coach ? <T v="tiny" muted numberOfLines={1} style={{ flexShrink: 1 }}>{side.coach}</T> : null}
      </View>
      <View style={{ flexDirection: 'row' }}>
        <View style={{ width: NAME_W }}>
          <View style={{ height: 24 }} />
          {list.map((p) => (
            <PressableScale key={p.player_id} scaleTo={0.98} accessibilityRole="link" accessibilityLabel={p.name ?? ''}
              onPress={() => router.push(`/player/${p.player_id}`)} style={[line, { flexDirection: 'row', gap: 6 }]}>
              <T v="tiny" num muted style={{ width: 20, textAlign: 'right' }}>{p.number ?? '–'}</T>
              <T v="caption" numberOfLines={1} style={{ flex: 1, fontWeight: p.started ? '700' : '500' }}>{shortName(p.name ?? '—')}</T>
            </PressableScale>
          ))}
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flex: 1 }}>
          <View>
            <View style={{ flexDirection: 'row', height: 24, alignItems: 'center' }}>
              {cols.map(([label, w]) => <T key={label} v="tiny" muted style={{ width: w, textAlign: 'center' }}>{label}</T>)}
            </View>
            {list.map((p) => (
              <View key={p.player_id} style={[line, { flexDirection: 'row' }]}>
                {cols.map(([label, w, value, color]) => (
                  <T key={label} v="caption" num color={color?.(p)} style={{ width: w, textAlign: 'center' }}>{value(p)}</T>
                ))}
              </View>
            ))}
          </View>
        </ScrollView>
      </View>
      <T v="tiny" muted style={{ paddingTop: space.sm }}>{t('live.startersHint')}</T>
    </Card>
  );
}

function PlayerLine({ p, dim, note }: { p: { player_id: number; name: string | null; number: string | null }; dim?: boolean; note?: string }) {
  const router = useRouter();
  const { colors } = useTheme();
  return (
    <PressableScale scaleTo={0.98} accessibilityRole="link" accessibilityLabel={p.name ?? ''} onPress={() => router.push(`/player/${p.player_id}`)}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 36, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border }}>
      <T v="tiny" num muted style={{ width: 20, textAlign: 'right' }}>{p.number ?? '–'}</T>
      <T v="caption" numberOfLines={1} muted={dim} style={{ flex: 1 }}>{shortName(p.name ?? '—')}</T>
      {note ? <T v="tiny" num color={dim ? colors.textMuted : colors.text}>{note}</T> : null}
    </PressableScale>
  );
}

/** One team's column: the five on court, then the rest of the dressed players, then the ones not dressed. */
function Column({ side, team }: { side: BoxSide; team: TeamBrief | null }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const pts = (p: BoxPlayer) => `${p.points}`;
  const head = (text: string) => <T v="tiny" muted style={{ marginTop: space.md, marginBottom: 2, textTransform: 'uppercase', letterSpacing: 0.6 }}>{text}</T>;
  return (
    <View style={{ flex: 1 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingTop: space.md }}>
        <TeamLogo uri={team?.logo} size={22} />
        <T v="label" numberOfLines={1} style={{ flex: 1 }}>{team?.short_name ?? '—'}</T>
        <T v="tiny" muted>{t('live.pts')}</T>
      </View>
      {side.on_court.length ? <>
        {head(t('live.onCourt'))}
        <View style={{ backgroundColor: colors.accentSoft, borderRadius: radius.sm, paddingHorizontal: 4 }}>
          {side.on_court.map((p) => <PlayerLine key={p.player_id} p={p} note={pts(p)} />)}
        </View>
      </> : null}
      {head(side.on_court.length ? t('live.bench') : t('live.players'))}
      {side.bench.map((p) => <PlayerLine key={p.player_id} p={p} note={pts(p)} dim={side.on_court.length > 0 && !p.minutes} />)}
      {side.not_playing.length ? <>
        {head(t('live.notPlaying'))}
        {side.not_playing.map((p) => <PlayerLine key={p.player_id} p={p} dim note={p.status?.state === 'injured' ? t('live.injured') : undefined} />)}
      </> : null}
    </View>
  );
}

/** One game. Before it: kick-off time and a preview. Live: team stats and who is on court for each side.
 * Finished: final score, team stats and every player's line. */
export default function MatchScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation();
  const { colors } = useTheme();
  const q = useMatch(Number(id));
  const refresh = useRefresh([q.refetch]);
  const m = q.data;
  const title = m ? t('common.roundShort', { n: m.round }) : '';
  const header = <Stack.Screen options={{ title, headerRight: () => <View style={{ flexDirection: 'row', alignItems: 'center' }}><RefreshButton refresh={refresh} /><SettingsButton /></View> }} />;
  if (q.isPending) return <>{header}<Page refresh={refresh}><Skeleton height={150} /><Skeleton height={320} /></Page></>;
  if (!m) return <>{header}<Page refresh={refresh}><ErrorState onRetry={() => q.refetch()} /></Page></>;
  const b = m.boxscore;
  const before = m.state === 'scheduled' || m.state === 'unscheduled';
  return (
    <>
      {header}
      <Page refresh={refresh}>
        <Scoreboard m={m} />
        {before ? <MatchPreview m={m} /> : !b ? <EmptyState text={t(m.state === 'live' ? 'live.pending' : 'live.finalPending')} /> : <>
          <Section title={t('live.teamStats')}><TeamStats away={b.away.totals} home={b.home.totals} /></Section>
          {m.state === 'finished' ? (
            <Section title={t('live.boxScore')}>
              <View style={{ gap: space.md }}>
                <BoxTable side={b.away} team={m.away.team} />
                <BoxTable side={b.home} team={m.home.team} />
              </View>
            </Section>
          ) : <Section title={t('live.players')}>
            <Card style={{ paddingTop: 0 }}>
              <View style={{ flexDirection: 'row', gap: space.md }}>
                <Column side={b.away} team={m.away.team} />
                <View style={{ width: StyleSheet.hairlineWidth, backgroundColor: colors.border }} />
                <Column side={b.home} team={m.home.team} />
              </View>
            </Card>
          </Section>}
        </>}
        <OfflineNotice offline={q.isError} />
      </Page>
    </>
  );
}
