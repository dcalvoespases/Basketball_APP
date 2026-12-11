import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import type { GameRow, Stats, Zone } from '@/api/types';
import { formatDate, formatNumber } from '@/lib/format';
import { fg2Pct, fgPct, RADAR_BENCH, radarShares, type RadarKey } from '@/lib/stats';
import { useLang } from '@/state/prefs';
import { useTheme } from '@/theme';
import { space } from '@/theme/tokens';

import { LegendItem, Radar, RadialRings, StageBar, TrackBars } from './Charts';
import { Card, StatTile, T } from './ui';

const AXES: RadarKey[] = ['points', 'rebounds', 'assists', 'steals', 'blocks', 'valuation'];
const AXIS_LABEL: Record<RadarKey, string> = { points: 'stat.pts', rebounds: 'stat.reb', assists: 'stat.ast', steals: 'stat.stl', blocks: 'stat.blk', valuation: 'stat.val' };

/** Season profile: a radar against top ACB levels, the hero number (points) and the rest as tiles. */
export function PlayerStats({ s }: { s: Stats }) {
  const { t } = useTranslation();
  const lang = useLang();
  const shares = radarShares(s);
  const n1 = (v: number | null) => formatNumber(v, lang, 1);
  const best = AXES.reduce((a, b) => (shares[b] > shares[a] ? b : a), AXES[0]);
  return (
    <Card style={{ gap: space.md }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' }}>
        <View>
          <T v="tiny" muted>{t('player.ppg')}</T>
          <T v="numeral" num>{n1(s.points)}</T>
        </View>
        <T v="caption" muted style={{ flex: 1, textAlign: 'right', marginLeft: space.lg }}>{t('player.bestAt', { stat: t(AXIS_LABEL[best]) })}</T>
      </View>
      <View style={{ alignItems: 'center' }}>
        <Radar label={t('player.radarHint')} axes={AXES.map((k) => ({ label: `${t(AXIS_LABEL[k])} ${n1(s[k])}`, value: shares[k] }))} />
      </View>
      <T v="caption" muted style={{ textAlign: 'center' }}>{t('player.radarBench', { pts: RADAR_BENCH.points, reb: RADAR_BENCH.rebounds, ast: RADAR_BENCH.assists })}</T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
        <StatTile label={t('stat.min')} value={s.minutes ?? '—'} />
        <StatTile label={t('stat.gp')} value={s.games == null ? '—' : String(s.games)} />
        <StatTile label={t('stat.to')} value={n1(s.turnovers)} />
      </View>
    </Card>
  );
}

/** Shooting splits as concentric rings (FG, 2P, 3P, FT) with the numbers beside them. */
export function ShootingCard({ s }: { s: Stats }) {
  const { t } = useTranslation();
  const lang = useLang();
  const { colors } = useTheme();
  const pct = (v: number | null) => (v == null ? '—' : `${formatNumber(v, lang, 1)}%`);
  const rings = [
    { label: t('stat.fg'), pct: fgPct(s), color: colors.accentFill },
    { label: t('stat.fg2'), pct: fg2Pct(s), color: colors.accentMid },
    { label: t('stat.fg3'), pct: s.fg3_pct, color: colors.accentDeep },
    { label: t('stat.ft'), pct: s.ft_pct, color: colors.textMuted },
  ];
  return (
    <Card style={{ flexDirection: 'row', alignItems: 'center', gap: space.lg }}>
      <RadialRings rings={rings} size={140} />
      <View style={{ flex: 1, gap: space.sm }}>
        {rings.map((r) => <LegendItem key={r.label} color={r.color} label={r.label} value={pct(r.pct)} />)}
        <T v="caption" muted>{t('player.attemptsLine', { two: formatNumber(s.fg2_attempted, lang, 1), three: formatNumber(s.fg3_attempted, lang, 1) })}</T>
      </View>
    </Card>
  );
}

/** Points in each game as rounded bars over a track; the best game is lit. */
export function PointsChart({ games }: { games: GameRow[] }) {
  const { t } = useTranslation();
  const lang = useLang();
  const list = [...games].sort((a, b) => (a.date ?? '').localeCompare(b.date ?? '')).slice(-12);
  const max = Math.max(1, ...list.map((g) => g.points ?? 0));
  const top = list.reduce<GameRow | null>((a, g) => ((g.points ?? -1) > (a?.points ?? -1) ? g : a), null);
  if (!list.length) return null;
  return (
    <Card style={{ gap: space.md }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
        <T v="label">{t('player.pointsByGame')}</T>
        {top ? <T v="caption" muted>{t('player.bestGame', { n: top.points ?? 0, opp: top.opponent?.abbr ?? '' })}</T> : null}
      </View>
      <TrackBars max={max} bars={list.map((g) => ({
        key: String(g.match_id), value: g.points, highlight: g === top,
        label: g.opponent?.abbr ?? formatDate(g.date, lang, { weekday: undefined, month: undefined }),
      }))} />
    </Card>
  );
}

/** Shot zones as stage bars, busiest first, with the FG% of each. */
export function ZoneBars({ zones }: { zones: Zone[] }) {
  const lang = useLang();
  const list = zones.filter((z) => z.attempts > 0).sort((a, b) => b.attempts - a.attempts);
  const max = list[0]?.attempts ?? 0;
  const bestPct = Math.max(...list.filter((z) => z.attempts >= 5).map((z) => z.pct ?? 0), 0);
  return (
    <View style={{ gap: 2 }}>
      {list.map((z) => (
        <StageBar key={z.zone} label={z.label} value={z.attempts} max={max} highlight={z.attempts >= 5 && (z.pct ?? 0) === bestPct}
          display={`${z.made}/${z.attempts} · ${z.pct == null ? '—' : `${formatNumber(z.pct, lang)}%`}`} />
      ))}
    </View>
  );
}
