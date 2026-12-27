import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, View } from 'react-native';

import { useMatch } from '@/api/hooks';
import type { BoxPlayer, BoxSide, BoxTotals, MatchDetail, TeamBrief } from '@/api/types';
import { AttendButton } from '@/components/AttendButton';
import { MatchPreview, StatRows } from '@/components/MatchPreview';
import { useMatchStatus } from '@/components/MatchViews';
import { Icon } from '@/components/Icon';
import { LiveCourt } from '@/components/LiveCourt';
import { PressableScale, Swap } from '@/components/motion';
import { Frame, Page, RefreshButton, useRefresh } from '@/components/Screen';
import { TeamLink } from '@/components/TeamLink';
import { Card, EmptyState, ErrorState, LiveDot, OfflineNotice, PlayerTag, Section, Skeleton, T, TeamLogo, TeamName } from '@/components/ui';
import { plusMinusColor, scoreColors, signed } from '@/lib/colors';
import { formatDate } from '@/lib/format';
import { useLang, usePrefs } from '@/state/prefs';
import { useTheme } from '@/theme';
import { radius, space, touch } from '@/theme/tokens';

// Home on the left and away on the right everywhere on this screen; the order tells which is which.

function TeamHead({ team }: { team: TeamBrief | null }) {
  return (
    <TeamLink team={team} style={{ flex: 1, alignItems: 'center', gap: space.xs }}>
      <TeamLogo uri={team?.logo} size={56} />
      <TeamName team={team} lines={2} center />
    </TeamLink>
  );
}

function Scoreboard({ m }: { m: MatchDetail }) {
  const s = useMatchStatus()(m);
  const { t } = useTranslation();
  const { colors } = useTheme();
  const lang = useLang();
  const [hc, ac] = scoreColors(m.home.score, m.away.score, colors);
  const before = m.state === 'scheduled' || m.state === 'unscheduled';
  return (
    <Card style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
      <TeamHead team={m.home.team} />
      {before ? (
        <View style={{ alignItems: 'center', gap: space.xs, minWidth: 128 }} accessible
          accessibilityLabel={`${t('preview.tipOff')} ${m.date ?? ''} ${m.time ?? ''}`}>
          <T v="tiny" muted>{t('preview.tipOff')}</T>
          <T v="display" num color={colors.accent}>{m.state === 'scheduled' && m.time ? m.time : '–'}</T>
          <T v="caption" muted style={{ textAlign: 'center' }}>
            {m.date ? formatDate(m.date, lang, { weekday: 'long', day: 'numeric', month: 'long' }) : t('common.tbc')}
          </T>
          {m.state === 'unscheduled' ? <T v="tiny" muted>{t('common.tbc')}</T> : null}
        </View>
      ) : (
      <View style={{ alignItems: 'center', gap: space.xs, minWidth: 128 }}>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: space.sm }}>
          <T v="display" num color={hc}>{m.home.score ?? '–'}</T>
          <T v="title" muted>-</T>
          <T v="display" num color={ac}>{m.away.score ?? '–'}</T>
        </View>
        {s.live ? <LiveDot label={t('info.live')} /> : null}
        <T v="caption" num color={s.color}>{s.label}</T>
      </View>
      )}
      <TeamHead team={m.away.team} />
    </Card>
  );
}

/** Opens the live view for a phone held on its side. */
function LandscapeButton({ id }: { id: number }) {
  const router = useRouter();
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <PressableScale accessibilityRole="button" onPress={() => router.push(`/landscape/${id}`)}
      style={{ alignSelf: 'center', marginTop: space.md, minHeight: touch, paddingHorizontal: space.lg, flexDirection: 'row', alignItems: 'center', gap: space.sm,
        borderRadius: radius.pill, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border, backgroundColor: colors.surface }}>
      <Icon name="landscape" size={20} color={colors.accent} />
      <T v="label">{t('live.landscape')}</T>
    </PressableScale>
  );
}

/** Team totals side by side, home on the left. */
function TeamStats({ home, away }: { home: BoxTotals; away: BoxTotals }) {
  const { t } = useTranslation();
  type Row = [string, string, string, number, number, boolean];
  const shots = (k: 'fg' | 'fg2' | 'fg3' | 'ft'): Row => [t(`live.${k}`), `${home[k][0]}/${home[k][1]}`, `${away[k][0]}/${away[k][1]}`, home[k][0], away[k][0], true];
  const count = (label: string, l: number, r: number, up = true): Row => [label, String(l), String(r), l, r, up];
  return (
    <StatRows rows={[
      shots('fg'), shots('fg2'), shots('fg3'), shots('ft'),
      count(t('live.reb'), home.rebounds, away.rebounds), count(t('live.stl'), home.steals, away.steals),
      count(t('live.blk'), home.blocks, away.blocks), count(t('live.fouls'), home.fouls, away.fouls, false),
      count(t('live.to'), home.turnovers, away.turnovers, false),
    ]} />
  );
}

const played = (p: BoxPlayer) => !!p.minutes && !/^0?0:00$/.test(p.minutes);
const NAME_W = 140;
const ROW_H = 34;

