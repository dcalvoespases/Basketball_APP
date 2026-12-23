import { useRouter } from 'expo-router';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useMatchPreview } from '@/api/hooks';
import type { FormGame, Match, MatchPreview as Preview, Standing, TeamBrief } from '@/api/types';
import { scoreColors } from '@/lib/colors';
import { formatDayMonth, formatNumber } from '@/lib/format';
import { useLang } from '@/state/prefs';
import { useTheme } from '@/theme';
import { radius, space } from '@/theme/tokens';

import { gameOf } from '@/lib/gcal';
import { AttendButton } from './AttendButton';
import { CalendarButton } from './CalendarButton';
import { PressableScale } from './motion';
import { Avatar, Card, ErrorState, HomeAway, ResultBadge, Section, Skeleton, T, TeamLogo, TeamName } from './ui';

// Home on the left and away on the right, everywhere on the game screen.

type Cell = string | ReactNode;

/** Left value, label, right value; the better side of each row in bold. A value may be a ready-made node. */
export function StatRow({ label, left, right, better, last }: { label: string; left: Cell; right: Cell; better: 'left' | 'right' | null; last: boolean }) {
  const { colors } = useTheme();
  const cell = (v: Cell, side: 'left' | 'right') => (typeof v === 'string'
    ? <T v="label" num color={better === side ? colors.text : colors.textMuted} style={{ textAlign: side, fontWeight: better === side ? '700' : '500' }}>{v}</T>
    : v);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 40, borderBottomWidth: last ? 0 : StyleSheet.hairlineWidth, borderBottomColor: colors.border }}>
      <View style={{ flex: 1, alignItems: 'flex-start' }}>{cell(left, 'left')}</View>
      <T v="caption" muted style={{ flex: 1.4, textAlign: 'center' }}>{label}</T>
      <View style={{ flex: 1, alignItems: 'flex-end' }}>{cell(right, 'right')}</View>
    </View>
  );
}

/** Rows of [label, left text, right text, left value, right value, higher is better]. */
export function StatRows({ rows }: { rows: [string, Cell, Cell, number, number, boolean][] }) {
  return (
    <Card style={{ paddingVertical: space.xs }}>
      {rows.map(([label, l, r, lv, rv, up], i) => (
        <StatRow key={label} label={label} left={l} right={r} last={i === rows.length - 1}
          better={lv === rv ? null : (lv > rv) === up ? 'left' : 'right'} />
      ))}
    </Card>
  );
}

/** The estimated score and win chance: the side expected to win in green, the other in red. */
function Estimate({ e, home, away }: { e: NonNullable<Preview['estimate']>; home: TeamBrief | null; away: TeamBrief | null }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const [hc, ac] = scoreColors(e.home, e.away, colors);
  const [hp, ap] = scoreColors(e.home_win_pct, e.away_win_pct, colors);
  const [hb, ab] = e.home_win_pct === e.away_win_pct ? [colors.track, colors.track]
    : e.home_win_pct > e.away_win_pct ? [colors.win, colors.loss] : [colors.loss, colors.win];
  return (
    <Card style={{ gap: space.md }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.md }}>
        <TeamLogo uri={home?.logo} size={28} />
        <T v="display" num color={hc}>{e.home}</T>
        <T v="title" muted>-</T>
        <T v="display" num color={ac}>{e.away}</T>
        <TeamLogo uri={away?.logo} size={28} />
      </View>
      <View style={{ gap: 6 }} accessible accessibilityLabel={t('preview.winChance', { away: e.away_win_pct, home: e.home_win_pct })}>
        <View style={{ flexDirection: 'row', height: 10, borderRadius: radius.pill, overflow: 'hidden', gap: 2 }}>
          <View style={{ flex: e.home_win_pct || 1, backgroundColor: hb }} />
          <View style={{ flex: e.away_win_pct || 1, backgroundColor: ab }} />
        </View>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <T v="caption" num color={hp} style={{ fontWeight: '700' }}>{e.home_win_pct}%</T>
          <T v="tiny" muted>{t('preview.winChanceLabel')}</T>
          <T v="caption" num color={ap} style={{ fontWeight: '700' }}>{e.away_win_pct}%</T>
        </View>
      </View>
    </Card>
  );
}

function Standings({ home, away, homeForm, awayForm }: { home: Standing; away: Standing; homeForm: FormGame[]; awayForm: FormGame[] }) {
  const { t } = useTranslation();
  const lang = useLang();
  const { colors } = useTheme();
  const pg = (s: Standing, k: 'points_for' | 'points_against') => (s.played ? s[k] / s.played : 0);
  const n1 = (v: number) => formatNumber(v, lang, 1);
  const streak = (s: Standing) => (s.streak.type && s.streak.count ? s.streak.count * (s.streak.type === 'W' ? 1 : -1) : 0);
  const streakCell = (s: Standing) => (s.streak.type && s.streak.count
    ? <T v="label" num color={s.streak.type === 'W' ? colors.plus : colors.minus} style={{ fontWeight: '700' }}>
        {`${t(s.streak.type === 'W' ? 'common.win' : 'common.loss')}${s.streak.count}`}
      </T>
    : '—');
  const wins = (f: FormGame[]) => f.filter((g) => g.result === 'W').length;
  const lastFive = (f: FormGame[]) => (f.length ? (
    <T v="label" num style={{ fontWeight: '700' }}>
      <T v="label" num color={colors.plus} style={{ fontWeight: '700' }}>{`${wins(f)}${t('common.win')}`}</T>
      <T v="label" muted> · </T>
      <T v="label" num color={colors.minus} style={{ fontWeight: '700' }}>{`${f.length - wins(f)}${t('common.loss')}`}</T>
    </T>
  ) : '—');
  const pct = (w: number, l: number) => (w + l ? w / (w + l) : 0);
  return (
    <StatRows rows={[
      [t('preview.position'), `${home.position}º`, `${away.position}º`, home.position, away.position, false],
      [t('preview.record'), `${home.wins}-${home.losses}`, `${away.wins}-${away.losses}`, pct(home.wins, home.losses), pct(away.wins, away.losses), true],
      [t('preview.last5'), lastFive(homeForm), lastFive(awayForm), wins(homeForm), wins(awayForm), true],
      [t('preview.scored'), n1(pg(home, 'points_for')), n1(pg(away, 'points_for')), pg(home, 'points_for'), pg(away, 'points_for'), true],
      [t('preview.allowed'), n1(pg(home, 'points_against')), n1(pg(away, 'points_against')), pg(home, 'points_against'), pg(away, 'points_against'), false],
      [t('preview.streak'), streakCell(home), streakCell(away), streak(home), streak(away), true],
    ]} />
  );
}

