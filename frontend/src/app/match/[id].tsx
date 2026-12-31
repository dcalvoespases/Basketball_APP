import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, View } from 'react-native';

import { useMatch } from '@/api/hooks';
import type { BoxPlayer, BoxSide, BoxTotals, MatchDetail, TeamBrief } from '@/api/types';
import { AttendButton } from '@/components/AttendButton';
import { Fold } from '@/components/Fold';
import { Icon } from '@/components/Icon';
import { LiveCourt } from '@/components/LiveCourt';
import { MatchBoard } from '@/components/MatchBoard';
import { MatchPreview, StatRow, StatRows } from '@/components/MatchPreview';
import { Arrive } from '@/components/motion';
import { Ball } from '@/components/Row';
import { Frame, Page, TopBar, useRefresh } from '@/components/Screen';
import { EmptyState, ErrorState, OfflineNotice, Skeleton, T } from '@/components/ui';
import { Words } from '@/components/Words';
import { plusMinusColor, signed } from '@/lib/colors';
import { ordinal } from '@/lib/format';
import { bestPlayers, decisiveQuarter, played } from '@/lib/matches';
import { openPage } from '@/lib/open';
import { useLang, usePrefs } from '@/state/prefs';
import { useTheme } from '@/theme';
import { SIDE, space, touch } from '@/theme/tokens';

// Home on the left and away on the right everywhere on this screen; the order tells which is which.

/** The score of each quarter on one line, the higher number of each in bold. */
function Quarters({ m }: { m: MatchDetail }) {
  const { t } = useTranslation();
  if (!m.quarter_scores.length) return null;
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 18, paddingHorizontal: SIDE, paddingTop: space.lg, flexWrap: 'wrap' }}>
      {m.quarter_scores.map((q) => (
        <View key={q.quarter} accessible accessibilityLabel={`${q.quarter > 4 ? t('live.ot', { n: q.quarter - 4 }) : t('info.quarter', { n: q.quarter })} ${q.home}-${q.away}`} style={{ alignItems: 'center' }}>
          <T v="caption" muted>{q.quarter > 4 ? t('live.ot', { n: q.quarter - 4 }) : t('info.quarter', { n: q.quarter })}</T>
          <View style={{ flexDirection: 'row', gap: 4 }}>
            <T v={q.home >= q.away ? 'label' : 'body'} num muted={q.home < q.away}>{q.home}</T>
            <T v="body" muted>-</T>
            <T v={q.away >= q.home ? 'label' : 'body'} num muted={q.away < q.home}>{q.away}</T>
          </View>
        </View>
      ))}
    </View>
  );
}

/** The quarter that decided the game: only when the winner got clearly ahead (by 5 or more) in one of the four quarters. */
function Decisive({ m }: { m: MatchDetail }) {
  const { t } = useTranslation();
  const lang = useLang();
  const d = decisiveQuarter(m);
  if (!d) return null;
  const team = m[d.winner].team;
  return <T muted style={{ textAlign: 'center', paddingHorizontal: SIDE, paddingTop: space.sm }}>{t('live.decisive', { team: team?.short_name ?? '', q: ordinal(d.quarter, lang), score: d.score })}</T>;
}

const BEST_LABEL = { points: 'info.leadersPoints', rebounds: 'info.leadersRebounds', assists: 'info.leadersAssists' } as const;
const surname = (p: BoxPlayer) => {
  const w = (p.name ?? '').trim().split(/\s+/);
  return /^(jr\.?|sr\.?|ii|iii|iv)$/i.test(w[w.length - 1] ?? '') && w.length > 2 ? w.slice(-2).join(' ') : w[w.length - 1] || '–';
};

/** The best of each team in points, rebounds and assists: name and number, the stat in the middle. A tap opens the player. */
function Best({ box }: { box: NonNullable<MatchDetail['boxscore']> }) {
  const { t } = useTranslation();
  const rows = bestPlayers(box);
  if (!rows.length) return null;
  const side = (p: BoxPlayer, v: number, align: 'left' | 'right') => (
    <Pressable accessibilityRole="link" accessibilityLabel={p.name ?? ''} onPress={() => openPage(`/player/${p.player_id}`)}
      style={({ pressed }) => ({ flex: 1, minHeight: touch, justifyContent: 'center', alignItems: align === 'left' ? 'flex-start' : 'flex-end', opacity: pressed ? 0.55 : 1 })}>
      <View style={{ flexDirection: align === 'left' ? 'row' : 'row-reverse', alignItems: 'baseline', gap: 8 }}>
        <T v="label" num>{v}</T>
        <T v="body" numberOfLines={1} style={{ flexShrink: 1 }}>{surname(p)}</T>
      </View>
    </Pressable>
  );
  return (
    <View style={{ paddingHorizontal: SIDE, marginTop: space.xl }}>
      <T v="title" accessibilityRole="header">{t('live.best')}</T>
      {rows.map((r) => (
        <View key={r.key} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          {side(r.home, r.home[r.key], 'left')}
          <T v="caption" muted>{t(BEST_LABEL[r.key])}</T>
          {side(r.away, r.away[r.key], 'right')}
        </View>
      ))}
    </View>
  );
}

