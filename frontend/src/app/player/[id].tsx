import { useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { usePlayer, usePlayerGames, usePlayerNews } from '@/api/hooks';
import type { GameRow, Player, Stats } from '@/api/types';
import { Court, CourtLegend } from '@/components/Court';
import { Fold } from '@/components/Fold';
import { Arrive } from '@/components/motion';
import { Half, Hero, Line } from '@/components/Half';
import { NewsRow } from '@/components/NewsViews';
import { Heading, Pair, Row } from '@/components/Row';
import { Frame, Page, TopBar, useRefresh } from '@/components/Screen';
import { Avatar, Backend, EmptyState, ErrorState, OfflineNotice, Skeleton, T, TeamLogo } from '@/components/ui';
import { Words } from '@/components/Words';
import { plusMinusColor, signed } from '@/lib/colors';
import { ageFromBirth, formatBirthDate, formatDayMonth, formatNumber, keepScores } from '@/lib/format';
import { type LeaderStat, STAT_WORDS } from '@/lib/matches';
import { openLink, openPage } from '@/lib/open';
import { fg2Pct } from '@/lib/stats';
import { useLang, usePrefs } from '@/state/prefs';
import { useTheme } from '@/theme';
import { SIDE, space, touch } from '@/theme/tokens';

type ShotKind = 'pct' | 'vol' | 'every';
type Col = LeaderStat | 'minutes';
const COLS: { key: Col; label: string; say: string }[] = [...STAT_WORDS.slice(0, -1), { key: 'minutes', label: 'stat.min', say: 'statLong.min' }, ...STAT_WORDS.slice(-1)]; // minutes just before +/-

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

/** The other numbers of the season as a grid, three to a line with thin lines between them: the number, and what it is under it. */
function Averages({ p }: { p: Player }) {
  const { t } = useTranslation();
  const lang = useLang();
  const { colors } = useTheme();
  const s = p.season.averages ?? {};
  const pm = typeof p.plus_minus === 'string' ? null : p.plus_minus;
  const n1 = (v: number | null | undefined) => formatNumber(v ?? 0, lang, 1);
  const pct = (v: number | null | undefined) => `${n1(v)}%`;
  const cells: [label: string, value: string, color?: string][] = [
    [t('statLong.gp'), String(s.games ?? 0)], [t('statLong.min'), s.minutes ?? '0:00'], [t('statLong.val'), n1(s.valuation)],
    [t('statLong.stl'), n1(s.steals)], [t('statLong.blk'), n1(s.blocks)], [t('live.to'), n1(s.turnovers)],
    [t('statLong.fg2'), pct(s.fg2_pct ?? fg2Pct(s))], [t('statLong.fg3'), pct(s.fg3_pct)], [t('statLong.ft'), pct(s.ft_pct)],
    [t('live.fouls'), n1(s.fouls)], [t('player.plusMinus'), signed(pm?.per_game, lang), plusMinusColor(pm?.per_game, colors)], [t('player.plusMinusSeason'), signed(pm?.total, lang), plusMinusColor(pm?.total, colors)],
  ];
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
      {cells.map(([label, value, color], i) => (
        <View key={label} accessible accessibilityLabel={`${label} ${value}`}
          style={{ width: '33.33%', minHeight: 76, alignItems: 'center', justifyContent: 'center', gap: 2, paddingHorizontal: 4, paddingVertical: 10, borderColor: colors.rule, borderTopWidth: i > 2 ? 1 : 0, borderLeftWidth: i % 3 ? 1 : 0 }}>
          <T v="words" num color={color}>{value}</T>
          <T v="caption" muted numberOfLines={2} style={{ textAlign: 'center' }}>{label}</T>
        </View>
      ))}
    </View>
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
  const { prefs } = usePrefs();
  const { colors } = useTheme();
  const q = usePlayer(pid);
  const [allGames, setAllGames] = useState(false);
  const [col, setCol] = useState<Col>('points');
  const news = usePlayerNews(pid);
  const games = usePlayerGames(pid, allGames);
  const refresh = useRefresh([q.refetch, news.refetch, () => (allGames ? games.refetch() : Promise.resolve())]);
  const p = q.data;

  const top = <TopBar />;
  const [waited] = useState(q.isPending); // the page opened before its data was here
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
  const where = (
    <T muted style={{ flexShrink: 1, textAlign: 'center' }}>{p.number ? <T v="label" num>{`${p.number}  `}</T> : null}{[p.position.label, p.team?.name].filter(Boolean).join(', ')}</T>
  );
  return (
    <Frame>
      {top}
      <Page flush bar={false} refresh={refresh}>
        <Arrive on={waited}>
          <Half>
            {bad ? <T v="caption" color={colors.loss} style={{ textAlign: 'center' }}>{p.status.label}</T> : null}
            <Hero name={p.name} label={p.team ? (
              <Pressable accessibilityRole="link" accessibilityLabel={[p.number, p.position.label, p.team.name].filter(Boolean).join(', ')} onPress={() => openPage(`/team/${p.team!.id}`)} hitSlop={6}
                style={({ pressed }) => ({ minHeight: touch - 12, justifyContent: 'center', flexDirection: 'row', alignItems: 'center', gap: 8, opacity: pressed ? 0.55 : 1 })}>
                <TeamLogo uri={p.team.logo} size={26} />
                {where}
              </Pressable>
            ) : where} />
          </Half>
          <Line circle={<Avatar uri={p.photo} name={p.name} size={56} />} />
          <Three s={avg} />
          <View style={{ marginTop: space.lg }}>
            <Fold title={t('player.about')}><About p={p} /></Fold>
            <Fold title={t('player.allAverages')}><Averages p={p} /></Fold>
            <Fold title={t('player.shotsIn')}><Shots p={p} /></Fold>
            {news.data?.length ? (
              <Fold title={t('player.tabNews')} plain>{news.data.slice(0, 6).map((n, i) => <NewsRow key={n.id} n={n} line={i > 0} />)}</Fold>
            ) : null}
          </View>

          <Heading>{allGames ? t('player.games') : t('player.last5')}</Heading>
          {p.last5.length ? (
            <>
              <Words<Col> value={col} onChange={setCol} options={COLS.map((c) => ({ key: c.key, label: t(c.label), say: t(c.say) }))} />
              {list.map((g, i) => (
                <Row key={g.match_id} i={i} line={i > 0} bold={g.result === 'L'} going={prefs.attending.includes(g.match_id)} name={g.opponent?.short_name ?? '–'} badge={<TeamLogo uri={g.opponent?.logo} size={28} />}
                  small={<T v="caption" muted>{g.result ? <T v="caption" color={g.result === 'W' ? colors.win : colors.loss}>{t(g.result === 'W' ? 'common.win' : 'common.loss')}</T> : null}{keepScores(`${g.result ? ` ${g.score.team}-${g.score.opponent}, ` : ''}${formatDayMonth(g.date)}, ${t(g.is_home ? 'common.home' : 'common.away').toLowerCase()}`)}</T>}
                  value={value(g)} valueKey={col} onPress={() => openPage(`/match/${g.match_id}`)} label={`${g.opponent?.name ?? ''}${prefs.attending.includes(g.match_id) ? `. ${t('attend.on')}` : ''}`} />
              ))}
              {p.last5.length > 4 || allGames ? <Row name={t(allGames ? 'common.showLess' : 'common.viewAll')} onPress={() => setAllGames((v) => !v)} /> : null}
            </>
          ) : <EmptyState text={t('player.noGames')} />}
          <OfflineNotice offline={q.isError} />
        </Arrive>
      </Page>
    </Frame>
  );
}