/** One of a team's last games: result, venue and rival, the best player's line, and the score with the team's own
 * points in orange so it's clear which number is theirs. */
function FormRow({ g, last }: { g: FormGame; last: boolean }) {
  const { t } = useTranslation();
  const router = useRouter();
  const { colors } = useTheme();
  const b = g.best;
  const surname = b ? b.last_name || (b.name ?? '').split(/\s+/).slice(-1)[0] || '—' : '';
  return (
    <PressableScale scaleTo={0.99} accessibilityRole="button" onPress={() => router.push(`/match/${g.match_id}`)}
      accessibilityLabel={`${t(g.result === 'W' ? 'common.win' : 'common.loss')} ${g.score.team}-${g.score.opponent} ${g.opponent?.name ?? ''}`}
      style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 60, paddingVertical: 8,
        borderBottomWidth: last ? 0 : StyleSheet.hairlineWidth, borderBottomColor: colors.border }}>
      <ResultBadge result={g.result} />
      <View style={{ flex: 1, gap: 4 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <TeamLogo uri={g.opponent?.logo} size={18} />
          <TeamName team={g.opponent} />
          <HomeAway home={g.is_home} />
        </View>
        {b ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Avatar uri={b.photo} name={b.name ?? '?'} size={28} />
            <View style={{ flex: 1, gap: 1 }}>
              <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 5 }}>
                {b.number ? <T v="tiny" num muted>{b.number}</T> : null}
                <T v="caption" numberOfLines={1} style={{ flexShrink: 1, fontWeight: '600' }}>{surname}</T>
              </View>
              <T v="tiny" num muted numberOfLines={1}>
                {`${b.points} ${t('stat.pts')} · ${b.assists ?? 0} ${t('stat.ast')} · ${b.rebounds ?? 0} ${t('stat.reb')}`}
              </T>
            </View>
          </View>
        ) : <T v="caption" muted numberOfLines={1}>{formatDayMonth(g.date)}</T>}
      </View>
      <T v="label" num>
        <T v="label" num color={colors.accent} style={{ fontWeight: '700' }}>{g.score.team}</T>
        <T v="label" muted>-</T>
        <T v="label" num muted>{g.score.opponent}</T>
      </T>
    </PressableScale>
  );
}

/** One dot per recent game: green for a win, red for a loss. */
export function FormDots({ games, size = 9 }: { games: { result: 'W' | 'L' }[]; size?: number }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: 'row', gap: 4 }} accessible accessibilityLabel={games.map((g) => t(g.result === 'W' ? 'common.win' : 'common.loss')).join(', ')}>
      {games.map((g, i) => <View key={i} style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: g.result === 'W' ? colors.win : colors.loss }} />)}
    </View>
  );
}

function Form({ team, games }: { team: TeamBrief | null; games: FormGame[] }) {
  const { t } = useTranslation();
  return (
    <Card style={{ paddingVertical: space.sm }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingBottom: space.xs }}>
        <TeamLogo uri={team?.logo} size={22} />
        <View style={{ flex: 1, flexDirection: 'row' }}><TeamName team={team} /></View>
        <FormDots games={[...games].reverse()} />
      </View>
      {games.length ? games.map((g, i) => <FormRow key={g.match_id} g={g} last={i === games.length - 1} />)
        : <T v="caption" muted>{t('preview.noGames')}</T>}
    </Card>
  );
}

/** Before tip-off: whether you are going, add to calendar, estimated result, standings side by side and each team's last five games. */
export function MatchPreview({ m }: { m: Match }) {
  const { t } = useTranslation();
  const q = useMatchPreview(m.id, true);
  if (q.isPending) return <View style={{ gap: space.md, marginTop: space.md }}><Skeleton height={44} /><Skeleton height={160} /><Skeleton height={260} /></View>;
  if (!q.data) return <ErrorState onRetry={() => q.refetch()} />;
  const p = q.data;
  const { home, away } = p.standings;
  return (
    <>
      <View style={{ marginTop: space.sm, flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.xs }}>
        <AttendButton id={m.id} />
        <T v="caption" muted style={{ flex: 1, textAlign: 'right' }}>{p.venue ?? ''}</T>
        <CalendarButton m={gameOf(m)} />
      </View>
      {p.estimate ? (
        <Section title={t('preview.estimate')}>
          <Estimate e={p.estimate} home={m.home.team} away={m.away.team} />
        </Section>
      ) : null}
      {home && away ? <Section title={t('preview.standings')}><Standings home={home} away={away} homeForm={p.form.home} awayForm={p.form.away} /></Section> : null}
      <Section title={t('preview.form')}>
        <View style={{ gap: space.md }}>
          <Form team={m.home.team} games={p.form.home} />
          <Form team={m.away.team} games={p.form.away} />
        </View>
      </Section>
    </>
  );
}