/** Team totals side by side, home on the left; while live also the fouls of this quarter and the timeouts taken. */
function TeamStats({ m, home, away }: { m: MatchDetail; home: BoxTotals; away: BoxTotals }) {
  const { t } = useTranslation();
  type Row = [string, string, string, number, number, boolean];
  const shots = (k: 'fg' | 'fg2' | 'fg3' | 'ft'): Row => [t(`live.${k}`), `${home[k][0]}/${home[k][1]}`, `${away[k][0]}/${away[k][1]}`, home[k][0], away[k][0], true];
  const count = (label: string, l: number, r: number, up = true): Row => [label, String(l), String(r), l, r, up];
  const c = m.state === 'live' ? m.counters : null;
  return (
    <View>
      <StatRows home={m.home.team} away={m.away.team} rows={[
        shots('fg'), shots('fg2'), shots('fg3'), shots('ft'),
        count(t('live.reb'), home.rebounds, away.rebounds), count(t('live.stl'), home.steals, away.steals),
        count(t('live.blk'), home.blocks, away.blocks), count(t('live.fouls'), home.fouls, away.fouls, false),
        count(t('live.to'), home.turnovers, away.turnovers, false),
      ]} />
      {c && c.home.fouls != null && c.away.fouls != null ? <StatRow label={t('live.quarterFouls')} left={String(c.home.fouls)} right={String(c.away.fouls)} better={null} /> : null}
      {c && c.home.timeouts != null && c.away.timeouts != null
        ? <StatRow label={t('live.timeouts')} left={`${c.home.timeouts}/${c.home.timeouts_max}`} right={`${c.away.timeouts}/${c.away.timeouts_max}`} better={null} /> : null}
    </View>
  );
}

const NAME_W = 132;
const ROW_H = 36;

/** One team's players who played: a fixed name column and the stats scrolling sideways. `live`: the ball marks the players on court
 * and a player with five fouls (out of the game) is in red. */
function BoxTable({ side, live }: { side: BoxSide; live?: boolean }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const lang = useLang();
  const list = [...side.on_court, ...side.bench].filter(played);
  const ma = (v?: [number, number]) => (v ? `${v[0]}/${v[1]}` : '–'); // data saved by an older server may lack it
  const cols: [string, number, (p: BoxPlayer) => string, ((p: BoxPlayer) => string | undefined)?][] = [
    [t('stat.min'), 44, (p) => p.minutes ?? ''], [t('stat.pts'), 34, (p) => String(p.points)],
    [t('stat.reb'), 34, (p) => String(p.rebounds)], [t('stat.ast'), 34, (p) => String(p.assists)],
    [t('stat.stl'), 34, (p) => String(p.steals ?? '–')], [t('stat.blk'), 34, (p) => String(p.blocks ?? '–')],
    [t('stat.to'), 34, (p) => String(p.turnovers ?? '–')], [t('live.pf'), 34, (p) => String(p.fouls)],
    [t('live.t2'), 44, (p) => ma(p.fg2)], [t('live.t3'), 44, (p) => ma(p.fg3)], [t('live.t1'), 44, (p) => ma(p.ft)],
    [t('stat.pm'), 40, (p) => signed(p.plus_minus, lang), (p) => plusMinusColor(p.plus_minus, colors)],
    [t('stat.val'), 40, (p) => String(p.rating ?? 0)],
  ];
  const out = (p: BoxPlayer) => live && p.fouls >= 5;
  return (
    <View>
      <View style={{ flexDirection: 'row' }}>
        <View style={{ width: NAME_W }}>
          <View style={{ height: 24 }} />
          {list.map((p) => (
            <Pressable key={p.player_id} accessibilityRole="link" accessibilityLabel={p.name ?? ''} onPress={() => openPage(`/player/${p.player_id}`)}
              style={({ pressed }) => ({ height: ROW_H, flexDirection: 'row', alignItems: 'center', gap: 6, opacity: pressed ? 0.55 : 1 })}>
              <View style={{ width: 9 }}>{live && p.on_court && !out(p) ? <Ball /> : null}</View>
              <T v="caption" num muted style={{ width: 20, textAlign: 'right' }}>{p.number ?? ''}</T>
              <T v={p.started ? 'label' : 'body'} muted={!p.started} numberOfLines={1} color={out(p) ? colors.loss : undefined} style={{ flex: 1 }}>{p.name ? surname(p) : '–'}</T>
            </Pressable>
          ))}
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flex: 1 }}>
          <View>
            <View style={{ flexDirection: 'row', height: 24, alignItems: 'center' }}>
              {cols.map(([label, w]) => <T key={label} v="caption" muted style={{ width: w, textAlign: 'center' }}>{label}</T>)}
            </View>
            {list.map((p) => (
              <View key={p.player_id} style={{ flexDirection: 'row', height: ROW_H, alignItems: 'center' }}>
                {cols.map(([label, w, value, color]) => (
                  <T key={label} v="caption" num color={color?.(p)} style={{ width: w, textAlign: 'center' }}>{value(p)}</T>
                ))}
              </View>
            ))}
          </View>
        </ScrollView>
      </View>
      <T v="caption" muted style={{ paddingTop: space.sm }}>{t('live.startersHint')}</T>
      {side.coach ? <T v="caption" muted style={{ paddingTop: space.xs }}>{t('live.coach', { name: side.coach })}</T> : null}
    </View>
  );
}

