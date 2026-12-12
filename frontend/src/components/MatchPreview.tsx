import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useMatchPreview } from '@/api/hooks';
import type { FormGame, Match, MatchPreview as Preview, Standing, TeamBrief } from '@/api/types';
import { formatDate, formatNumber, shortName } from '@/lib/format';
import { useLang } from '@/state/prefs';
import { useTheme } from '@/theme';
import { radius, space } from '@/theme/tokens';

import { CalendarButton } from './CalendarButton';
import { MatchCard } from './MatchViews';
import { PressableScale } from './motion';
import { Avatar, Card, ErrorState, HomeAway, ResultBadge, Section, Skeleton, T, TeamLogo } from './ui';

// Away on the left and home on the right, as in the scoreboard above.

/** Away value, label, home value; the better side of each row in bold. */
export function StatRow({ label, away, home, better, last }: { label: string; away: string; home: string; better: 'away' | 'home' | null; last: boolean }) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 40, borderBottomWidth: last ? 0 : StyleSheet.hairlineWidth, borderBottomColor: colors.border }}>
      <T v="label" num color={better === 'away' ? colors.text : colors.textMuted} style={{ flex: 1, fontWeight: better === 'away' ? '700' : '500' }}>{away}</T>
      <T v="caption" muted style={{ flex: 1.4, textAlign: 'center' }}>{label}</T>
      <T v="label" num color={better === 'home' ? colors.text : colors.textMuted} style={{ flex: 1, textAlign: 'right', fontWeight: better === 'home' ? '700' : '500' }}>{home}</T>
    </View>
  );
}

/** Rows of [label, away text, home text, away value, home value, higher is better]. */
export function StatRows({ rows }: { rows: [string, string, string, number, number, boolean][] }) {
  return (
    <Card style={{ paddingVertical: space.xs }}>
      {rows.map(([label, a, h, av, hv, up], i) => (
        <StatRow key={label} label={label} away={a} home={h} last={i === rows.length - 1}
          better={av === hv ? null : (av > hv) === up ? 'away' : 'home'} />
      ))}
    </Card>
  );
}

function Estimate({ e, away, home }: { e: NonNullable<Preview['estimate']>; away: TeamBrief | null; home: TeamBrief | null }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <Card style={{ gap: space.md }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.md }}>
        <TeamLogo uri={away?.logo} size={28} />
        <T v="display" num color={e.away > e.home ? colors.accent : colors.text}>{e.away}</T>
        <T v="title" muted>-</T>
        <T v="display" num color={e.home > e.away ? colors.accent : colors.text}>{e.home}</T>
        <TeamLogo uri={home?.logo} size={28} />
      </View>
      <View style={{ gap: 6 }} accessible accessibilityLabel={t('preview.winChance', { away: e.away_win_pct, home: e.home_win_pct })}>
        <View style={{ flexDirection: 'row', height: 10, borderRadius: radius.pill, overflow: 'hidden', gap: 2 }}>
          <View style={{ flex: e.away_win_pct || 1, backgroundColor: colors.away }} />
          <View style={{ flex: e.home_win_pct || 1, backgroundColor: colors.home }} />
        </View>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <T v="caption" num color={colors.away}>{e.away_win_pct}%</T>
          <T v="tiny" muted>{t('preview.winChanceLabel')}</T>
          <T v="caption" num color={colors.home}>{e.home_win_pct}%</T>
        </View>
      </View>
    </Card>
  );
}

function Standings({ away, home }: { away: Standing; home: Standing }) {
  const { t } = useTranslation();
  const lang = useLang();
  const pg = (s: Standing, k: 'points_for' | 'points_against') => (s.played ? s[k] / s.played : 0);
  const n1 = (v: number) => formatNumber(v, lang, 1);
  const streak = (s: Standing) => (s.streak.type && s.streak.count ? s.streak.count * (s.streak.type === 'W' ? 1 : -1) : 0);
  const streakText = (s: Standing) => (s.streak.type && s.streak.count ? `${t(s.streak.type === 'W' ? 'common.win' : 'common.loss')}${s.streak.count}` : '—');
  const pct = (w: number, l: number) => (w + l ? w / (w + l) : 0);
  return (
    <StatRows rows={[
      [t('preview.position'), `${away.position}º`, `${home.position}º`, away.position, home.position, false],
      [t('preview.record'), `${away.wins}-${away.losses}`, `${home.wins}-${home.losses}`, pct(away.wins, away.losses), pct(home.wins, home.losses), true],
      [t('preview.venueRecord'), `${away.away.wins}-${away.away.losses}`, `${home.home.wins}-${home.home.losses}`,
        pct(away.away.wins, away.away.losses), pct(home.home.wins, home.home.losses), true],
      [t('preview.scored'), n1(pg(away, 'points_for')), n1(pg(home, 'points_for')), pg(away, 'points_for'), pg(home, 'points_for'), true],
      [t('preview.allowed'), n1(pg(away, 'points_against')), n1(pg(home, 'points_against')), pg(away, 'points_against'), pg(home, 'points_against'), false],
      [t('preview.streak'), streakText(away), streakText(home), streak(away), streak(home), true],
    ]} />
  );
}

