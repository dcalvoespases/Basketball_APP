import { Image } from 'expo-image';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import type { ApiEvent, NewsItem } from '@/api/types';
import { timeAgo } from '@/lib/format';
import { openLink, openPage } from '@/lib/open';
import { useLang } from '@/state/prefs';
import { useTheme } from '@/theme';
import { radius, SIDE } from '@/theme/tokens';

import { Rule } from './Row';
import { TeamLink } from './TeamLink';
import { T, TeamLogo } from './ui';

/** Cards with a photo are reused only for cards with a photo. */
export const newsType = (n: NewsItem, first?: boolean) => (first && n.image ? 'first' : n.image ? 'photo' : 'text');

/** A story on the plain page, no outline: the headline (with a small photo at the right, or a large one when it is the first story) and
 * one quiet line under it: the team, the source and how long ago, and the player it is about as a link. A tap opens the original. */
export function NewsRow({ n, first, line }: { n: NewsItem; first?: boolean; line?: boolean }) {
  const lang = useLang();
  const { colors } = useTheme();
  const kind = n.category === 'injury' || n.category === 'transfer' ? n.category_label : '';
  const note = [n.source, timeAgo(n.published_at, lang), kind].filter(Boolean).join(', ');
  const big = first && !!n.image;
  return (
    <View style={{ paddingHorizontal: SIDE, paddingVertical: 14, gap: 8 }}>
      {line ? <Rule /> : null}
      <Pressable accessibilityRole="link" accessibilityLabel={`${n.title}. ${n.source}`} onPress={() => openLink(n.link)}
        style={({ pressed }) => ({ gap: 12, opacity: pressed ? 0.55 : 1, flexDirection: big ? 'column' : 'row', alignItems: big ? 'stretch' : 'flex-start' })}>
        {big ? <Image source={{ uri: n.image! }} recyclingKey={n.image!} cachePolicy="memory-disk" contentFit="cover" transition={200} accessibilityLabel=""
          style={{ width: '100%', aspectRatio: 16 / 9, borderRadius: radius.md, backgroundColor: colors.soft }} /> : null}
        <T v={first ? 'lead' : 'heading'} numberOfLines={first ? 5 : 4} style={{ flex: big ? undefined : 1 }}>{n.title}</T>
        {!big && n.image ? <Image source={{ uri: n.image }} recyclingKey={n.image} cachePolicy="memory-disk" contentFit="cover" transition={200} accessibilityLabel=""
          style={{ width: 76, height: 76, borderRadius: radius.thumb, backgroundColor: colors.soft }} /> : null}
      </Pressable>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        {n.teams[0] ? <TeamLink team={n.teams[0]} hitSlop={14}><TeamLogo uri={n.teams[0].logo} size={20} /></TeamLink> : null}
        <T v="caption" muted style={{ flexShrink: 1 }}>{note}</T>
        {n.player ? (
          <Pressable accessibilityRole="link" accessibilityLabel={n.player.name} hitSlop={8} onPress={() => openPage(`/player/${n.player!.id}`)}>
            <T v="caption" style={{ textDecorationLine: 'underline' }}>{n.player.name}</T>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

/** Something the backend noticed (a final score, a top performer...), in the same quiet style: the kind and time, then the line. */
export function EventRow({ e, line }: { e: ApiEvent; line?: boolean }) {
  const lang = useLang();
  const { t } = useTranslation();
  const link = typeof e.data.link === 'string' ? e.data.link : null;
  const body = (
    <>
      {line ? <Rule /> : null}
      <View style={{ flex: 1, gap: 2 }}>
        <T v="caption" muted>{`${t(`event.${e.type}`)}, ${timeAgo(e.created_at, lang)}`}</T>
        <T v="heading" numberOfLines={2}>{e.title}</T>
        {e.body ? <T muted numberOfLines={2}>{e.body}</T> : null}
      </View>
      {e.team ? <TeamLink team={e.team} hitSlop={10}><TeamLogo uri={e.team.logo} size={24} /></TeamLink> : null}
    </>
  );
  const style = { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: SIDE, paddingVertical: 12 } as const;
  return link
    ? <Pressable accessibilityRole="link" accessibilityLabel={`${e.title}. ${e.body}`} onPress={() => openLink(link)} style={({ pressed }) => [style, { opacity: pressed ? 0.55 : 1 }]}>{body}</Pressable>
    : <View style={style}>{body}</View>;
}