/** Finished game: one team's players who played, a fixed name column and the stats scrolling sideways. */
/** `live`: the players on court are marked in orange and a player with five fouls (out of the game) in red. */
function BoxTable({ side, team, live }: { side: BoxSide; team: TeamBrief | null; live?: boolean }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const lang = useLang();
  const list = [...side.on_court, ...side.bench].filter(played);
  const ma = (v?: [number, number]) => (v ? `${v[0]}/${v[1]}` : '–'); // data saved by an older server may lack it
  const cols: [string, number, (p: BoxPlayer) => string, ((p: BoxPlayer) => string | undefined)?][] = [
    [t('stat.min'), 42, (p) => p.minutes ?? ''], [t('stat.pts'), 32, (p) => String(p.points)],
    [t('stat.reb'), 32, (p) => String(p.rebounds)], [t('stat.ast'), 32, (p) => String(p.assists)],
    [t('stat.stl'), 32, (p) => String(p.steals ?? '–')], [t('stat.blk'), 32, (p) => String(p.blocks ?? '–')],
    [t('stat.to'), 32, (p) => String(p.turnovers ?? '–')], [t('live.pf'), 32, (p) => String(p.fouls)],
    [t('live.t2'), 42, (p) => ma(p.fg2)], [t('live.t3'), 42, (p) => ma(p.fg3)], [t('live.t1'), 42, (p) => ma(p.ft)],
    [t('stat.pm'), 38, (p) => signed(p.plus_minus, lang), (p) => plusMinusColor(p.plus_minus, colors)],
    [t('stat.val'), 40, (p) => String(p.rating ?? 0)],
  ];
  const line = { height: ROW_H, alignItems: 'center' as const, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border };
  const tone = (p: BoxPlayer) => (!live ? null : p.fouls >= 5 ? 'out' : p.on_court ? 'court' : null);
  // a row tinted orange for a player on court, red for one with five fouls (out of the game); chosen over an outline, a ring
  // on the picture and a side bar because the whole row reads at a glance
  const mark = (p: BoxPlayer) => { const k = tone(p); return k ? { backgroundColor: k === 'out' ? colors.negativeBg : colors.accentSoft } : null; };
  return (
    <Card style={{ paddingHorizontal: space.md, paddingVertical: space.sm }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingBottom: space.sm }}>
        <TeamLogo uri={team?.logo} size={22} />
        <View style={{ flex: 1, flexDirection: 'row' }}><TeamName team={team} /></View>
        {side.coach ? <T v="tiny" muted numberOfLines={1} style={{ flexShrink: 1 }}>{side.coach}</T> : null}
      </View>
      <View style={{ flexDirection: 'row' }}>
        <View style={{ width: NAME_W }}>
          <View style={{ height: 24 }} />
          {list.map((p) => (
            <PressableScale key={p.player_id} scaleTo={0.98} accessibilityRole="link" accessibilityLabel={p.name ?? ''}
              onPress={() => router.push(`/player/${p.player_id}`)} style={[line, { flexDirection: 'row' }, mark(p)]}>
              <PlayerTag name={p.name} number={p.number} photo={p.photo} size={24} bold={p.started} />
            </PressableScale>
          ))}
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flex: 1 }}>
          <View>
            <View style={{ flexDirection: 'row', height: 24, alignItems: 'center' }}>
              {cols.map(([label, w]) => <T key={label} v="tiny" muted style={{ width: w, textAlign: 'center' }}>{label}</T>)}
            </View>
            {list.map((p) => (
              <View key={p.player_id} style={[line, { flexDirection: 'row' }, mark(p)]}>
                {cols.map(([label, w, value, color]) => (
                  <T key={label} v="caption" num color={color?.(p)} style={{ width: w, textAlign: 'center', fontSize: 12 }}>{value(p)}</T>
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

/** One game. Before it: kick-off time and a preview. Live: team stats and who is on court for each side.
 * Finished: final score, team stats and every player's line. */
export default function MatchScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation();
  const q = useMatch(Number(id));
  const { prefs } = usePrefs();
  const refresh = useRefresh([q.refetch]);
  const m = q.data;
  const title = m ? t('common.roundShort', { n: m.round }) : '';
  const header = <Stack.Screen options={{ title, headerRight: () => <RefreshButton refresh={refresh} /> }} />;
  if (q.isPending) return <Frame>{header}<Page refresh={refresh}><Skeleton height={150} /><Skeleton height={320} /></Page></Frame>;
  if (!m) return <Frame>{header}<Page refresh={refresh}><ErrorState onRetry={() => q.refetch()} /></Page></Frame>;
  const b = m.boxscore;
  const before = m.state === 'scheduled' || m.state === 'unscheduled';
  return (
    <Frame>
      {header}
      <Page refresh={refresh}>
        {/* fades in over the placeholder instead of popping */}
        <Swap k="ready">
        <Scoreboard m={m} />
        {m.state === 'live' ? <LandscapeButton id={m.id} /> : null}
        {/* once it has started, only a game already marked shows the mark, so it can still be taken off */}
        {!before && prefs.attending.includes(m.id) ? <AttendButton id={m.id} /> : null}
        {before ? <MatchPreview m={m} /> : !b ? <EmptyState text={t(m.state === 'live' ? 'live.pending' : 'live.finalPending')} /> : <>
          <Section title={t('live.teamStats')}><TeamStats home={b.home.totals} away={b.away.totals} /></Section>
          {m.state === 'finished' ? (
            <Section title={t('live.boxScore')}>
              <View style={{ gap: space.md }}>
                <BoxTable side={b.home} team={m.home.team} />
                <BoxTable side={b.away} team={m.away.team} />
              </View>
            </Section>
          ) : <Section title={t('live.players')}>
            <View style={{ gap: space.md }}>
              {b.home.on_court.length ? <LiveCourt side={b.home} team={m.home.team} /> : null}
              <BoxTable side={b.home} team={m.home.team} live />
              {b.away.on_court.length ? <LiveCourt side={b.away} team={m.away.team} /> : null}
              <BoxTable side={b.away} team={m.away.team} live />
            </View>
          </Section>}
        </>}
        <OfflineNotice offline={q.isError} />
        </Swap>
      </Page>
    </Frame>
  );
}