/** Every player of both teams: the two team names as words, the box score of the one chosen under them. */
function EveryPlayer({ m, box, live }: { m: MatchDetail; box: NonNullable<MatchDetail['boxscore']>; live: boolean }) {
  const [side, setSide] = useState<'home' | 'away'>('home');
  const name = (team: TeamBrief | null) => team?.short_name ?? '–';
  return (
    <View>
      <View style={{ marginHorizontal: -SIDE }}>
        <Words<'home' | 'away'> value={side} onChange={setSide} options={[{ key: 'home', label: name(m.home.team) }, { key: 'away', label: name(m.away.team) }]} />
      </View>
      <BoxTable side={box[side]} live={live} />
    </View>
  );
}

/** One game. Before it: the time on the court and a preview. Live and finished: the score, the quarters, the best players and, in folds,
 * the rest (who is on court, team numbers, every player). */
export default function MatchScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { prefs } = usePrefs();
  const q = useMatch(Number(id));
  const refresh = useRefresh([q.refetch]);
  const m = q.data;
  const title = m ? t('common.round', { n: m.round }) : '';
  const landscape = m?.state === 'live' ? (
    <Pressable accessibilityRole="button" accessibilityLabel={t('live.landscape')} onPress={() => openPage(`/landscape/${m.id}`)}
      style={({ pressed }) => ({ width: touch, height: touch, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.55 : 1 })}>
      <Icon name="landscape" size={22} color={colors.text} />
    </Pressable>
  ) : undefined;
  const top = <TopBar title={title} right={landscape} />;
  const [waited] = useState(q.isPending); // the page opened before its data was here
  if (q.isPending) return <Frame>{top}<Page flush bar={false} refresh={refresh}><Skeleton height={200} radiusPx={0} /></Page></Frame>;
  if (!m) return <Frame>{top}<Page flush bar={false} refresh={refresh}><ErrorState onRetry={() => q.refetch()} /></Page></Frame>;
  const b = m.boxscore;
  const before = m.state === 'scheduled' || m.state === 'unscheduled';
  const live = m.state === 'live';
  return (
    <Frame>
      {top}
      <Page flush bar={false} refresh={refresh}>
        <Arrive on={waited}>
          <MatchBoard m={m} />
          {before ? <MatchPreview m={m} /> : (
            <>
              <Quarters m={m} />
              {m.state === 'finished' ? <Decisive m={m} /> : null}
              {/* once it has started, only a game already marked shows the mark, so it can still be taken off */}
              {prefs.attending.includes(m.id) ? <View style={{ alignItems: 'center', marginTop: space.md }}><AttendButton id={m.id} /></View> : null}
              {!b ? <EmptyState text={t(live ? 'live.pending' : 'live.finalPending')} /> : (
                <>
                  <Best box={b} />
                  <View style={{ marginTop: space.lg }}>
                    {live && (b.home.on_court.length || b.away.on_court.length) ? (
                      <Fold title={t('live.onCourtNow')}>
                        <View style={{ gap: space.md }}>
                          {b.home.on_court.length ? <LiveCourt side={b.home} team={m.home.team} /> : null}
                          {b.away.on_court.length ? <LiveCourt side={b.away} team={m.away.team} /> : null}
                        </View>
                      </Fold>
                    ) : null}
                    <Fold title={t('live.teamNumbers')}><TeamStats m={m} home={b.home.totals} away={b.away.totals} /></Fold>
                    <Fold title={t('live.everyPlayer')}><EveryPlayer m={m} box={b} live={live} /></Fold>
                  </View>
                </>
              )}
            </>
          )}
          <OfflineNotice offline={q.isError} />
        </Arrive>
      </Page>
    </Frame>
  );
}
