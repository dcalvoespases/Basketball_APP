import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useMatch } from '@/api/hooks';
import type { BoxPlayer, BoxSide, BoxTotals, MatchDetail, TeamBrief } from '@/api/types';
import { useMatchStatus } from '@/components/MatchViews';
import { PressableScale } from '@/components/motion';
import { Page, RefreshButton, useRefresh } from '@/components/Screen';
import { SettingsButton } from '@/components/SettingsButton';
import { TeamLink } from '@/components/TeamLink';
import { Card, EmptyState, ErrorState, HomeAway, LiveDot, OfflineNotice, Section, Skeleton, T, TeamLogo } from '@/components/ui';
import { shortName } from '@/lib/format';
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
  const lead = (a: number | null, b: number | null) => (a != null && b != null && a > b ? colors.accent : colors.text);
  return (
    <Card style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
      <TeamHead team={m.away.team} home={false} />
      <View style={{ alignItems: 'center', gap: space.xs, minWidth: 128 }}>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: space.sm }}>
          <T v="display" num color={lead(m.away.score, m.home.score)}>{m.away.score ?? '–'}</T>
          <T v="title" muted>-</T>
          <T v="display" num color={lead(m.home.score, m.away.score)}>{m.home.score ?? '–'}</T>
        </View>
        {s.live ? <LiveDot label={t('info.live')} /> : null}
        <T v="caption" num color={s.color}>{s.label}</T>
      </View>
      <TeamHead team={m.home.team} home />
    </Card>
  );
}

/** Away value, label, home value; the better side of each row in bold. */
function StatRow({ label, away, home, better, last }: { label: string; away: string; home: string; better: 'away' | 'home' | null; last: boolean }) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 40, borderBottomWidth: last ? 0 : StyleSheet.hairlineWidth, borderBottomColor: colors.border }}>
      <T v="label" num color={better === 'away' ? colors.text : colors.textMuted} style={{ flex: 1, fontWeight: better === 'away' ? '700' : '500' }}>{away}</T>
      <T v="caption" muted style={{ flex: 1.4, textAlign: 'center' }}>{label}</T>
      <T v="label" num color={better === 'home' ? colors.text : colors.textMuted} style={{ flex: 1, textAlign: 'right', fontWeight: better === 'home' ? '700' : '500' }}>{home}</T>
    </View>
  );
}

function TeamStats({ away, home }: { away: BoxTotals; home: BoxTotals }) {
  const { t } = useTranslation();
  const shots = (k: 'fg' | 'fg2' | 'fg3' | 'ft') => [t(`live.${k}`), `${away[k][0]}/${away[k][1]}`, `${home[k][0]}/${home[k][1]}`, away[k][0], home[k][0], false] as const;
  const count = (label: string, a: number, h: number, lowerIsBetter = false) => [label, String(a), String(h), lowerIsBetter ? -a : a, lowerIsBetter ? -h : h, true] as const;
  const rows = [
    shots('fg'), shots('fg2'), shots('fg3'), shots('ft'),
    count(t('live.reb'), away.rebounds, home.rebounds), count(t('live.stl'), away.steals, home.steals),
    count(t('live.blk'), away.blocks, home.blocks), count(t('live.fouls'), away.fouls, home.fouls, true),
    count(t('live.to'), away.turnovers, home.turnovers, true),
  ];
  return (
    <Card style={{ paddingVertical: space.xs }}>
      {rows.map(([label, a, h, av, hv], i) => (
        <StatRow key={label} label={label} away={a} home={h} better={av === hv ? null : av > hv ? 'away' : 'home'} last={i === rows.length - 1} />
      ))}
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

/** A live (or just finished) game: scoreboard, team stats, then both rosters side by side. */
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
  return (
    <>
      {header}
      <Page refresh={refresh}>
        <Scoreboard m={m} />
        {!b ? <EmptyState text={t('live.pending')} /> : <>
          <Section title={t('live.teamStats')}><TeamStats away={b.away.totals} home={b.home.totals} /></Section>
          <Section title={t('live.players')}>
            <Card style={{ paddingTop: 0 }}>
              <View style={{ flexDirection: 'row', gap: space.md }}>
                <Column side={b.away} team={m.away.team} />
                <View style={{ width: StyleSheet.hairlineWidth, backgroundColor: colors.border }} />
                <Column side={b.home} team={m.home.team} />
              </View>
            </Card>
          </Section>
        </>}
        <OfflineNotice offline={q.isError} />
      </Page>
    </>
  );
}
