import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { usePlayer, usePlayerGames, usePlayerNews } from '@/api/hooks';
import type { GameRow, Player, Stats } from '@/api/types';
import { Court, CourtLegend } from '@/components/Court';
import { Fold } from '@/components/Fold';
import { Half, Hero, Line } from '@/components/Half';
import { NewsRow } from '@/components/NewsViews';
import { Heading, Pair, Row } from '@/components/Row';
import { Frame, Page, TopBar, useRefresh } from '@/components/Screen';
import { Backend, EmptyState, ErrorState, OfflineNotice, openLink, Skeleton, T, TeamLogo } from '@/components/ui';
import { Words } from '@/components/Words';
import { plusMinusColor, signed } from '@/lib/colors';
import { ageFromBirth, formatBirthDate, formatDayMonth, formatNumber, keepScores } from '@/lib/format';
import { fg2Pct } from '@/lib/stats';
import { useLang } from '@/state/prefs';
import { useTheme } from '@/theme';
import { SIDE, space, touch } from '@/theme/tokens';

type ShotKind = 'pct' | 'vol' | 'every';
type Col = 'points' | 'rebounds' | 'assists' | 'minutes' | 'plus_minus';
const COLS: { key: Col; label: string }[] = [
  { key: 'points', label: 'info.leadersPoints' }, { key: 'rebounds', label: 'info.leadersRebounds' },
  { key: 'assists', label: 'info.leadersAssists' }, { key: 'minutes', label: 'statLong.min' }, { key: 'plus_minus', label: 'info.leadersPlusMinus' },
];

/** The three numbers of the season, side by side. */
function Three({ s }: { s: Stats }) {
  const { t } = useTranslation();
  const lang = useLang();
  const cell = (label: string, v: number | null | undefined) => (
    <View accessible accessibilityLabel={`${label} ${formatNumber(v ?? 0, lang, 1)}`} style={{ flex: 1, alignItems: 'center' }}>
      <T v="score" num style={{ fontSize: 34, lineHeight: 42 }}>{formatNumber(v ?? 0, lang, 1)}</T>
      <T v="caption" muted>{label}</T>
    </View>
  );
  return (
    <View style={{ flexDirection: 'row', paddingHorizontal: SIDE, marginTop: space.lg }}>
      {cell(t('info.leadersPoints'), s.points)}{cell(t('info.leadersRebounds'), s.rebounds)}{cell(t('info.leadersAssists'), s.assists)}
    </View>
  );
}

function PlusMinus({ p }: { p: Player }) {
  const { t } = useTranslation();
  const lang = useLang();
  const { colors } = useTheme();
  if (typeof p.plus_minus === 'string') return <Pair label={t('player.plusMinus')} value={<Backend value={p.plus_minus} v="label" />} />;
  const v = p.plus_minus.per_game;
  return (
    <>
      <Pair label={t('player.plusMinus')} value={<T v="label" num color={plusMinusColor(v, colors)}>{v == null ? '–' : signed(v, lang)}</T>} />
      {p.plus_minus.total != null ? <Pair label={t('player.plusMinusSeason')} value={<T v="label" num color={plusMinusColor(p.plus_minus.total, colors)}>{signed(p.plus_minus.total, lang)}</T>} /> : null}
    </>
  );
}

function Averages({ p }: { p: Player }) {
  const { t } = useTranslation();
  const lang = useLang();
  const s = p.season.averages ?? {};
  const n1 = (v: number | null | undefined) => formatNumber(v ?? 0, lang, 1);
  const pct = (v: number | null | undefined) => `${n1(v)}%`;
  return (
    <>
      <Pair label={t('statLong.min')} value={s.minutes ?? '0:00'} />
      <Pair label={t('statLong.gp')} value={String(s.games ?? 0)} />
      <Pair label={t('statLong.stl')} value={n1(s.steals)} />
      <Pair label={t('statLong.blk')} value={n1(s.blocks)} />
      <Pair label={t('statLong.val')} value={n1(s.valuation)} />
      <Pair label={t('statLong.fg2')} value={pct(s.fg2_pct ?? fg2Pct(s))} />
      <Pair label={t('statLong.fg3')} value={pct(s.fg3_pct)} />
      <Pair label={t('statLong.ft')} value={pct(s.ft_pct)} />
      <PlusMinus p={p} />
    </>
  );
}

