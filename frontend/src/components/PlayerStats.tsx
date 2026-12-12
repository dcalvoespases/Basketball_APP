import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import type { GameRow, Stats, Zone } from '@/api/types';
import { formatDate, formatNumber } from '@/lib/format';
import { plusMinusColor, signed } from '@/lib/colors';
import { fg2Pct } from '@/lib/stats';
import { useTheme } from '@/theme';
import { useLang } from '@/state/prefs';
import { space } from '@/theme/tokens';

import { StageBar, TrackBars } from './Charts';
import { Card, StatTile, T } from './ui';

type Tile = [label: string, value: string, accent?: boolean, color?: string];

/** Season averages, one number per stat (a stat never recorded shows 0.0), then the three shooting percentages. */
export function PlayerStats({ s }: { s: Stats }) {
  const { t } = useTranslation();
  const lang = useLang();
  const { colors } = useTheme();
  const n1 = (v: number | null | undefined) => formatNumber(v ?? 0, lang, 1);
  const pct = (v: number | null | undefined) => `${n1(v)}%`;
  const pm = s.plus_minus ?? 0;
  const tiles: Tile[] = [
    [t('statLong.pts'), n1(s.points), true], [t('statLong.reb'), n1(s.rebounds)], [t('statLong.ast'), n1(s.assists)],
    [t('statLong.stl'), n1(s.steals)], [t('statLong.blk'), n1(s.blocks)], [t('statLong.val'), n1(s.valuation)],
    [t('statLong.min'), s.minutes ?? '0:00'], [t('statLong.gp'), String(s.games ?? 0)],
    [t('statLong.pm'), signed(pm, lang), false, plusMinusColor(pm, colors)],
    [t('statLong.fg2'), pct(s.fg2_pct ?? fg2Pct(s))], [t('statLong.fg3'), pct(s.fg3_pct)], [t('statLong.ft'), pct(s.ft_pct)],
  ];
  return (
    <Card style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
      {tiles.map(([l, v, a, c]) => <View key={l} style={{ flexBasis: '30%', flexGrow: 1 }}><StatTile label={l} value={v} accent={a} color={c} /></View>)}
    </Card>
  );
}

/** Points in each game as rounded bars over a track; the best game is lit. */
export function PointsChart({ games }: { games: GameRow[] }) {
  const { t } = useTranslation();
  const lang = useLang();
  const router = useRouter();
  const list = [...games].sort((a, b) => (a.date ?? '').localeCompare(b.date ?? '')).slice(-12);
  const max = Math.max(1, ...list.map((g) => g.points ?? 0));
  const top = list.reduce<GameRow | null>((a, g) => ((g.points ?? -1) > (a?.points ?? -1) ? g : a), null);
  if (!list.length) return null;
  return (
    <Card style={{ gap: space.md }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
        <T v="label">{t('player.pointsByGame')}</T>
        {top ? <T v="caption" muted numberOfLines={1} style={{ flexShrink: 1 }}>{t('player.bestGame', { n: top.points ?? 0, opp: top.opponent?.short_name ?? '' })}</T> : null}
      </View>
      <TrackBars max={max} onPress={(id) => router.push(`/match/${id}`)} bars={list.map((g) => ({
        key: String(g.match_id), value: g.points, highlight: g === top, logo: g.opponent?.logo,
        label: g.opponent?.short_name ?? formatDate(g.date, lang, { weekday: undefined, month: undefined }),
      }))} />
    </Card>
  );
}

/** Shot zones as stage bars, busiest first, with the FG% of each; with a zone picked on the court, only its line. */
export function ZoneBars({ zones, only }: { zones: Zone[]; only?: string | null }) {
  const lang = useLang();
  const all = zones.filter((z) => z.attempts > 0).sort((a, b) => b.attempts - a.attempts);
  const list = only ? all.filter((z) => z.zone === only) : all;
  const max = all[0]?.attempts ?? 0;
  const bestPct = Math.max(...all.filter((z) => z.attempts >= 5).map((z) => z.pct ?? 0), 0);
  return (
    <View style={{ gap: 2 }}>
      {list.map((z) => (
        <StageBar stacked key={z.zone} label={z.label} value={z.attempts} max={max} highlight={z.attempts >= 5 && (z.pct ?? 0) === bestPct}
          display={`${z.made}/${z.attempts} · ${z.pct == null ? '—' : `${formatNumber(z.pct, lang)}%`}`} />
      ))}
    </View>
  );
}
