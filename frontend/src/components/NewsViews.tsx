import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import type { ApiEvent, NewsItem } from '@/api/types';
import { timeAgo } from '@/lib/format';
import { useLang } from '@/state/prefs';
import { useTheme } from '@/theme';
import { radius, space } from '@/theme/tokens';

import { Icon, type IconName } from './Icon';
import { TeamLink } from './TeamLink';
import { PressableScale } from './motion';
import { Card, openLink, T, TeamLogo } from './ui';

/** A story as a line of print on the page: no box, just a rule under it. */
export function NewsRow({ n }: { n: NewsItem }) {
  const lang = useLang();
  const { colors } = useTheme();
  const { t } = useTranslation();
  const catColor = n.category === 'injury' ? colors.negative : colors.text;
  return (
    <PressableScale accessibilityRole="link" accessibilityLabel={`${n.title}. ${n.source}`} onPress={() => openLink(n.link)}
      style={{ flexDirection: 'row', gap: space.md, paddingVertical: space.lg, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.rule }}>
      <View style={{ flex: 1, gap: 6 }}>
        <T v="caption" muted numberOfLines={1}><T v="caption" color={catColor} style={{ fontWeight: '700' }}>{n.category_label}</T>  {n.source} · {timeAgo(n.published_at, lang)}</T>
        <T v="title" numberOfLines={4} style={{ fontSize: 22, lineHeight: 25 }}>{n.title}</T>
        {n.teams.length > 0 && (
          <View style={{ flexDirection: 'row', gap: 4, alignItems: 'center', marginTop: 2 }}>
            {n.teams.slice(0, 3).map((tm) => <TeamLink key={tm.id} team={tm}><TeamLogo uri={tm.logo} size={22} /></TeamLink>)}
            <Icon name="external" size={14} color={colors.textMuted} />
            <T v="caption" muted>{t('common.openSource')}</T>
          </View>
        )}
      </View>
      {n.image ? <Image source={{ uri: n.image }} style={{ width: 88, height: 88, borderRadius: radius.sm, backgroundColor: colors.surfaceAlt }} contentFit="cover" transition={150} accessibilityLabel="" /> : null}
    </PressableScale>
  );
}

/** Large story card: photo with a dark fade and the headline on top. Falls back to a plain card without a photo. */
export function NewsHero({ n }: { n: NewsItem }) {
  const lang = useLang();
  const { colors } = useTheme();
  if (!n.image) return <NewsRow n={n} />;
  return (
    <Card onPress={() => openLink(n.link)} label={`${n.title}. ${n.source}`} flat style={{ padding: 0, height: 340, justifyContent: 'flex-end' }}>
      <Image source={{ uri: n.image }} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: colors.surfaceAlt }} contentFit="cover" transition={250} accessibilityLabel="" />
      <LinearGradient colors={['transparent', 'rgba(10,9,8,0.92)']} style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 240 }} />
      <View style={{ padding: space.lg, gap: 6 }}>
        <T v="caption" color="#F2EDE4" style={{ fontWeight: '700' }}>{n.category_label}  ·  {n.source}  ·  {timeAgo(n.published_at, lang)}</T>
        <T v="display" color="#fff" numberOfLines={4} style={{ fontSize: 34, lineHeight: 36 }}>{n.title}</T>
      </View>
    </Card>
  );
}

const EVENT_ICON: Record<string, IconName> = { match_start: 'ball', quarter_end: 'ball', match_end: 'check', top_player: 'star', injury: 'plus', trade: 'trade' };

export function EventRow({ e }: { e: ApiEvent }) {
  const lang = useLang();
  const { colors } = useTheme();
  const color = e.type === 'injury' ? colors.negative : colors.text;
  const link = typeof e.data.link === 'string' ? e.data.link : null;
  const row = { flexDirection: 'row', gap: space.md, alignItems: 'center', paddingVertical: space.lg, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.rule } as const;
  const body = (
    <>
      <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name={EVENT_ICON[e.type] ?? 'ball'} size={18} color={color} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <T v="heading" numberOfLines={2}>{e.title}</T>
        <T v="body" muted numberOfLines={2} style={{ fontSize: 14, lineHeight: 20 }}>{e.body}</T>
        <T v="caption" muted>{e.data.source ? `${e.data.source} · ` : ''}{timeAgo(e.created_at, lang)}</T>
      </View>
      {e.team ? <TeamLink team={e.team}><TeamLogo uri={e.team.logo} size={30} /></TeamLink> : null}
    </>
  );
  return link
    ? <PressableScale accessibilityRole="link" accessibilityLabel={`${e.title}. ${e.body}`} onPress={() => openLink(link)} style={row}>{body}</PressableScale>
    : <View style={row}>{body}</View>;
}
