import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import type { ApiEvent, NewsItem } from '@/api/types';
import { timeAgo } from '@/lib/format';
import { useLang } from '@/state/prefs';
import { useTheme } from '@/theme';
import { radius, space } from '@/theme/tokens';

import { Icon, type IconName } from './Icon';
import { TeamLink } from './TeamLink';
import { Card, openLink, T, TeamLogo } from './ui';

export function NewsRow({ n }: { n: NewsItem }) {
  const lang = useLang();
  const { colors } = useTheme();
  const { t } = useTranslation();
  const badgeColor = n.category === 'injury' ? colors.negative : n.category === 'transfer' ? colors.accent : colors.textMuted;
  return (
    <Card onPress={() => openLink(n.link)} label={`${n.title}. ${n.source}`} style={{ flexDirection: 'row', gap: space.md, padding: space.md }}>
      <View style={{ flex: 1, gap: 6 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <T v="tiny" color={badgeColor}>{n.category_label.toUpperCase()}</T>
          <T v="caption" muted numberOfLines={1} style={{ flexShrink: 1 }}>{n.source} · {timeAgo(n.published_at, lang)}</T>
        </View>
        <T v="heading" numberOfLines={3} style={{ fontSize: 15, lineHeight: 21 }}>{n.title}</T>
        {n.teams.length > 0 && (
          <View style={{ flexDirection: 'row', gap: 4, alignItems: 'center' }}>
            {n.teams.slice(0, 3).map((tm) => <TeamLink key={tm.id} team={tm}><TeamLogo uri={tm.logo} size={20} /></TeamLink>)}
            <Icon name="external" size={14} color={colors.textMuted} />
            <T v="caption" muted>{t('common.openSource')}</T>
          </View>
        )}
      </View>
      {n.image ? <Image source={{ uri: n.image }} style={{ width: 84, height: 84, borderRadius: radius.sm, backgroundColor: colors.surfaceAlt }} contentFit="cover" transition={150} accessibilityLabel="" /> : null}
    </Card>
  );
}

/** Large story card: photo with a dark fade and the headline on top. Falls back to a plain card without a photo. */
export function NewsHero({ n }: { n: NewsItem }) {
  const lang = useLang();
  const { colors } = useTheme();
  if (!n.image) return <NewsRow n={n} />;
  return (
    <Card onPress={() => openLink(n.link)} label={`${n.title}. ${n.source}`} flat style={{ padding: 0, height: 260, justifyContent: 'flex-end' }}>
      <Image source={{ uri: n.image }} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: colors.surfaceAlt }} contentFit="cover" transition={250} accessibilityLabel="" />
      <LinearGradient colors={['transparent', 'rgba(8,10,16,0.88)']} style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 170 }} />
      <View style={{ padding: space.lg, gap: 6 }}>
        <T v="tiny" color="#FFB27A">{n.category_label.toUpperCase()} · {n.source.toUpperCase()}</T>
        <T v="title" color="#fff" numberOfLines={3}>{n.title}</T>
        <T v="caption" color="rgba(255,255,255,0.75)">{timeAgo(n.published_at, lang)}</T>
      </View>
    </Card>
  );
}

const EVENT_ICON: Record<string, IconName> = { match_start: 'ball', quarter_end: 'ball', match_end: 'check', top_player: 'star', injury: 'plus', trade: 'trade' };

export function EventRow({ e }: { e: ApiEvent }) {
  const lang = useLang();
  const { colors } = useTheme();
  const color = e.type === 'injury' ? colors.negative : e.type === 'trade' || e.type === 'top_player' ? colors.accent : colors.text;
  const link = typeof e.data.link === 'string' ? e.data.link : null;
  const body = (
    <View style={{ flexDirection: 'row', gap: space.md, alignItems: 'center' }}>
      <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: colors.surfaceAlt, alignItems: 'center', justifyContent: 'center', }}>
        <Icon name={EVENT_ICON[e.type] ?? 'ball'} size={18} color={color} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <T v="label" numberOfLines={2}>{e.title}</T>
        <T v="body" muted numberOfLines={2} style={{ fontSize: 14 }}>{e.body}</T>
        <T v="caption" muted>{e.data.source ? `${e.data.source} · ` : ''}{timeAgo(e.created_at, lang)}</T>
      </View>
      {e.team ? <TeamLink team={e.team}><TeamLogo uri={e.team.logo} size={28} /></TeamLink> : null}
    </View>
  );
  return link ? <Card onPress={() => openLink(link)} label={`${e.title}. ${e.body}`}>{body}</Card> : <Card>{body}</Card>;
}
