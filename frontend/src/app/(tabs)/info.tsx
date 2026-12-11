import { useQueryClient } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, View } from 'react-native';

import { useAllMatches, useEvents, useLiveMatches, useNews, useStandings } from '@/api/hooks';
import type { Match } from '@/api/types';
import { LeadersView } from '@/components/Leaders';
import { MatchRow, MatchStripCard } from '@/components/MatchViews';
import { NextMatchCard } from '@/components/NextMatch';
import { EventRow, NewsRow } from '@/components/NewsViews';
import { Page, TabHeader, useRefresh } from '@/components/Screen';
import { Chip, EmptyState, ErrorState, Section, Segmented, SkeletonRows, T, OfflineNotice } from '@/components/ui';
import { madridToday, formatDate } from '@/lib/format';
import { buildFeed, type FeedFilter } from '@/lib/feed';
import { groupByRound, liveOrToday } from '@/lib/matches';
import { useLang, usePrefs } from '@/state/prefs';
import { space } from '@/theme/tokens';

type Mode = 'feed' | 'matches' | 'leaders';
const FILTERS: FeedFilter[] = ['all', 'trade', 'injury', 'match'];

function MatchesView({ matches }: { matches: Match[] }) {
  const { t } = useTranslation();
  const { prefs } = usePrefs();
  const upcoming = useMemo(() => matches.filter((m) => m.state === 'scheduled' || m.state === 'live').slice(0, 20), [matches]);
  const recent = useMemo(() => matches.filter((m) => m.state === 'finished').reverse().slice(0, 40), [matches]);
  const render = (list: Match[]) => groupByRound(list).map((g) => (
    <View key={g.round} style={{ marginBottom: space.md }}>
      <T v="label" muted style={{ marginBottom: 2, paddingHorizontal: space.xs }}>{t('common.round', { n: g.round })}</T>
      {g.matches.map((m) => <MatchRow key={m.id} m={m} highlightTeam={prefs.favoriteTeamId} />)}
    </View>
  ));
  return (
    <>
      <Section title={t('info.upcoming')}>{upcoming.length ? render(upcoming) : <EmptyState text={t('common.empty')} />}</Section>
      <Section title={t('info.recent')}>{recent.length ? render(recent) : <EmptyState text={t('common.empty')} />}</Section>
    </>
  );
}

export default function InfoScreen() {
  const { t } = useTranslation();
  const lang = useLang();
  const { prefs } = usePrefs();
  const [mode, setMode] = useState<Mode>('feed');
  const [filter, setFilter] = useState<FeedFilter>('all');
  const matches = useAllMatches();
  const live = useLiveMatches();
  const events = useEvents();
  const news = useNews();
  const standings = useStandings();
  const qc = useQueryClient();
  const refresh = useRefresh([matches.refetch, live.refetch, events.refetch, news.refetch, standings.refetch,
    () => qc.refetchQueries({ queryKey: ['team'], type: 'active' })]); // team queries are only mounted on the Leaders view

  const today = madridToday();
  const strip = useMemo(() => {
    const all = liveOrToday(matches.data ?? [], today);
    const liveNow = live.data ?? [];
    const ids = new Set(liveNow.map((m) => m.id));
    return [...liveNow, ...all.filter((m) => !ids.has(m.id))];
  }, [matches.data, live.data, today]);
  const feed = useMemo(() => buildFeed(events.data?.events ?? [], news.data ?? [], filter), [events.data, news.data, filter]);
  const failed = (events.isError && !events.data) || (news.isError && !news.data);

  return (
    <View style={{ flex: 1 }}>
      <TabHeader title={t('info.title')} refresh={refresh} />
      <Page refresh={refresh}>
        <Section title={`${t('info.liveToday')} · ${formatDate(today, lang, { year: undefined })}`}>
          {strip.length ? (
            <ScrollView horizontal bounces showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.md, paddingVertical: space.md, paddingHorizontal: space.xs }} style={{ marginVertical: -space.md }}>
              {strip.map((m) => <MatchStripCard key={m.id} m={m} />)}
            </ScrollView>
          ) : <T muted style={{ paddingHorizontal: space.xs }}>{t('info.noLive')}</T>}
        </Section>

        {prefs.favoriteTeamId && matches.data && standings.data ? (
          <View style={{ marginTop: space.lg }}><NextMatchCard teamId={prefs.favoriteTeamId} matches={matches.data} standings={standings.data} /></View>
        ) : null}

        <View style={{ marginTop: space.lg }}>
          <Segmented<Mode> value={mode} onChange={setMode} options={[
            { key: 'feed', label: t('info.feed') }, { key: 'matches', label: t('info.matches') }, { key: 'leaders', label: t('info.leaders') }]} />
        </View>

        {mode === 'feed' && (
          <>
            <ScrollView horizontal bounces showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm, paddingVertical: space.md }}>
              {FILTERS.map((f) => <Chip key={f} label={t(`info.filter.${f}`)} active={filter === f} onPress={() => setFilter(f)} />)}
            </ScrollView>
            {events.isPending || news.isPending ? <SkeletonRows n={5} height={92} />
              : failed ? <ErrorState onRetry={() => { events.refetch(); news.refetch(); }} />
              : feed.length === 0 ? <EmptyState text={t('info.feedEmpty')} />
              : <View style={{ gap: space.sm }}>{feed.map((i) => i.kind === 'news' ? <NewsRow key={i.key} n={i.news} /> : <EventRow key={i.key} e={i.event} />)}</View>}
            <OfflineNotice offline={events.isError || news.isError} />
          </>
        )}
        {mode === 'matches' && (matches.isPending ? <SkeletonRows n={6} /> : matches.data ? <MatchesView matches={matches.data} /> : <ErrorState onRetry={() => matches.refetch()} />)}
        {mode === 'leaders' && <LeadersView />}
      </Page>
    </View>
  );
}