function FormRow({ g, last }: { g: FormGame; last: boolean }) {
  const { t } = useTranslation();
  const lang = useLang();
  const router = useRouter();
  const { colors } = useTheme();
  const win = g.result === 'W';
  return (
    <PressableScale scaleTo={0.99} accessibilityRole="button" onPress={() => router.push(`/match/${g.match_id}`)}
      accessibilityLabel={`${t(win ? 'common.win' : 'common.loss')} ${g.score.team}-${g.score.opponent} ${g.opponent?.name ?? ''}`}
      style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 58, paddingVertical: 6,
        borderBottomWidth: last ? 0 : StyleSheet.hairlineWidth, borderBottomColor: colors.border }}>
      <ResultBadge result={g.result} />
      <View style={{ flex: 1, gap: 2 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <HomeAway home={g.is_home} />
          <TeamLogo uri={g.opponent?.logo} size={18} />
          <T v="label" numberOfLines={1} style={{ flexShrink: 1 }}>{g.opponent?.short_name ?? '—'}</T>
        </View>
        {g.best ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
            <Avatar uri={g.best.photo} name={g.best.name ?? '?'} size={18} />
            <T v="tiny" muted numberOfLines={1} style={{ flexShrink: 1 }}>
              {t('preview.best', { name: `${g.best.number ? `${g.best.number} ` : ''}${shortName(g.best.name ?? '—')}`, val: g.best.valuation, pts: g.best.points })}
            </T>
          </View>
        ) : <T v="tiny" muted numberOfLines={1}>{formatDate(g.date, lang)}</T>}
      </View>
      <T v="label" num>{g.score.team}-{g.score.opponent}</T>
    </PressableScale>
  );
}

function Form({ team, games }: { team: TeamBrief | null; games: FormGame[] }) {
  const { t } = useTranslation();
  const wins = games.filter((g) => g.result === 'W').length;
  return (
    <Card style={{ paddingVertical: space.sm }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingBottom: space.xs }}>
        <TeamLogo uri={team?.logo} size={22} />
        <T v="label" numberOfLines={1} style={{ flex: 1 }}>{team?.short_name ?? '—'}</T>
        <T v="caption" num muted>{`${wins}-${games.length - wins}`}</T>
      </View>
      {games.length ? games.map((g, i) => <FormRow key={g.match_id} g={g} last={i === games.length - 1} />)
        : <T v="caption" muted>{t('preview.noGames')}</T>}
    </Card>
  );
}

/** Before tip-off: add to calendar, estimated result, standings side by side, earlier meetings and form. */
export function MatchPreview({ m }: { m: Match }) {
  const { t } = useTranslation();
  const lang = useLang();
  const q = useMatchPreview(m.id, true);
  if (q.isPending) return <View style={{ gap: space.md, marginTop: space.md }}><Skeleton height={56} /><Skeleton height={160} /><Skeleton height={260} /></View>;
  if (!q.data) return <ErrorState onRetry={() => q.refetch()} />;
  const p = q.data;
  const { home, away } = p.standings;
  return (
    <>
      <View style={{ marginTop: space.md, gap: space.sm }}>
        <CalendarButton m={m} wide />
        {p.venue ? <T v="caption" muted style={{ textAlign: 'center' }}>{p.venue}</T> : null}
      </View>
      {p.estimate ? (
        <Section title={t('preview.estimate')} hint={t('preview.estimateHint', { n: p.estimate.games, adv: formatNumber(p.estimate.home_advantage, lang, 1) })}>
          <Estimate e={p.estimate} away={m.away.team} home={m.home.team} />
        </Section>
      ) : null}
      {home && away ? <Section title={t('preview.standings')}><Standings away={away} home={home} /></Section> : null}
      <Section title={t('preview.h2h')}>
        {p.head_to_head.length
          ? <View style={{ gap: space.sm }}>{p.head_to_head.map((h) => <MatchCard key={h.id} m={h} showDate />)}</View>
          : <Card><T v="caption" muted>{t('preview.noH2H')}</T></Card>}
      </Section>
      <Section title={t('preview.form')} hint={t('preview.formHint')}>
        <View style={{ gap: space.md }}>
          <Form team={m.away.team} games={p.form.away} />
          <Form team={m.home.team} games={p.form.home} />
        </View>
      </Section>
    </>
  );
}
