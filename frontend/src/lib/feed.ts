import type { ApiEvent, EventType, NewsItem } from '@/api/types';

export type FeedFilter = 'all' | 'trade' | 'injury' | 'match';
export type FeedItem =
  | { kind: 'news'; key: string; at: string; news: NewsItem }
  | { kind: 'event'; key: string; at: string; event: ApiEvent };

const MATCH_EVENTS: EventType[] = ['match_start', 'quarter_end', 'match_end', 'top_player'];
/** Events made from a news story: the story itself is already in the feed. */
const NEWS_EVENTS: EventType[] = ['trade', 'injury', 'team_news', 'coach'];

function bucket(item: FeedItem): FeedFilter | 'other' {
  if (item.kind === 'news') return item.news.category === 'transfer' ? 'trade' : item.news.category === 'injury' ? 'injury' : 'other';
  if (item.event.type === 'trade') return 'trade';
  if (item.event.type === 'injury') return 'injury';
  return MATCH_EVENTS.includes(item.event.type) ? 'match' : 'other';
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