/** The court coloured by zone, the words that say how, and the zones as plain rows. */
function Shots({ p }: { p: Player }) {
  const { t } = useTranslation();
  const lang = useLang();
  const [how, setHow] = useState<ShotKind>('pct');
  const [zone, setZone] = useState<string | null>(null);
  const z = p.hot_zones;
  const selected = useMemo(() => z.zones.find((x) => x.zone === zone) ?? null, [z, zone]);
  if (!z.total_shots) return <T muted>{t('common.noData')}</T>;
  const list = z.zones.filter((x) => x.attempts > 0).sort((a, b) => b.attempts - a.attempts);
  return (
    <View>
      <View style={{ marginHorizontal: -SIDE }}>
        <Words<ShotKind> value={how} onChange={setHow} options={[{ key: 'pct', label: t('player.shotPct') }, { key: 'vol', label: t('player.modeVolume') }, { key: 'every', label: t('player.shotEvery') }]} />
      </View>
      <Court zones={z.zones} shots={z.shots} mode={how === 'vol' ? 'volume' : 'fg'} showShots={how === 'every'} selected={zone} onSelect={(k) => setZone((cur) => (cur === k ? null : k))} />
      <View style={{ marginTop: space.sm }}><CourtLegend mode={how === 'vol' ? 'volume' : 'fg'} maxAttempts={Math.max(0, ...z.zones.map((x) => x.attempts))} /></View>
      <T v="body" style={{ textAlign: 'center', minHeight: 20, marginTop: space.sm }} muted={!selected} accessibilityLiveRegion="polite">
        {selected ? (selected.attempts ? t('player.zoneDetail', { zone: selected.label, made: selected.made, att: selected.attempts, pct: selected.pct == null ? '–' : `${formatNumber(selected.pct, lang, 1)}%` })
          : t('player.zoneEmpty', { zone: selected.label })) : t('player.zonesHint')}
      </T>
      <View style={{ marginTop: space.sm }}>
        {list.map((x) => <Pair key={x.zone} dense label={x.label} value={`${x.made}/${x.attempts}`} small={x.pct == null ? undefined : `${formatNumber(x.pct, lang)}%`} />)}
      </View>
    </View>
  );
}

function About({ p }: { p: Player }) {
  const { t } = useTranslation();
  const lang = useLang();
  const { colors } = useTheme();
  const bio = p.bio;
  const s = p.status;
  const age = ageFromBirth(bio?.birth_date);
  const bad = s.state === 'injured';
  return (
    <View style={{ gap: 2 }}>
      {p.photo ? <Image source={{ uri: p.photo_transparent ?? p.photo }} style={{ width: 96, height: 96, borderRadius: 48, backgroundColor: colors.soft, alignSelf: 'center', marginBottom: space.sm }}
        contentFit="cover" contentPosition="top" transition={200} accessibilityLabel={p.name} /> : null}
      {bio?.height_m ? <Pair label={t('player.bio.height')} value={`${bio.height_m} m`} /> : null}
      {bio?.birth_date ? <Pair label={t('player.bio.born')} value={formatBirthDate(bio.birth_date, lang)} small={age != null ? t('player.age', { n: age }) : undefined} /> : null}
      {bio?.nationality ? <Pair label={t('player.bio.nationality')} value={bio.nationality} /> : null}
      <Pair label={t('player.status')} value={<T v="label" color={bad ? colors.loss : colors.win}>{s.label}</T>} />
      {bad && s.reason ? <Pair label={t('player.reason')} value={s.reason} /> : null}
      {bad && s.details ? <Pair label={t('player.details')} value={<Backend value={s.details} v="label" />} /> : null}
      {bad && s.source_url ? (
        <Pressable accessibilityRole="link" onPress={() => openLink(s.source_url!)} style={({ pressed }) => ({ minHeight: touch, justifyContent: 'center', opacity: pressed ? 0.55 : 1 })}>
          <T v="label" style={{ textDecorationLine: 'underline' }}>{t('player.source', { name: s.source ?? '' })}</T>
        </Pressable>
      ) : null}
    </View>
  );
}

