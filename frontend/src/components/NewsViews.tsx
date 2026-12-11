import { Image } from 'expo-image';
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
import { openLink, T, TeamLogo } from './ui';

/** Round avatar of a story: the first team's logo, or the source's initials. */
function Source({ n }: { n: NewsItem }) {
  const { colors } = useTheme();
  const team = n.teams[0];
  if (team) return <TeamLink team={team}><TeamLogo uri={team.logo} size={36} /></TeamLink>;
  const initials = n.source.split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase();
  return (
    <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: colors.surfaceAlt, alignItems: 'center', justifyContent: 'center' }}>
      <T v="tiny" muted>{initials}</T>
    </View>
  );
}

/** A story as a post in a quiet feed: avatar, source and time, headline, then the photo. Tapping opens the original. */
export function NewsRow({ n, compact }: { n: NewsItem; compact?: boolean }) {
  const lang = useLang();
  const { colors } = useTheme();
  const { t } = useTranslation();
  const dot = n.category === 'injury' ? colors.negative : n.category === 'transfer' ? colors.accentFill : null;
  return (
    <PressableScale scaleTo={0.99} accessibilityRole="link" accessibilityLabel={`${n.title}. ${n.source}`} onPress={() => openLink(n.link)}
      style={[styles.row, { borderBottomColor: colors.rule }]}>
      <Source n={n} />
      <View style={{ flex: 1, gap: 6 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <T v="caption" numberOfLines={1} style={{ flexShrink: 1, fontWeight: '600' }}>{n.source}</T>
          <T v="caption" muted>· {timeAgo(n.published_at, lang)}</T>
          {dot ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginLeft: 'auto' }}>
              <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: dot }} />
              <T v="tiny" muted style={{ textTransform: 'lowercase' }}>{n.category_label}</T>
            </View>
          ) : null}
        </View>
        <T v="heading" numberOfLines={compact ? 3 : 5} style={{ lineHeight: 22 }}>{n.title}</T>
        {n.image && !compact ? (
          <Image source={{ uri: n.image }} style={{ width: '100%', aspectRatio: 16 / 9, borderRadius: radius.md, backgroundColor: colors.surfaceAlt, marginTop: 4 }}
            contentFit="cover" transition={200} accessibilityLabel="" />
        ) : null}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 }}>
          {n.teams.slice(1, 4).map((tm) => <TeamLink key={tm.id} team={tm}><TeamLogo uri={tm.logo} size={18} /></TeamLink>)}
          <Icon name="external" size={13} color={colors.textMuted} />
          <T v="tiny" muted>{t('common.openSource')}</T>
        </View>
      </View>
    </PressableScale>
  );
}

const EVENT_ICON: Record<string, IconName> = {
  match_start: 'ball', quarter_end: 'clock', match_end: 'check', top_player: 'star', injury: 'plus', trade: 'trade',
  team_news: 'news', coach: 'trade', round_done: 'bars', new_leader: 'bars', copa_set: 'star',
};

/** Something the backend noticed (a final score, a top performer...), in the same quiet feed style. */
export function EventRow({ e }: { e: ApiEvent }) {
  const lang = useLang();
  const { t } = useTranslation();
  const { colors } = useTheme();
  const color = e.type === 'injury' ? colors.negative : ['top_player', 'match_end', 'new_leader', 'copa_set'].includes(e.type) ? colors.accent : colors.text;
  const link = typeof e.data.link === 'string' ? e.data.link : null;
  const body = (
    <>
      <View style={{ width: 36, height: 36, borderRadius: 18, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name={EVENT_ICON[e.type] ?? 'ball'} size={16} color={color} />
      </View>
      <View style={{ flex: 1, gap: 4 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <T v="caption" style={{ fontWeight: '600' }}>{t(`event.${e.type}`)}</T>
          <T v="caption" muted>· {timeAgo(e.created_at, lang)}</T>
        </View>
        <T v="heading" numberOfLines={2}>{e.title}</T>
        {e.body ? <T muted numberOfLines={2} style={{ fontSize: 14, lineHeight: 20 }}>{e.body}</T> : null}
      </View>
      {e.team ? <TeamLink team={e.team}><TeamLogo uri={e.team.logo} size={28} /></TeamLink> : null}
    </>
  );
  const style = [styles.row, { borderBottomColor: colors.rule }];
  return link
    ? <PressableScale scaleTo={0.99} accessibilityRole="link" accessibilityLabel={`${e.title}. ${e.body}`} onPress={() => openLink(link)} style={style}>{body}</PressableScale>
    : <View style={style}>{body}</View>;
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: space.md, paddingVertical: space.lg, borderBottomWidth: StyleSheet.hairlineWidth },
});
