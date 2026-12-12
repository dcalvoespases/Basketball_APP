import type { ApiEvent, EventType, NewsItem } from '@/api/types';

/** The same groups, in the same order, as the News tab. */
export type FeedFilter = 'all' | 'transfer' | 'injury' | 'general';
export type FeedItem =
  | { kind: 'news'; key: string; at: string; news: NewsItem }
  | { kind: 'event'; key: string; at: string; event: ApiEvent };

/** Events made from a news story: the story itself is already in the feed. */
const NEWS_EVENTS: EventType[] = ['trade', 'injury', 'team_news', 'coach'];

function bucket(item: FeedItem): FeedFilter {
  if (item.kind === 'news') return item.news.category === 'transfer' ? 'transfer' : item.news.category === 'injury' ? 'injury' : 'general';
  return item.event.type === 'trade' ? 'transfer' : item.event.type === 'injury' ? 'injury' : 'general';
}

/** Merge events and news newest first. News-made events (trade, injury, team news, coach) duplicate a story and are dropped. */
export function buildFeed(events: ApiEvent[], news: NewsItem[], filter: FeedFilter): FeedItem[] {
  const links = new Set(news.map((n) => n.link));
  const items: FeedItem[] = [
    ...news.map((n): FeedItem => ({ kind: 'news', key: `n${n.id}`, at: n.published_at, news: n })),
    ...events
      .filter((e) => !(NEWS_EVENTS.includes(e.type) && e.data.link && links.has(e.data.link as string)))
      .map((e): FeedItem => ({ kind: 'event', key: `e${e.id}`, at: e.created_at, event: e })),
  ];
  return items.filter((i) => filter === 'all' || bucket(i) === filter).sort((a, b) => b.at.localeCompare(a.at));
}
