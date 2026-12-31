import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { useMatchPreview } from '@/api/hooks';
import type { FormGame, Match, MatchPreview as Preview, Standing, TeamBrief } from '@/api/types';
import { formatDayMonth, formatNumber, ordinal } from '@/lib/format';
import { gameOf } from '@/lib/gcal';
import { openPage } from '@/lib/open';
import { useLang, usePrefs } from '@/state/prefs';
import { useTheme } from '@/theme';
import { SIDE, space } from '@/theme/tokens';

import { AttendButton } from './AttendButton';
import { CalendarButton } from './CalendarButton';
import { Fold } from './Fold';
import { MatchCard } from './MatchViews';
import { FormDots, Pair, ResultScore, Rule } from './Row';
import { ErrorState, Skeleton, T, TeamLogo } from './ui';

// Home on the left and away on the right, everywhere on the game screen.

type Cell = string | ReactNode;

/** Left value, label, right value; the better side of each row in bold. A value may be a ready-made node. */
export function StatRow({ label, left, right, better }: { label: string; left: Cell; right: Cell; better: 'left' | 'right' | null }) {
  const { colors } = useTheme();
  const cell = (v: Cell, side: 'left' | 'right') => (typeof v === 'string'
    ? <T v={better === side ? 'label' : 'body'} num color={better === side ? colors.text : colors.textMuted} style={{ textAlign: side }}>{v}</T>
    : v);
  return (
    <View accessible style={{ flexDirection: 'row', alignItems: 'center', minHeight: 40 }}>
      <View style={{ flex: 1, alignItems: 'flex-start' }}>{cell(left, 'left')}</View>
      <T v="caption" muted style={{ flex: 1.5, textAlign: 'center' }}>{label}</T>
      <View style={{ flex: 1, alignItems: 'flex-end' }}>{cell(right, 'right')}</View>
    </View>
  );
}

/** Rows of [label, left text, right text, left value, right value, higher is better]; the two crests on top say which side is which. */
export function StatRows({ rows, home, away }: { rows: [string, Cell, Cell, number, number, boolean][]; home?: TeamBrief | null; away?: TeamBrief | null }) {
  return (
    <View>
      {home || away ? (
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingBottom: 4 }}>
          <TeamLogo uri={home?.logo} size={24} /><TeamLogo uri={away?.logo} size={24} />
        </View>
      ) : null}
      {rows.map(([label, l, r, lv, rv, up]) => (
        <StatRow key={label} label={label} left={l} right={r} better={lv === rv ? null : (lv > rv) === up ? 'left' : 'right'} />
      ))}
    </View>
  );
}

