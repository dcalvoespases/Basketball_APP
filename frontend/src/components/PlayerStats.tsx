import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import type { GameRow, Stats, Zone } from '@/api/types';
import { formatDate, formatNumber } from '@/lib/format';
import { fg2Pct, fgPct } from '@/lib/stats';
import { useLang } from '@/state/prefs';
import { space } from '@/theme/tokens';

import { StageBar, TrackBars } from './Charts';
import { Card, StatTile, T } from './ui';

type Tile = [label: string, value: string, accent?: boolean];

function Group({ title, tiles, cols = 3 }: { title: string; tiles: Tile[]; cols?: 2 | 3 }) {
  return (
    <View style={{ gap: space.sm }}>
      <T v="label" muted>{title}</T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
        {tiles.map(([l, v, a]) => <View key={l} style={{ flexBasis: cols === 3 ? '30%' : '45%', flexGrow: 1 }}><StatTile label={l} value={v} accent={a} /></View>)}
      </View>
    </View>
  );
}

/** Every season stat as its own number, per game; a stat the player never recorded shows 0.0. */
export function PlayerStats({ s }: { s: Stats }) {
  const { t } = useTranslation();
  const lang = useLang();
  const n1 = (v: number | null | undefined) => formatNumber(v ?? 0, lang, 1);
  const pct = (v: number | null | undefined) => `${n1(v)}%`;
  const ma = (m: number | null | undefined, a: number | null | undefined) => `${n1(m)}/${n1(a)}`;
  const pm = s.plus_minus ?? 0;
  const fgm = (s.fg2_made ?? 0) + (s.fg3_made ?? 0), fga = (s.fg2_attempted ?? 0) + (s.fg3_attempted ?? 0);
  return (
    <Card style={{ gap: space.lg }}>
      <Group title={t('player.groupMain')} tiles={[
        [t('statLong.pts'), n1(s.points), true], [t('statLong.reb'), n1(s.rebounds)], [t('statLong.ast'), n1(s.assists)],
        [t('statLong.stl'), n1(s.steals)], [t('statLong.blk'), n1(s.blocks)], [t('statLong.val'), n1(s.valuation)],
        [t('statLong.min'), s.minutes ?? '0:00'], [t('statLong.gp'), String(s.games ?? 0)], [t('statLong.pm'), `${pm > 0 ? '+' : ''}${n1(pm)}`],
      ]} />
      <Group title={t('player.shooting')} cols={2} tiles={[
        [t('statLong.fgma'), ma(fgm, fga)], [t('statLong.fg'), pct(fgPct(s))],
        [t('statLong.fg2ma'), ma(s.fg2_made, s.fg2_attempted)], [t('statLong.fg2'), pct(s.fg2_pct ?? fg2Pct(s))],
        [t('statLong.fg3ma'), ma(s.fg3_made, s.fg3_attempted)], [t('statLong.fg3'), pct(s.fg3_pct)],
        [t('statLong.ftma'), ma(s.ft_made, s.ft_attempted)], [t('statLong.ft'), pct(s.ft_pct)],
      ]} />
      <Group title={t('player.groupOther')} cols={2} tiles={[
        [t('statLong.oreb'), n1(s.offensive_rebounds)], [t('statLong.to'), n1(s.turnovers)],
        [t('statLong.fouls'), n1(s.fouls)], [t('statLong.foulsDrawn'), n1(s.fouls_received)],
      ]} />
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
        <StageBar stacked key={z.zone} label={z.label} value={z.attempts} max={max} highlight={z.attempts >= 5 && (z.pct ?? 0) === bestPct}
          display={`${z.made}/${z.attempts} · ${z.pct == null ? '—' : `${formatNumber(z.pct, lang)}%`}`} />
      ))}
    </View>
  );
}
