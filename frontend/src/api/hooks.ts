import { keepPreviousData, useQueries, useQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useRef } from 'react';

import { api } from './client';
import type {
  ApiEvent, CalendarEntry, FormerPlayer, GameRow, Match, MatchDetail, MatchPreview, NewsItem, Player, RosterPlayer, Standing, TeamBrief, TeamDetail,
} from './types';
import { liveEnded, withLive } from '@/lib/matches';
import { useLang } from '@/state/prefs';

const MIN = 60_000;
const opts = { placeholderData: keepPreviousData } as const;

export const useStandings = () =>
  useQuery({ queryKey: ['standings'], queryFn: () => api<Standing[]>('/standings'), staleTime: 2 * MIN, refetchInterval: 5 * MIN });

export const useTeams = () =>
  useQuery({ queryKey: ['teams'], queryFn: () => api<TeamBrief[]>('/teams'), staleTime: 60 * MIN });

export const useTeam = (id: number) =>
  useQuery({ queryKey: ['team', id], queryFn: () => api<TeamDetail>(`/teams/${id}`), staleTime: 5 * MIN });

/** Every match of the season (about 300 rows): drives today strip, results, form and head to head. */
export function useAllMatches() {
  const lang = useLang();
  return useQuery({
    queryKey: ['matches', 'all', lang], queryFn: () => api<Match[]>('/matches', { limit: 400, lang }),
    staleTime: 2 * MIN, refetchInterval: 5 * MIN, ...opts,
  });
}

/** Cheap query polled while the app is open so live scores stay fresh. */
export function useLiveMatches() {
  const lang = useLang();
  return useQuery({
    queryKey: ['matches', 'live', lang], queryFn: () => api<Match[]>('/matches', { status: 'live', lang }),
    staleTime: 10_000, refetchInterval: 20_000, ...opts,
  });
}

/** All matches with live scores kept fresh: the live list polls every 20 s and replaces the same games;
 *  when a game leaves the live list (it just ended) the full list is reloaded at once for its final score. */
/** One match with the full box score; refreshed every 15 s while it is live. */
export function useMatch(id: number) {
  const lang = useLang();
  return useQuery({
    queryKey: ['match', id, lang], queryFn: () => api<MatchDetail>(`/matches/${id}`, { lang }),
    staleTime: 10_000, ...opts,
    refetchInterval: (q) => (q.state.data?.state === 'live' ? 15_000 : false),
  });
}

export function useMatchPreview(id: number, enabled: boolean) {
  const lang = useLang();
  return useQuery({
    queryKey: ['match', id, 'preview', lang], queryFn: () => api<MatchPreview>(`/matches/${id}/preview`, { lang }),
    staleTime: 5 * MIN, enabled, ...opts,
  });
}

export function useMatchesWithLive() {
  const all = useAllMatches();
  const live = useLiveMatches();
  const ids = useMemo(() => (live.data ?? []).map((m) => m.id), [live.data]);
  const before = useRef<number[]>([]);
  const { refetch: refetchAll } = all;
  useEffect(() => {
    if (liveEnded(before.current, ids)) refetchAll();
    before.current = ids;
  }, [ids, refetchAll]);
  const data = useMemo(() => (all.data ? withLive(all.data, live.data ?? []) : undefined), [all.data, live.data]);
  return {
    data, isPending: all.isPending, isError: all.isError,
    refetch: () => Promise.all([all.refetch(), live.refetch()]),
  };
}

export function useEvents() {
  const lang = useLang();
  return useQuery({
    queryKey: ['events', lang], queryFn: () => api<{ events: ApiEvent[] }>('/events', { limit: 100, lang }),
    staleTime: MIN, refetchInterval: 2 * MIN, ...opts,
  });
}

export function useNews() {
  const lang = useLang();
  return useQuery({
    queryKey: ['news', lang], queryFn: () => api<NewsItem[]>('/news', { limit: 100, lang }),
    staleTime: 2 * MIN, refetchInterval: 5 * MIN, ...opts,
  });
}

export function useTeamNews(id: number) {
  const lang = useLang();
  return useQuery({
    queryKey: ['team', id, 'news', lang], queryFn: () => api<NewsItem[]>(`/teams/${id}/news`, { limit: 50, lang }),
    staleTime: 2 * MIN, ...opts,
  });
}

/** News that name one player; the player screen hides its News tab when this is empty. */
export function usePlayerNews(id: number) {
  const lang = useLang();
  return useQuery({
    queryKey: ['player', id, 'news', lang], queryFn: () => api<NewsItem[]>('/news', { player: id, limit: 30, lang }),
    staleTime: 2 * MIN, ...opts,
  });
}

export function useCalendar(id: number) {
  const lang = useLang();
  return useQuery({
    queryKey: ['team', id, 'calendar', lang], queryFn: () => api<CalendarEntry[]>(`/teams/${id}/calendar`, { lang }),
    staleTime: 2 * MIN, ...opts,
    // poll like the live list only while one of this team's games is on
    refetchInterval: (q) => (q.state.data?.some((e) => e.state === 'live') ? 20_000 : false),
  });
}

export function useFormerPlayers(id: number) {
  const lang = useLang();
  return useQuery({
    queryKey: ['team', id, 'former', lang], queryFn: () => api<FormerPlayer[]>(`/teams/${id}/former`, { lang }),
    staleTime: 10 * MIN, ...opts,
  });
}

export function useRoster(id: number) {
  const lang = useLang();
  return useQuery({
    queryKey: ['team', id, 'roster', lang], queryFn: () => api<RosterPlayer[]>(`/teams/${id}/roster`, { lang }),
    staleTime: 10 * MIN, ...opts,
  });
}

export function usePlayer(id: number) {
  const lang = useLang();
  return useQuery({
    queryKey: ['player', id, lang], queryFn: () => api<Player>(`/players/${id}`, { lang }),
    staleTime: 5 * MIN, ...opts,
  });
}

export const usePlayerGames = (id: number, enabled: boolean) =>
  useQuery({ queryKey: ['player', id, 'games'], queryFn: () => api<GameRow[]>(`/players/${id}/games`), staleTime: 5 * MIN, enabled });

/** All rosters at once (18 small requests), only fetched when the Leaders section is open. */
export function useAllRosters(teamIds: number[], enabled: boolean) {
  const lang = useLang();
  return useQueries({
    queries: teamIds.map((id) => ({
      queryKey: ['team', id, 'roster', lang], queryFn: () => api<RosterPlayer[]>(`/teams/${id}/roster`, { lang }),
      staleTime: 30 * MIN, enabled,
    })),
  });
}
