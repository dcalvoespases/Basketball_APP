import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, View } from 'react-native';

import { useEvents, useMatchesWithLive, useNews, useStandings } from '@/api/hooks';
import type { Match, Standing } from '@/api/types';
import { FormStrip, RollingNumber, SegmentBar, TickRing } from '@/components/Charts';
import { Icon } from '@/components/Icon';
import { MatchCard } from '@/components/MatchViews';
import { PressableScale, Swap } from '@/components/motion';
import { NextMatchCard } from '@/components/NextMatch';
import { EventRow, NewsRow } from '@/components/NewsViews';
import { Page, TabHeader, useRefresh } from '@/components/Screen';
import { Card, EmptyState, ErrorState, OfflineNotice, Section, Skeleton, SkeletonRows, T, Segmented, TeamLogo, TeamName } from '@/components/ui';
import { LEAGUE_RULES } from '@/config/leagueRules';
import { buildFeed, type FeedFilter } from '@/lib/feed';
import { formatDate, formatNumber, madridToday } from '@/lib/format';
import { matchDays, seasonProgress, tableStatus } from '@/lib/insights';
import { liveOrToday, teamForm } from '@/lib/matches';
import { useProgressive } from '@/lib/progressive';
import { useLang, usePrefs } from '@/state/prefs';
import { useTheme } from '@/theme';
import { space, touch } from '@/theme/tokens';

/** One hero number for your team: its win share as a ring of ticks, the record inside, what it means beside it. */
function TeamHero({ teamId, standings, matches }: { teamId: number; standings: Standing[]; matches: Match[] }) {
  const { t } = useTranslation();
  const lang = useLang();
  const router = useRouter();
  const { colors } = useTheme();
  const s = tableStatus(standings, teamId);
  const row = standings.find((r) => r.team.id === teamId);
  if (!s || !row) return null;
  return (
    <Card onPress={() => router.push(`/team/${teamId}`)} label={row.team.name} style={{ flexDirection: 'row', alignItems: 'center', gap: space.lg }}>
      <TickRing value={s.winPct} size={136} color={colors.win} rest={row.played ? colors.loss : undefined} label={t('insight.winShare', { pct: formatNumber(s.winPct * 100, lang) })}>
        <RollingNumber v="title" num value={s.winPct * 100} format={(n) => `${formatNumber(n, lang)}%`} style={{ fontSize: 22, lineHeight: 26 }} />
        <T v="tiny" muted>{t('insight.wins')}</T>
      </TickRing>
      <View style={{ flex: 1, gap: 6 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
          <TeamLogo uri={row.team.logo} size={26} />
          <View style={{ flex: 1, flexDirection: 'row' }}><TeamName team={row.team} /></View>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: space.sm }}>
          <T v="display" num>{s.wins}-{s.losses}</T>
          <T v="label" color={colors.accent}>#{s.position}</T>
        </View>
        <FormStrip form={teamForm(matches, teamId)} />
      </View>
    </Card>
  );
}

