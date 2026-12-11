import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useEffect, useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, StyleSheet, View } from 'react-native';

import { useCalendar, useRoster, useTeamNews } from '@/api/hooks';
import type { CalendarEntry, RosterPlayer, TeamBrief } from '@/api/types';
import { formatDate, formatNumber } from '@/lib/format';
import { useLang } from '@/state/prefs';
import { useTheme } from '@/theme';
import { radius, space } from '@/theme/tokens';

import { PressableScale } from './motion';
import { NewsRow } from './NewsViews';
import { bouncy, Page, Pullable, useRefresh } from './Screen';
import { TeamLink } from './TeamLink';
import { Avatar, Badge, EmptyState, ErrorState, LiveDot, OfflineNotice, SkeletonRows, T, TeamLogo } from './ui';

const ROW_H = 80;
const HEAD_H = 40;
type Item = { kind: 'head'; key: string; label: string } | { kind: 'match'; key: string; e: CalendarEntry };

/** Refreshes everything shown for one team (header data, calendar, roster, news); only mounted queries refetch. */
export function useTeamRefresh(teamId: number) {
  const qc = useQueryClient();
  return useRefresh([() => qc.refetchQueries({ queryKey: ['team', teamId], type: 'active' })]);
}

function TeamLine({ team, score, me }: { team: TeamBrief | null; score: number | null; me: TeamBrief }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
      <TeamLink team={team} disabled={team?.id === me.id} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
        <TeamLogo uri={team?.logo} size={24} />
        <T v="label" numberOfLines={1} style={{ flexShrink: 1, fontWeight: team?.id === me.id ? '800' : '500' }}>{team?.short_name}</T>
      </TeamLink>
      <T v="heading" num style={{ minWidth: 28, textAlign: 'right' }}>{score ?? ''}</T>
    </View>
  );
}

function CalendarRow({ e, me }: { e: CalendarEntry; me: TeamBrief }) {
  const { t } = useTranslation();
  const lang = useLang();
  const { colors } = useTheme();
  const home = e.is_home ? me : e.opponent;
  const away = e.is_home ? e.opponent : me;
  const homeScore = e.score ? (e.is_home ? e.score.team : e.score.opponent) : null;
  const awayScore = e.score ? (e.is_home ? e.score.opponent : e.score.team) : null;
  const resColor = e.result === 'W' ? colors.onAccent : colors.textMuted;
  const resBg = e.result === 'W' ? colors.accentFill : colors.surfaceAlt;
  return (
    <View style={{ height: ROW_H, paddingVertical: 4 }}>
      <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.md, borderRadius: radius.md, backgroundColor: colors.surface, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border, paddingHorizontal: space.md }}
        accessibilityLabel={`${home?.name} ${homeScore ?? ''} ${away?.name} ${awayScore ?? ''}`}>
        <View style={{ width: 62 }}>
          <T v="tiny" muted numberOfLines={1}>{formatDate(e.date, lang, { day: undefined, month: undefined })}</T>
          <T v="label" num numberOfLines={1}>{formatDate(e.date, lang, { weekday: undefined })}</T>
          {e.state === 'live' ? <LiveDot label={t('info.live')} />
            : <T v="caption" num muted>{e.state === 'unscheduled' || !e.time ? t('common.tbc') : e.time}</T>}
        </View>
        <View style={{ flex: 1, gap: 6 }}><TeamLine team={home} score={homeScore} me={me} /><TeamLine team={away} score={awayScore} me={me} /></View>
        <View style={{ alignItems: 'center', gap: 4, width: 30 }}>
          {e.result ? <View style={{ width: 26, height: 26, borderRadius: 8, backgroundColor: resBg, alignItems: 'center', justifyContent: 'center' }}><T v="label" color={resColor}>{e.result === 'W' ? t('common.win') : t('common.loss')}</T></View> : null}
          <T v="tiny" muted>{e.is_home ? t('common.homeShort') : t('common.awayShort')}</T>
        </View>
      </View>
    </View>
  );
}

export function CalendarTab({ team }: { team: TeamBrief }) {
  const { t } = useTranslation();
  const cal = useCalendar(team.id);
  const refresh = useTeamRefresh(team.id);
  const ref = useRef<FlatList<Item>>(null);
  const { items, nextIndex } = useMemo(() => {
    const past = (cal.data ?? []).filter((e) => e.state === 'finished');
    const upcoming = (cal.data ?? []).filter((e) => e.state !== 'finished');
    const list: Item[] = [];
    if (past.length) list.push({ kind: 'head', key: 'h-past', label: t('team.played') }, ...past.map((e): Item => ({ kind: 'match', key: String(e.match_id), e })));
    const nextIndex = list.length;
    if (upcoming.length) list.push({ kind: 'head', key: 'h-up', label: t('team.upcoming') }, ...upcoming.map((e): Item => ({ kind: 'match', key: String(e.match_id), e })));
    return { items: list, nextIndex };
  }, [cal.data, t]);
  const offsetOf = (index: number) => items.slice(0, index).reduce((s, i) => s + (i.kind === 'head' ? HEAD_H : ROW_H), 0);

  useEffect(() => { if (items.length) setTimeout(() => ref.current?.scrollToOffset({ offset: offsetOf(nextIndex), animated: false }), 50); },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [items.length]);

  if (cal.isPending) return <SkeletonRows n={6} height={72} />;
  if (!cal.data) return <Page refresh={refresh}><ErrorState onRetry={() => cal.refetch()} /></Page>;
  if (!items.length) return <Page refresh={refresh}><EmptyState text={t('team.noMatches')} /></Page>;
  return (
    <Pullable refresh={refresh}><FlatList ref={ref} {...bouncy} data={items} keyExtractor={(i) => i.key}
      onRefresh={refresh.onRefresh} refreshing={refresh.refreshing}
      getItemLayout={(_, index) => ({ length: items[index].kind === 'head' ? HEAD_H : ROW_H, offset: offsetOf(index), index })}
      contentContainerStyle={{ paddingHorizontal: space.lg, paddingBottom: space.xxl }}
      ListFooterComponent={<OfflineNotice offline={cal.isError} />}
      renderItem={({ item }) => item.kind === 'head'
        ? <View style={{ height: HEAD_H, justifyContent: 'flex-end', paddingBottom: 6 }}><T v="label" muted>{item.label}</T></View>
        : <CalendarRow e={item.e} me={team} />} /></Pullable>
  );
}