/** The likely score and each side's chance of winning: one bar split in two, the side expected to win in full ink. */
function Estimate({ e, home, away }: { e: NonNullable<Preview['estimate']>; home: TeamBrief | null; away: TeamBrief | null }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const homeAhead = e.home_win_pct >= e.away_win_pct;
  return (
    <View style={{ paddingHorizontal: SIDE, gap: 8 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
        <T v="title" accessibilityRole="header">{t('preview.estimate')}</T>
        <T v="label" num>{`${e.home}-${e.away}`}</T>
      </View>
      <View style={{ gap: 6 }} accessible accessibilityLabel={t('preview.winChance', { away: e.away_win_pct, home: e.home_win_pct })}>
        <View style={{ flexDirection: 'row', height: 8, borderRadius: 4, overflow: 'hidden', gap: 2 }}>
          <View style={{ flex: e.home_win_pct || 1, backgroundColor: homeAhead ? colors.text : colors.line }} />
          <View style={{ flex: e.away_win_pct || 1, backgroundColor: homeAhead ? colors.line : colors.text }} />
        </View>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <T v="caption" num muted={!homeAhead}>{`${home?.short_name ?? ''} ${e.home_win_pct}%`}</T>
          <T v="caption" num muted={homeAhead}>{`${e.away_win_pct}% ${away?.short_name ?? ''}`}</T>
        </View>
      </View>
    </View>
  );
}

function Compare({ home, away, homeForm, awayForm, teams }: { home: Standing; away: Standing; homeForm: FormGame[]; awayForm: FormGame[]; teams: { home: TeamBrief | null; away: TeamBrief | null } }) {
  const { t } = useTranslation();
  const lang = useLang();
  const pg = (s: Standing, k: 'points_for' | 'points_against') => (s.played ? s[k] / s.played : 0);
  const n1 = (v: number) => formatNumber(v, lang, 1);
  const streak = (s: Standing) => (s.streak.type && s.streak.count ? s.streak.count * (s.streak.type === 'W' ? 1 : -1) : 0);
  const streakCell = (s: Standing) => (s.streak.type && s.streak.count
    ? <ResultScore result={s.streak.type} score={String(s.streak.count)} streak />
    : '–');
  const wins = (f: FormGame[]) => f.filter((g) => g.result === 'W').length;
  const lastFive = (f: FormGame[]) => (f.length ? <FormDots form={[...f].reverse().map((g) => g.result)} /> : '–');
  const pct = (w: number, l: number) => (w + l ? w / (w + l) : 0);
  return (
    <StatRows home={teams.home} away={teams.away} rows={[
      [t('preview.position'), ordinal(home.position, lang), ordinal(away.position, lang), home.position, away.position, false],
      [t('preview.record'), `${home.wins}-${home.losses}`, `${away.wins}-${away.losses}`, pct(home.wins, home.losses), pct(away.wins, away.losses), true],
      [t('preview.last5'), lastFive(homeForm), lastFive(awayForm), wins(homeForm), wins(awayForm), true],
      [t('preview.scored'), n1(pg(home, 'points_for')), n1(pg(away, 'points_for')), pg(home, 'points_for'), pg(away, 'points_for'), true],
      [t('preview.allowed'), n1(pg(home, 'points_against')), n1(pg(away, 'points_against')), pg(home, 'points_against'), pg(away, 'points_against'), false],
      [t('preview.streak'), streakCell(home), streakCell(away), streak(home), streak(away), true],
    ]} />
  );
}

/** One of a team's last games: the day, the rival, the result with the score, and the best player's line under it. */
function FormRow({ g, line }: { g: FormGame; line?: boolean }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const going = usePrefs().prefs.attending.includes(g.match_id);
  const b = g.best;
  const surname = b ? b.last_name || (b.name ?? '').split(/\s+/).slice(-1)[0] || '–' : '';
  return (
    <Pressable accessibilityRole="button" onPress={() => openPage(`/match/${g.match_id}`)} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52, paddingVertical: 4, marginHorizontal: -SIDE, paddingHorizontal: SIDE, backgroundColor: going ? colors.going : undefined, opacity: pressed ? 0.55 : 1 })}
      accessibilityLabel={`${t(g.result === 'W' ? 'common.win' : 'common.loss')} ${g.score.team}-${g.score.opponent} ${g.opponent?.name ?? ''}${going ? `. ${t('attend.on')}` : ''}`}>
      {line ? <Rule /> : null}
      <TeamLogo uri={g.opponent?.logo} size={26} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <T v={g.result === 'L' ? 'label' : 'body'} numberOfLines={2}>{g.opponent?.short_name ?? '–'}</T>
        <T v="caption" muted numberOfLines={1}>
          {b ? `${surname}, ${b.points} ${t('stat.pts')}, ${b.rebounds ?? 0} ${t('stat.reb')}, ${b.assists ?? 0} ${t('stat.ast')}` : `${formatDayMonth(g.date)}, ${t(g.is_home ? 'common.home' : 'common.away')}`}
        </T>
      </View>
      <ResultScore result={g.result} score={`${g.score.team}-${g.score.opponent}`} />
    </Pressable>
  );
}

function Form({ team, games }: { team: TeamBrief | null; games: FormGame[] }) {
  const { t } = useTranslation();
  return (
    <View style={{ marginBottom: space.md }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 40 }}>
        <TeamLogo uri={team?.logo} size={22} />
        <T v="label" style={{ flex: 1 }} numberOfLines={1}>{team?.short_name ?? '–'}</T>
      </View>
      {games.length ? games.map((g, i) => <FormRow key={g.match_id} g={g} line={i > 0} />) : <T muted>{t('preview.noGames')}</T>}
    </View>
  );
}

/** Before tip-off: whether you are going and the calendar, the likely result, and two folds: the teams side by side (with this
 * season's meetings) and each team's last five games. */
export function MatchPreview({ m }: { m: Match }) {
  const { t } = useTranslation();
  const q = useMatchPreview(m.id, true);
  if (q.isPending) return <View style={{ gap: space.md, padding: SIDE }}><Skeleton height={20} width="40%" /><Skeleton height={60} /></View>;
  if (!q.data) return <ErrorState onRetry={() => q.refetch()} />;
  const p = q.data;
  const { home, away } = p.standings;
  const teams = { home: m.home.team, away: m.away.team };
  return (
    <>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: SIDE, marginTop: space.md, flexWrap: 'wrap' }}>
        <AttendButton id={m.id} />
        <CalendarButton m={gameOf(m)} />
      </View>
      {p.venue ? <View style={{ paddingHorizontal: SIDE, marginTop: space.sm }}><Pair label={t('preview.arena')} value={p.venue} /></View> : null}
      {p.estimate ? <View style={{ marginTop: space.md }}><Estimate e={p.estimate} home={m.home.team} away={m.away.team} /></View> : null}
      <View style={{ marginTop: space.md }}>
        {home && away ? (
          <Fold title={t('preview.compare')}>
            <Compare home={home} away={away} homeForm={p.form.home} awayForm={p.form.away} teams={teams} />
            <T v="label" style={{ marginTop: space.lg, marginBottom: 4 }}>{t('info.headToHead')}</T>
            {p.head_to_head.length ? p.head_to_head.map((g, i) => <View key={g.id} style={{ marginHorizontal: -SIDE }}><MatchCard m={g} showDate line={i > 0} /></View>) : <T muted>{t('info.noMeeting')}</T>}
          </Fold>
        ) : null}
        <Fold title={t('preview.form')}>
          <Form team={m.home.team} games={p.form.home} />
          <Form team={m.away.team} games={p.form.away} />
        </Fold>
      </View>
    </>
  );
}