/** How far the regular season has gone: rounds played on a tick ring (hero) or a thin bar (when your team is the hero). */
function SeasonCard({ matches, hero }: { matches: Match[]; hero: boolean }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const p = seasonProgress(matches);
  if (!p.total) return null;
  const toCopa = LEAGUE_RULES.copa.cutRound - p.done;
  const line = toCopa > 0 ? t('insight.copaIn', { count: toCopa, round: LEAGUE_RULES.copa.cutRound }) : t('insight.seasonLeft', { count: p.total - p.done });
  if (!hero) {
    return (
      <Card style={{ gap: space.sm }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
          <T v="label">{t('insight.season')}</T>
          <T v="caption" num muted>{t('insight.roundsOf', { done: p.done, total: p.total })}</T>
        </View>
        <SegmentBar parts={[{ value: p.done, color: colors.accentFill }, { value: p.total - p.done, color: colors.track }]} />
        <T v="caption" muted>{line}</T>
      </Card>
    );
  }
  return (
    <Card style={{ flexDirection: 'row', alignItems: 'center', gap: space.lg }}>
      <TickRing value={p.done / p.total} ticks={p.total * 2} size={136} label={t('insight.roundsOf', { done: p.done, total: p.total })}>
        <T v="title" num style={{ fontSize: 22, lineHeight: 26 }}>{p.done}/{p.total}</T>
        <T v="tiny" muted>{t('insight.rounds')}</T>
      </TickRing>
      <View style={{ flex: 1, gap: 6 }}>
        <T v="label">{t('insight.season')}</T>
        <T v="caption">{line}</T>
        <T v="caption" muted>{t('insight.pickTeam')}</T>
      </View>
    </Card>
  );
}

const FILTERS: FeedFilter[] = ['all', 'transfer', 'injury', 'general'];

export default function TodayScreen() {
  const { t } = useTranslation();
  const lang = useLang();
  const router = useRouter();
  const { colors } = useTheme();
  const { prefs } = usePrefs();
  const matches = useMatchesWithLive();
  const events = useEvents();
  const news = useNews();
  const standings = useStandings();
  const refresh = useRefresh([matches.refetch, events.refetch, news.refetch, standings.refetch]);

  const today = madridToday();
  const strip = useMemo(() => liveOrToday(matches.data ?? [], today), [matches.data, today]);
  const nextDay = useMemo(() => [...matchDays(matches.data ?? []).keys()].sort().find((d) => d > today), [matches.data, today]);
  const [filter, setFilter] = useState<FeedFilter>('all');
  const feed = useMemo(() => buildFeed(events.data?.events ?? [], news.data ?? [], filter).slice(0, 40), [events.data, news.data, filter]);
  const shownFeed = useProgressive(feed.length, 6, 6, filter);
  const fav = prefs.favoriteTeamId;
  const all = matches.data;
  const ready = all && standings.data;

  return (
    <View style={{ flex: 1 }}>
      <TabHeader title={t('today.title')} subtitle={formatDate(today, lang, { weekday: 'long', day: 'numeric', month: 'long' })} refresh={refresh} />
      <Page refresh={refresh}>
        {!ready ? (matches.isError || standings.isError ? <ErrorState onRetry={() => { matches.refetch(); standings.refetch(); }} /> : <Skeleton height={168} radiusPx={22} />) : (
          <Swap k="ready" style={{ gap: space.md }}>
            {fav ? <TeamHero teamId={fav} standings={standings.data} matches={all} /> : null}
            <SeasonCard matches={all} hero={!fav} />
          </Swap>
        )}

        <Section title={t('info.liveToday')} hint={strip.length ? t('today.gamesToday', { count: strip.length }) : undefined}>
          {strip.length ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm, paddingHorizontal: space.xs }} style={{ marginHorizontal: -space.xs }}>
              {strip.map((m) => <MatchCard key={m.id} m={m} width={284} highlightTeam={fav} />)}
            </ScrollView>
          ) : (
            <PressableScale accessibilityRole="button" onPress={() => router.push('/calendar')}
              style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: touch + 12, paddingHorizontal: space.lg, borderRadius: 22, borderWidth: 1, borderColor: colors.border, borderStyle: 'dashed' }}>
              <Icon name="calendar" size={18} color={colors.textMuted} />
              <T muted style={{ flex: 1 }}>{nextDay ? t('today.nextDay', { day: formatDate(nextDay, lang, { weekday: 'long', day: 'numeric', month: 'long' }) }) : t('info.noLive')}</T>
              <Icon name="chevron" size={18} color={colors.accent} />
            </PressableScale>
          )}
        </Section>

        {fav && ready ? (
          <View style={{ marginTop: space.xl }}><NextMatchCard teamId={fav} matches={all} standings={standings.data} /></View>
        ) : null}

        <Section title={t('today.latest')} right={(
          <PressableScale accessibilityRole="link" onPress={() => router.push('/news')} style={{ minHeight: touch, justifyContent: 'center' }}>
            <T v="label" color={colors.accent}>{t('common.viewAll')}</T>
          </PressableScale>
        )}>
          <Segmented<FeedFilter> value={filter} onChange={setFilter} options={FILTERS.map((f) => ({ key: f, label: t(`news.${f}`) }))} />
          {feed.length === 0 && (news.isPending || events.isPending) ? <SkeletonRows n={4} height={72} />
            : feed.length === 0 ? <EmptyState text={t('info.feedEmpty')} />
            : <Swap k={filter} style={{ gap: space.sm, marginTop: space.xs }}>{feed.slice(0, shownFeed).map((i) => i.kind === 'news' ? <NewsRow key={i.key} n={i.news} compact /> : <EventRow key={i.key} e={i.event} />)}</Swap>}
        </Section>
        <OfflineNotice offline={matches.isError || news.isError} />
      </Page>
    </View>
  );
}
