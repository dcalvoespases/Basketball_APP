import { Fragment, type ReactNode, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { useLeaders, useMatchesWithLive, useStandings, useTeams } from '@/api/hooks';
import type { Standing } from '@/api/types';
import { Fold } from '@/components/Fold';
import { Half, Hero, Line } from '@/components/Half';
import { FormDots, Pair, ResultScore, Row } from '@/components/Row';
import { Page, useRefresh } from '@/components/Screen';
import { Avatar, ErrorState, OfflineNotice, Skeleton, SkeletonRows, T, TeamLogo } from '@/components/ui';
import { Words } from '@/components/Words';
import { LEAGUE_RULES } from '@/config/leagueRules';
import { plusMinusColor, signed } from '@/lib/colors';
import { formatNumber, initialName, madridToday, ordinal } from '@/lib/format';
import { heroOf, seasonProgress } from '@/lib/insights';
import { type LeaderStat, teamForm } from '@/lib/matches';
import { openPage } from '@/lib/open';
import { standingZones } from '@/lib/zones';
import { useLang, usePrefs } from '@/state/prefs';
import { useTheme } from '@/theme';
import { SIDE, space } from '@/theme/tokens';

type Mode = 'table' | 'leaders';
type Col = 'wl' | 'pm' | 'pts' | 'form' | 'streak';
const COLS: { key: Col; label: string }[] = [
  { key: 'wl', label: 'standings.colWL' }, { key: 'pm', label: 'standings.colPM' }, { key: 'pts', label: 'standings.colPts' },
  { key: 'form', label: 'standings.colForm' }, { key: 'streak', label: 'standings.colStreak' },
];
const STATS: { key: LeaderStat; label: string; say: string }[] = [
  { key: 'points', label: 'stat.pts', say: 'info.leadersPoints' }, { key: 'rebounds', label: 'stat.reb', say: 'info.leadersRebounds' },
  { key: 'assists', label: 'stat.ast', say: 'info.leadersAssists' }, { key: 'steals', label: 'stat.stl', say: 'info.leadersSteals' },
  { key: 'blocks', label: 'stat.blk', say: 'info.leadersBlocks' }, { key: 'plus_minus', label: 'stat.pm', say: 'info.leadersPlusMinus' },
];

/** League table points: 2 a win, 1 a loss. */
const tablePoints = (s: Standing) => s.wins * LEAGUE_RULES.points.win + s.losses * LEAGUE_RULES.points.loss;
/** The Copa del Rey places are named until the cup's final has been played. */
const copaOn = () => madridToday() <= LEAGUE_RULES.copa.lastDay;
const NAME_LEFT = SIDE + 20 + 12 + 28 + 12; // where a team's name starts in a row: the label lines up under it

/** A word between two rows of the table: where the playoff places end, where the relegation places begin. */
function Cut({ label }: { label: string }) {
  return <T v="caption" muted style={{ paddingLeft: NAME_LEFT, paddingTop: 10, paddingBottom: 14 }}>{label}</T>;
}

export default function StandingsScreen() {
  const { t } = useTranslation();
  const lang = useLang();
  const { colors } = useTheme();
  const { prefs } = usePrefs();
  const [mode, setMode] = useState<Mode>('table');
  const [col, setCol] = useState<Col>('wl');
  const [stat, setStat] = useState<LeaderStat>('points');
  const standings = useStandings();
  const matches = useMatchesWithLive();
  const leaders = useLeaders();
  const teams = useTeams();
  const refresh = useRefresh([standings.refetch, matches.refetch, leaders.refetch]);
  const rows = standings.data;
  const forms = useMemo(() => {
    const m = new Map<number, ('W' | 'L')[]>();
    if (matches.data && rows) for (const s of rows) m.set(s.team.id, teamForm(matches.data, s.team.id));
    return m;
  }, [matches.data, rows]);
  const zones = useMemo(() => standingZones(rows ?? []), [rows]);
  const logos = useMemo(() => new Map((teams.data ?? []).map((x) => [x.id, x])), [teams.data]);
  const progress = useMemo(() => seasonProgress(matches.data ?? []), [matches.data]);
  const hero = rows ? heroOf(rows, prefs.favoriteTeamId) : null;

  const head = (
    <View style={{ flex: 1, marginLeft: -SIDE }}>
      <Words<Mode> big value={mode} onChange={setMode} options={[{ key: 'table', label: t('standings.table') }, { key: 'leaders', label: t('info.leaders') }]} />
    </View>
  );
  const value = (s: Standing): ReactNode => {
    if (col === 'wl') return `${s.wins}-${s.losses}`;
    if (col === 'pm') return <T v="label" num color={plusMinusColor(s.plus_minus, colors)}>{signed(s.plus_minus, lang)}</T>;
    if (col === 'pts') return tablePoints(s);
    if (col === 'form') return forms.get(s.team.id)?.length ? <FormDots form={forms.get(s.team.id)!} /> : '–';
    return s.streak.type && s.streak.count ? <ResultScore result={s.streak.type} score={String(s.streak.count)} streak /> : '–';
  };

  const teamOf = (id: number) => logos.get(id)?.short_name || logos.get(id)?.name || '';
  const top = leaders.data?.[stat] ?? [];
  const lead = top[0];
  const leadValue = (v: number) => `${stat === 'plus_minus' && v > 0 ? '+' : ''}${formatNumber(v, lang, 1)}`;
  const n = rows?.length ?? 0;
  const copaNames = copaOn() ? (rows ?? []).filter((s) => zones.get(s.team.id)?.copa).map((s) => s.team.short_name || s.team.name).join(', ') : '';

  const table = !rows ? null : (
    <>
      <Words<Col> value={col} onChange={setCol} options={COLS.map((c) => ({ key: c.key, label: t(c.label) }))} />
      <View style={{ marginTop: space.xs }}>
        {rows.map((s, i) => (
          <Fragment key={s.team.id}>
            {i === n - LEAGUE_RULES.relegation.places ? <Cut label={t('standings.relegationLine')} /> : null}
            <Row i={i} line={i > 0} left={s.position} mine={s.team.id === prefs.favoriteTeamId} name={s.team.short_name || s.team.name} value={value(s)} valueKey={col}
              badge={<TeamLogo uri={s.team.logo} size={28} />} onPress={() => openPage(`/team/${s.team.id}`)}
              label={t('standings.rowLabel', { pos: s.position, team: s.team.name, wins: s.wins, losses: s.losses, pm: signed(s.plus_minus, lang) })} />
            {i === LEAGUE_RULES.playoffs.places - 1 && n > LEAGUE_RULES.playoffs.places ? <Cut label={t('standings.playoffLine')} /> : null}
          </Fragment>
        ))}
      </View>
      <View style={{ marginTop: space.lg }}>
        <Fold title={t('standings.meaning')}>
          <T muted style={{ marginBottom: 8 }}>{t('standings.meaningText', { playoffs: LEAGUE_RULES.playoffs.places, down: LEAGUE_RULES.relegation.places, win: LEAGUE_RULES.points.win, loss: LEAGUE_RULES.points.loss })}</T>
          {copaNames ? <T muted>{t('standings.copaNote', { host: LEAGUE_RULES.copa.hostName, n: LEAGUE_RULES.copa.places - 1, round: LEAGUE_RULES.copa.cutRound })}{`: ${copaNames}.`}</T> : null}
        </Fold>
        {progress.total ? <View style={{ paddingHorizontal: SIDE }}><Pair label={t('insight.season')} value={t('insight.roundsOf', { done: progress.done, total: progress.total })} /></View> : null}
      </View>
    </>
  );

  const loadingHero = <View style={{ alignItems: 'center', paddingTop: 16, paddingBottom: 54 }}><Skeleton height={44} width={150} /></View>;
  const board = mode === 'table' ? (
    standings.isPending ? <><Half head={head} top>{loadingHero}</Half><SkeletonRows n={10} /></>
      : !rows ? <><Half head={head} top /><ErrorState onRetry={() => standings.refetch()} /></>
      : (
        <>
          <Half head={head} top>
            {hero ? <Hero value={ordinal(hero.position, lang)} label={hero.team.name} onPress={() => openPage(`/team/${hero.team.id}`)} hint={hero.team.name} /> : null}
          </Half>
          <Line circle={hero ? <TeamLogo uri={hero.team.logo} size={40} /> : undefined} onPress={hero ? () => openPage(`/team/${hero.team.id}`) : undefined} />
          {table}
        </>
      )
  ) : (
    leaders.isPending ? <><Half head={head} top>{loadingHero}</Half><SkeletonRows n={5} /></>
      : !leaders.data ? <><Half head={head} top /><ErrorState onRetry={() => leaders.refetch()} /></>
      : (
        <>
          <Half head={head} top>
            {lead ? <Hero value={leadValue(lead.value)} label={(
              <View style={{ alignItems: 'center' }}>
                <T v="label">{initialName(lead.player.name, lead.player.first_name)}</T>
                <T muted>{teamOf(lead.team_id)}</T>
              </View>
            )}
              onPress={() => openPage(`/player/${lead.player.id}`)} hint={`${lead.player.name}, ${teamOf(lead.team_id)}`} /> : null}
          </Half>
          <Line circle={lead ? <Avatar uri={lead.player.photo} name={lead.player.name} size={56} /> : undefined} onPress={lead ? () => openPage(`/player/${lead.player.id}`) : undefined} />
          <Words<LeaderStat> value={stat} onChange={setStat} options={STATS.map((s) => ({ key: s.key, label: t(s.label), say: t(s.say) }))} />
          <View style={{ marginTop: space.xs }}>
            {top.slice(1).map((l, i) => (
              <Row key={l.player.id} i={i} line={i > 0} left={i + 2} name={initialName(l.player.name, l.player.first_name)} value={leadValue(l.value)} valueKey={stat}
                badge={<View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><Avatar uri={l.player.photo} name={l.player.name} size={34} /><TeamLogo uri={logos.get(l.team_id)?.logo} size={24} /></View>}
                onPress={() => openPage(`/player/${l.player.id}`)} label={`${l.player.name}, ${teamOf(l.team_id)}, ${leadValue(l.value)}`} />
            ))}
          </View>
        </>
      )
  );

  return (
    <Page flush refresh={refresh}>
      {board}
      <OfflineNotice offline={standings.isError && !!rows} />
    </Page>
  );
}