export default function PlayerScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const pid = Number(id);
  const { t } = useTranslation();
  const lang = useLang();
  const router = useRouter();
  const { colors } = useTheme();
  const q = usePlayer(pid);
  const [allGames, setAllGames] = useState(false);
  const [col, setCol] = useState<Col>('points');
  const news = usePlayerNews(pid);
  const games = usePlayerGames(pid, allGames);
  const refresh = useRefresh([q.refetch, news.refetch, () => (allGames ? games.refetch() : Promise.resolve())]);
  const p = q.data;

  const top = <TopBar />;
  if (q.isPending) return <Frame>{top}<Page flush bar={false} refresh={refresh}><View style={{ backgroundColor: colors.up, alignItems: 'center', paddingTop: 16, paddingBottom: 54 }}><Skeleton height={44} width={150} /></View></Page></Frame>;
  if (!p) return <Frame>{top}<Page flush bar={false} refresh={refresh}><ErrorState onRetry={() => q.refetch()} /></Page></Frame>;
  const avg = p.season.averages ?? {};
  const bad = p.status.state === 'injured';
  const list: GameRow[] = allGames && games.data ? games.data : p.last5;
  const value = (g: GameRow) => {
    const v = g[col];
    if (v == null) return '–';
    return typeof v === 'number' && col === 'plus_minus' ? <T v="label" num color={plusMinusColor(v, colors)}>{signed(v, lang)}</T> : String(v);
  };
  const where = [p.position.label, p.team?.name].filter(Boolean).join(', ');
  return (
    <Frame>
      {top}
      <Page flush bar={false} refresh={refresh} updated={q.dataUpdatedAt}>
        <Half>
          {bad ? <T v="caption" color={colors.loss} style={{ textAlign: 'center' }}>{p.status.label}</T> : null}
          <Hero name={p.name} label={p.team ? (
            <Pressable accessibilityRole="link" accessibilityLabel={p.team.name} onPress={() => router.push(`/team/${p.team!.id}`)} hitSlop={6}
              style={({ pressed }) => ({ minHeight: touch - 12, justifyContent: 'center', flexDirection: 'row', alignItems: 'center', gap: 8, opacity: pressed ? 0.55 : 1 })}>
              <TeamLogo uri={p.team.logo} size={20} />
              <T muted style={{ textDecorationLine: 'underline' }}>{where}</T>
            </Pressable>
          ) : where} />
        </Half>
        <Line circle={<T v="title" num>{p.number ?? '–'}</T>} />
        <Three s={avg} />
        <View style={{ marginTop: space.lg }}>
          <Fold title={t('player.allAverages')}><Averages p={p} /></Fold>
          <Fold title={t('player.shotsIn')}><Shots p={p} /></Fold>
          <Fold title={t('player.about')}><About p={p} /></Fold>
          {news.data?.length ? (
            <Fold title={t('player.tabNews')} plain>{news.data.slice(0, 6).map((n) => <NewsRow key={n.id} n={n} />)}</Fold>
          ) : null}
        </View>

        <Heading>{allGames ? t('player.games') : t('player.last5')}</Heading>
        {p.last5.length ? (
          <>
            <Words<Col> value={col} onChange={setCol} options={COLS.map((c) => ({ key: c.key, label: t(c.label) }))} />
            {list.map((g, i) => (
              <Row key={g.match_id} i={i} name={g.opponent?.short_name ?? '–'} badge={<TeamLogo uri={g.opponent?.logo} size={28} />}
                small={<T v="caption" muted>{g.result ? <T v="caption" color={g.result === 'W' ? colors.win : colors.loss}>{t(g.result === 'W' ? 'common.win' : 'common.loss')}</T> : null}{keepScores(`${g.result ? ` ${g.score.team}-${g.score.opponent}, ` : ''}${formatDayMonth(g.date)}, ${t(g.is_home ? 'common.home' : 'common.away').toLowerCase()}`)}</T>}
                value={value(g)} valueKey={col} onPress={() => router.push(`/match/${g.match_id}`)} label={g.opponent?.name ?? ''} />
            ))}
            {p.last5.length > 4 || allGames ? <Row name={t(allGames ? 'common.showLess' : 'common.viewAll')} onPress={() => setAllGames((v) => !v)} /> : null}
          </>
        ) : <EmptyState text={t('player.noGames')} />}
        <OfflineNotice offline={q.isError} />
      </Page>
    </Frame>
  );
}
