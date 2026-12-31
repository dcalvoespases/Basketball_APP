import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { useEvents, useMatchesWithLive, useNews, usePrefetchMatch } from '@/api/hooks';
import { Fold } from '@/components/Fold';
import { Icon } from '@/components/Icon';
import { Half, Hero } from '@/components/Half';
import { MatchBoard } from '@/components/MatchBoard';
import { MatchCard } from '@/components/MatchViews';
import { EventRow, NewsRow } from '@/components/NewsViews';
import { Heading, Row } from '@/components/Row';
import { Page, useRefresh } from '@/components/Screen';
import { ErrorState, OfflineNotice, Skeleton, SkeletonRows, T } from '@/components/ui';
import { Words } from '@/components/Words';
import { LEAGUE_RULES } from '@/config/leagueRules';
import { buildFeed, type FeedFilter } from '@/lib/feed';
import { formatDate, formatTitle, madridToday } from '@/lib/format';
import { matchDays, seasonProgress } from '@/lib/insights';
import { liveOrToday, nextMatchOf, pickBoard } from '@/lib/matches';
import { openPage } from '@/lib/open';
import { useLang, usePrefs } from '@/state/prefs';
import { useTheme } from '@/theme';
import { SIDE, space } from '@/theme/tokens';

const FILTERS: FeedFilter[] = ['all', 'transfer', 'injury', 'general'];
const FEED_SHOWN = 6;

export default function TodayScreen() {
  const { t } = useTranslation();
  const lang = useLang();
  const { prefs } = usePrefs();
  const { colors } = useTheme();
  const go = <Icon name="chevron" size={18} color={colors.textMuted} />;
  const matches = useMatchesWithLive();
  const [feedOpen, setFeedOpen] = useState(false); // the news is not even loaded until asked for
  const [filter, setFilter] = useState<FeedFilter>('all');
  const events = useEvents(feedOpen);
  const news = useNews(feedOpen);
  const prefetch = usePrefetchMatch();
  const refresh = useRefresh([matches.refetch, ...(feedOpen ? [events.refetch, news.refetch] : [])]);

  const today = madridToday();
  const fav = prefs.favoriteTeamId;
  const all = matches.data;
  const board = useMemo(() => (all ? pickBoard(all, today, fav) : null), [all, today, fav]);
  const rest = useMemo(() => liveOrToday(all ?? [], today).filter((m) => m.id !== board?.id)
    .sort((a, b) => Number(a.state === 'finished') - Number(b.state === 'finished')), [all, today, board?.id]);
  const next = useMemo(() => (all && fav != null ? nextMatchOf(all, fav) : null), [all, fav]);
  const nextDay = useMemo(() => [...matchDays(all ?? []).keys()].sort().find((d) => d > today), [all, today]);
  const progress = useMemo(() => seasonProgress(all ?? []), [all]);
  const feed = useMemo(() => (feedOpen ? buildFeed(events.data?.events ?? [], news.data ?? [], filter) : []), [feedOpen, events.data, news.data, filter]);
  const nextId = next?.id;
  useEffect(() => { if (nextId != null) prefetch(nextId, false); }, [nextId, prefetch]); // ready before the tap

  const cut = LEAGUE_RULES.copa.cutRound;
  const roundLine = progress.done < cut ? t('insight.copaCut', { round: cut }) : t('insight.playoffsAfter', { round: progress.total });
  const date = formatTitle(today, lang, { weekday: 'long', day: 'numeric', month: 'long' });
  const head = <T v="words" accessibilityRole="header" style={{ flex: 1 }}>{date}</T>;

  return (
    <Page flush refresh={refresh}>
      {!all ? (
        <>
          <Half head={head} top><View style={{ alignItems: 'center', paddingTop: 16, paddingBottom: 54 }}>{matches.isError ? null : <Skeleton height={44} width={150} />}</View></Half>
          {matches.isError ? <ErrorState onRetry={() => matches.refetch()} /> : <SkeletonRows n={4} height={52} />}
        </>
      ) : (
        <>
          {board ? (
            <>
              <Half head={head} top />
              <MatchBoard m={board} onPress={() => openPage(`/match/${board.id}`)} />
            </>
          ) : (
            <Half head={head} top><Hero name={t('info.noLive')} /></Half>
          )}

          {rest.length ? (
            <>
              <Heading>{t(board && (board.state === 'live' || board.date === today) ? 'today.also' : 'tabs.today')}</Heading>
              {rest.map((m, i) => <MatchCard key={m.id} m={m} highlightTeam={fav} line={i > 0} />)}
            </>
          ) : !board || (board.state !== 'live' && board.date !== today) ? (
            nextDay ? (
              <View style={{ marginTop: space.lg }}>
                <Row name={t('today.nextDay', { day: formatDate(nextDay, lang, { weekday: 'long', day: 'numeric', month: 'long' }) })} onPress={() => openPage('/calendar')} value={go} />
              </View>
            ) : null
          ) : null}

          {next && next.id !== board?.id && !rest.some((m) => m.id === next.id) ? (
            <>
              <Heading>{t('today.nextGame')}</Heading>
              <MatchCard m={next} highlightTeam={fav} showDate />
            </>
          ) : null}

          <View style={{ marginTop: space.xl }}>
            <Fold title={t('today.latest')} open={feedOpen} onToggle={() => setFeedOpen((v) => !v)} plain>
              <Words<FeedFilter> value={filter} onChange={setFilter} options={FILTERS.map((f) => ({ key: f, label: t(`news.${f}`) }))} />
              {feedOpen && (news.isPending || events.isPending) ? <SkeletonRows n={3} height={72} /> : null}
              {feed.slice(0, FEED_SHOWN).map((i, k) => (i.kind === 'news' ? <NewsRow key={i.key} n={i.news} line={k > 0} /> : <EventRow key={i.key} e={i.event} line={k > 0} />))}
              {feedOpen && !news.isPending && !events.isPending && !feed.length ? <T muted style={{ paddingHorizontal: SIDE }}>{t('info.feedEmpty')}</T> : null}
              {feed.length > FEED_SHOWN ? <Row name={t('common.viewAll')} onPress={() => openPage('/news')} value={go} /> : null}
            </Fold>
            {progress.total ? (
              <Fold title={t('today.round', { done: progress.done, total: progress.total })}>
                <T muted>{roundLine}</T>
              </Fold>
            ) : null}
          </View>
          <OfflineNotice offline={matches.isError || (feedOpen && news.isError)} />
        </>
      )}
    </Page>
  );
}