function RosterRow({ p, onPress, last }: { p: RosterPlayer; onPress: () => void; last: boolean }) {
  const { t } = useTranslation();
  const lang = useLang();
  const { colors } = useTheme();
  const a = p.averages;
  const stat = (v: number | null | undefined, label: string) => (
    <View style={{ width: 40, alignItems: 'center' }}>
      <T v="label" num>{formatNumber(v, lang, 1)}</T>
      <T v="tiny" muted>{label}</T>
    </View>
  );
  return (
    <PressableScale scaleTo={0.99} accessibilityRole="button" accessibilityLabel={p.name} onPress={onPress}
      style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 64, paddingHorizontal: space.md, borderBottomWidth: last ? 0 : StyleSheet.hairlineWidth, borderBottomColor: colors.border }}>
      <Avatar uri={p.photo} name={p.name} size={44} />
      <View style={{ flex: 1, gap: 2 }}>
        <T v="label" numberOfLines={1}>{p.name}</T>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <T v="caption" muted num>#{p.number ?? '–'}</T>
          <T v="caption" muted numberOfLines={1} style={{ flexShrink: 1 }}>{p.position.label ?? ''}</T>
          {p.status?.state === 'injured' ? <Badge text={t('team.injured')} color={colors.negative} bg={colors.negativeBg} /> : null}
        </View>
      </View>
      {stat(a?.points, t('team.pts'))}{stat(a?.rebounds, t('team.reb'))}{stat(a?.assists, t('team.ast'))}
    </PressableScale>
  );
}

export function RosterTab({ teamId }: { teamId: number }) {
  const { t } = useTranslation();
  const router = useRouter();
  const roster = useRoster(teamId);
  const refresh = useTeamRefresh(teamId);
  const { colors } = useTheme();
  if (roster.isPending) return <SkeletonRows n={8} height={60} />;
  if (!roster.data) return <Page refresh={refresh}><ErrorState onRetry={() => roster.refetch()} /></Page>;
  if (!roster.data.length) return <Page refresh={refresh}><EmptyState text={t('team.noRoster')} /></Page>;
  return (
    <Pullable refresh={refresh}><FlatList {...bouncy} data={roster.data} keyExtractor={(p) => String(p.id)} onRefresh={refresh.onRefresh} refreshing={refresh.refreshing}
      contentContainerStyle={{ padding: space.lg, paddingBottom: space.xxl }}
      ListFooterComponent={<OfflineNotice offline={roster.isError} />}
      renderItem={({ item, index }) => (
        <View style={[{ backgroundColor: colors.surface, borderColor: colors.border, borderLeftWidth: 1, borderRightWidth: 1 },
          index === 0 && { borderTopWidth: 1, borderTopLeftRadius: radius.md, borderTopRightRadius: radius.md },
          index === roster.data.length - 1 && { borderBottomWidth: 1, borderBottomLeftRadius: radius.md, borderBottomRightRadius: radius.md, overflow: 'hidden' }]}>
          <RosterRow p={item} last={index === roster.data.length - 1} onPress={() => router.push(`/player/${item.id}`)} />
        </View>)} /></Pullable>
  );
}

export function TeamNewsTab({ teamId }: { teamId: number }) {
  const { t } = useTranslation();
  const news = useTeamNews(teamId);
  const refresh = useTeamRefresh(teamId);
  if (news.isPending) return <SkeletonRows n={5} height={92} />;
  if (!news.data) return <Page refresh={refresh}><ErrorState onRetry={() => news.refetch()} /></Page>;
  if (!news.data.length) return <Page refresh={refresh}><EmptyState text={t('team.noNews')} /></Page>;
  return (
    <Pullable refresh={refresh}><FlatList {...bouncy} data={news.data} keyExtractor={(n) => String(n.id)} onRefresh={refresh.onRefresh} refreshing={refresh.refreshing}
      contentContainerStyle={{ paddingHorizontal: space.lg, paddingBottom: 120 }}
      ListFooterComponent={<OfflineNotice offline={news.isError} />}
      renderItem={({ item }) => <NewsRow n={item} />} /></Pullable>
  );
}
