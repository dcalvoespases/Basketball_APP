import { focusManager, keepPreviousData, useQuery, useQueryClient, type QueryClient, type QueryKey } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useRef } from 'react';

import { api } from './client';
import type {
  LeaderEntry,
  ApiEvent, CalendarEntry, FormerPlayer, GameRow, Match, MatchDetail, MatchPreview, NewsItem, Player, RosterPlayer, Standing, TeamBrief, TeamDetail,
} from './types';
import { liveEnded, withLive, type LeaderStat } from '@/lib/matches';
import { useLang } from '@/state/prefs';

const MIN = 60_000;

/** Queries that show live game data: refetched the moment the backend reports a change. */
export const isLiveKey = (k: QueryKey) =>
  k[0] === 'match' || k[0] === 'events' || (k[0] === 'matches' && k[1] === 'live') || (k[0] === 'team' && k[2] === 'calendar');

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Shows the live games that came with the backend's answer at once, then refetches what they do not carry (box score,
 *  counters, events). A backend that sends no games makes everything live refetch. */
export async function applyLive(qc: QueryClient, lang: string, games?: Match[]) {
  if (games) {
    const list = ['matches', 'live', lang];
    const open = games.map((g) => ({ g, key: ['match', g.id, lang] })).filter(({ key }) => qc.getQueryData(key));
    // an older answer still on its way must not put the previous score back
    await Promise.all([list, ...open.map(({ key }) => key)].map((queryKey) => qc.cancelQueries({ queryKey, exact: true })));
    qc.setQueryData(list, games);
    for (const { g, key } of open) qc.setQueryData<MatchDetail>(key, (old) => old && { ...old, ...g });
  }
  await qc.invalidateQueries({ predicate: (q) => isLiveKey(q.queryKey) && !(games && q.queryKey[1] === 'live') });
}

/** Keeps one request open to the backend, which answers as soon as a live game changes (score, clock, quarter,
 *  box score) and brings the live games along, so the score is on screen without asking again. While no game is
 *  on it only checks every 30 s, and nothing runs while the app is in the background. */
export function useLiveFeed() {
  const qc = useQueryClient();
  const lang = useLang();
  useEffect(() => {
    let stopped = false;
    (async () => {
      let since = -1, wait = 5000;
      while (!stopped) {
        if (!focusManager.isFocused()) { await pause(2000); continue; }
        try {
          const r = await api<{ version: number; live: boolean; matches?: Match[] }>('/live/wait', { since, timeout: 25, lang }, 35_000);
          if (stopped) return; // the language changed meanwhile
          if (since !== -1 && r.version !== since) void applyLive(qc, lang, r.matches);
          since = r.version;
          wait = 5000;
          if (!r.live) await pause(30_000);
        } catch {
          await pause(wait); // offline, a wrong key or the server restarting: slower and slower, up to a minute
          wait = Math.min(wait * 2, 60_000);
        }
      }
    })();
    return () => { stopped = true; };
  }, [qc, lang]);
}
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
    staleTime: 10_000, refetchInterval: (q) => (q.state.data?.length ? 20_000 : 90_000), ...opts, // nothing live: a slow check; /live/wait nudges at a change
  });
}

/** One match with the full box score; refreshed every 15 s while it is live. */
const matchQuery = (id: number, lang: string) => ({ queryKey: ['match', id, lang], queryFn: () => api<MatchDetail>(`/matches/${id}`, { lang }), staleTime: 10_000 });
const previewQuery = (id: number, lang: string) => ({ queryKey: ['match', id, 'preview', lang], queryFn: () => api<MatchPreview>(`/matches/${id}/preview`, { lang }), staleTime: 5 * MIN });

export function useMatch(id: number) {
  const lang = useLang();
  return useQuery({
    ...matchQuery(id, lang), ...opts,
    refetchInterval: (q) => (q.state.data?.state === 'live' ? 15_000 : false),
  });
}

/** Starts loading a game's data (and its preview, if it has not been played) before its screen opens, for instance
 *  when the card is touched, so the screen slides in with the content ready instead of a loading placeholder. */
export function usePrefetchMatch() {
  const qc = useQueryClient();
  const lang = useLang();
  return useCallback((id: number, played: boolean) => {
    void qc.prefetchQuery(matchQuery(id, lang));
    if (!played) void qc.prefetchQuery(previewQuery(id, lang));
  }, [qc, lang]);
}

export function useMatchPreview(id: number, enabled: boolean) {
  const lang = useLang();
  return useQuery({ ...previewQuery(id, lang), enabled, ...opts });
}

/** All matches with live scores kept fresh: the live list polls every 20 s and replaces the same games;
 *  when a game leaves the live list (it just ended) the full list is reloaded at once for its final score. */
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
    data, isPending: all.isPending, isError: all.isError, dataUpdatedAt: Math.max(all.dataUpdatedAt, live.dataUpdatedAt),
    refetch: () => Promise.all([all.refetch(), live.refetch()]),
  };
}

export function useEvents(enabled = true) {
  const lang = useLang();
  return useQuery({
    queryKey: ['events', lang], queryFn: () => api<{ events: ApiEvent[] }>('/events', { limit: 100, lang }),
    staleTime: MIN, refetchInterval: 2 * MIN, enabled, ...opts,
  });
}

export function useNews(enabled = true) {
  const lang = useLang();
  return useQuery({
    queryKey: ['news', lang], queryFn: () => api<NewsItem[]>('/news', { limit: 100, lang }),
    staleTime: 2 * MIN, refetchInterval: 5 * MIN, enabled, ...opts,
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

/** Every rostered player with season averages in one request; only fetched when the Leaders section is open. */
/** The top five per stat, worked out by the server (a few KB, instead of every player's season line). */
export function useLeaders() {
  const lang = useLang();
  return useQuery({
    queryKey: ['leaders', lang], queryFn: () => api<Record<LeaderStat, LeaderEntry[]>>('/leaders', { lang }),
    staleTime: 30 * MIN,
  });
}
