import { useQueryClient } from '@tanstack/react-query';
import { router, useRouter } from 'expo-router';
import { useMemo, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { FlatList, StyleSheet, View } from 'react-native';

import { useCalendar, useFormerPlayers, useRoster, useTeamNews } from '@/api/hooks';
import type { CalendarEntry, FormerPlayer, RosterPlayer, TeamBrief } from '@/api/types';
import { formatDate, formatNumber, initialName } from '@/lib/format';
import { useLang } from '@/state/prefs';
import { plusMinusColor, scoreColors, signed } from '@/lib/colors';
import { useTheme } from '@/theme';
import { radius, space } from '@/theme/tokens';

import { PressableScale } from './motion';
import { NewsRow } from './NewsViews';
import { bouncy, Page, Pullable, useRefresh } from './Screen';
import { TeamLink } from './TeamLink';
import { CalendarButton } from './CalendarButton';
import { Icon } from './Icon';
import { Avatar, EmptyState, ErrorState, HomeAway, LiveDot, OfflineNotice, ResultBadge, SkeletonRows, T, TeamLogo, TeamName } from './ui';

const ROW_H = 80;

/** Refreshes everything shown for one team (header data, calendar, roster, news); only mounted queries refetch. */
export function useTeamRefresh(teamId: number) {
  const qc = useQueryClient();
  return useRefresh([() => qc.refetchQueries({ queryKey: ['team', teamId], type: 'active' })]);
}

function TeamLine({ team, score, color, me }: { team: TeamBrief | null; score: number | null; color: string; me: TeamBrief }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
      <TeamLink team={team} disabled={team?.id === me.id} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
        <TeamLogo uri={team?.logo} size={24} />
        <TeamName team={team} style={{ fontWeight: team?.id === me.id ? '800' : '500' }} />
      </TeamLink>
      <T v="heading" num color={color} style={{ minWidth: 28, textAlign: 'right' }}>{score ?? ''}</T>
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
  const [hc, ac] = scoreColors(homeScore, awayScore, colors);
  return (
    <View style={{ height: ROW_H, paddingVertical: 4 }}>
      <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', borderRadius: radius.md, backgroundColor: colors.surface, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border, paddingLeft: space.md }}>
      {/* the calendar button sits beside the pressable part, not inside it: no button within a button on web */}
      <PressableScale scaleTo={0.99} accessibilityRole="button" onPress={() => router.push(`/match/${e.match_id}`)}
        accessibilityLabel={`${home?.name} ${homeScore ?? ''} ${away?.name} ${awayScore ?? ''}`}
        style={{ flex: 1, height: '100%', flexDirection: 'row', alignItems: 'center', gap: space.md, paddingRight: space.md }}>
        <View style={{ width: 62 }}>
          <T v="tiny" muted numberOfLines={1}>{formatDate(e.date, lang, { day: undefined, month: undefined })}</T>
          <T v="label" num numberOfLines={1}>{formatDate(e.date, lang, { weekday: undefined })}</T>
          {e.state === 'live' ? <LiveDot label={t('info.live')} />
            : <T v="caption" num muted>{e.state === 'unscheduled' || !e.time ? t('common.tbc') : e.time}</T>}
        </View>
        <View style={{ flex: 1, gap: 6 }}><TeamLine team={home} score={homeScore} color={hc} me={me} /><TeamLine team={away} score={awayScore} color={ac} me={me} /></View>
        <View style={{ alignItems: 'center', gap: 4, width: 30 }}>
          {e.result ? <ResultBadge result={e.result} /> : null}
          <HomeAway home={e.is_home} />
        </View>
      </PressableScale>
      <CalendarButton m={{ id: e.match_id, state: e.state, start_utc: e.start_utc, time: e.time, home: home?.name ?? null, away: away?.name ?? null }} />
      </View>
    </View>
  );
}

/** The team's games as rows: "upcoming" (soonest first) for the Calendar tab, "played" (latest first) for Games. */
function MatchList({ team, which }: { team: TeamBrief; which: 'upcoming' | 'played' }) {
  const { t } = useTranslation();
  const cal = useCalendar(team.id);
  const refresh = useTeamRefresh(team.id);
  const items = useMemo(() => {
    const all = cal.data ?? [];
    return which === 'played' ? all.filter((e) => e.state === 'finished').reverse() : all.filter((e) => e.state !== 'finished');
  }, [cal.data, which]);

  if (cal.isPending) return <SkeletonRows n={6} height={72} />;
  if (!cal.data) return <Page refresh={refresh}><ErrorState onRetry={() => cal.refetch()} /></Page>;
  if (!items.length) return <Page refresh={refresh}><EmptyState text={t(which === 'played' ? 'team.noPlayed' : 'team.noMatches')} /></Page>;
  return (
    <Pullable refresh={refresh}><FlatList {...bouncy} data={items} keyExtractor={(e) => String(e.match_id)}
      onRefresh={refresh.onRefresh} refreshing={refresh.refreshing}
      getItemLayout={(_, index) => ({ length: ROW_H, offset: ROW_H * index, index })}
      contentContainerStyle={{ paddingHorizontal: space.lg, paddingTop: space.sm, paddingBottom: space.xxl }}
      ListFooterComponent={<OfflineNotice offline={cal.isError} />}
      renderItem={({ item }) => <CalendarRow e={item} me={team} />} /></Pullable>
  );
}

export const CalendarTab = ({ team }: { team: TeamBrief }) => <MatchList team={team} which="upcoming" />;
export const GamesTab = ({ team }: { team: TeamBrief }) => <MatchList team={team} which="played" />;

const AVATAR = 38, NAME_W = 96;
const statCols = { flex: 1, maxWidth: 210, flexDirection: 'row', justifyContent: 'space-between' } as const;

/** Column guide on top of a roster list: the rows below carry only the numbers. */
function RosterHeader() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const label = (text: string) => <T v="tiny" muted style={{ minWidth: 33, textAlign: 'center' }}>{text}</T>;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 30, paddingHorizontal: space.md, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border }}>
      <T v="tiny" muted style={{ width: AVATAR + space.sm + NAME_W }}>{t('team.player')}</T>
      <View style={statCols}>{label(t('team.pts'))}{label(t('team.reb'))}{label(t('team.ast'))}{label(t('standings.plusMinus'))}</View>
    </View>
  );
}

function RosterRow({ p, onPress, last, note, noteColor }: { p: RosterPlayer; onPress: () => void; last: boolean; note?: string; noteColor?: string }) {
  const { t } = useTranslation();
  const lang = useLang();
  const { colors } = useTheme();
  const a = p.averages;
  const stat = (v: number | null | undefined, label: string, text?: string, color?: string) => (
    <View style={{ minWidth: 33, alignItems: 'center' }} accessible accessibilityLabel={`${label} ${text ?? formatNumber(v, lang, 1)}`}>
      <T v="caption" num color={color} style={{ fontSize: 12, fontWeight: '600' }}>{text ?? formatNumber(v, lang, 1)}</T>
    </View>
  );
  return (
    <PressableScale scaleTo={0.99} accessibilityRole="button" accessibilityLabel={p.name} onPress={onPress}
      style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 52, paddingHorizontal: space.md, borderBottomWidth: last ? 0 : StyleSheet.hairlineWidth, borderBottomColor: colors.border }}>
      <Avatar uri={p.photo} name={p.name} size={AVATAR} />
      <View style={{ width: NAME_W, gap: 2 }}>
        <T v="caption" numberOfLines={1} style={{ fontWeight: '600' }}>{initialName(p.name, p.first_name)}</T>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <T v="tiny" muted num>#{p.number ?? '–'}</T>
          {p.position.code ? <T v="tiny" muted numberOfLines={1} accessibilityLabel={p.position.label ?? undefined}>{t(`pos.${p.position.code}`)}</T> : null}
          {/* a small red cross, not a word: it always fits beside the number and the position, whatever the name */}
          {p.status?.state === 'injured' ? (
            <View accessible accessibilityLabel={t('team.injured')} style={{ width: 18, height: 18, borderRadius: 6, backgroundColor: colors.negativeBg, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name="plus" size={12} color={colors.negative} />
            </View>
          ) : null}
        </View>
        {note ? <T v="tiny" muted={!noteColor} color={noteColor} numberOfLines={2}>{note}</T> : null}
      </View>
      <View style={statCols}>
        {stat(a?.points, t('team.pts'))}{stat(a?.rebounds, t('team.reb'))}{stat(a?.assists, t('team.ast'))}
        {stat(a?.plus_minus, t('standings.plusMinus'), a?.plus_minus == null ? '—' : signed(a.plus_minus, lang), plusMinusColor(a?.plus_minus, colors))}
      </View>
    </PressableScale>
  );
}

function Block({ title, children }: { title?: string; children: ReactNode }) {
  const { colors } = useTheme();
  return (
    <View style={{ gap: space.sm, marginTop: title ? space.lg : 0 }}>
      {title ? <T v="label" muted style={{ paddingHorizontal: space.xs }}>{title}</T> : null}
      <View style={{ backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: radius.md, overflow: 'hidden' }}>{children}</View>
    </View>
  );
}

/** Why a player is no longer in the squad: the club he joined, "Traded" when a transfer story says he left, or just "left". */
function leftReason(p: FormerPlayer, t: TFunction): string {
  if (p.reason.type === 'team' && p.reason.team) return t('team.leftTo', { team: p.reason.team.short_name });
  return p.reason.type === 'news' ? t('team.traded') : t('team.leftUnknown');
}

export function RosterTab({ teamId }: { teamId: number }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const roster = useRoster(teamId);
  const former = useFormerPlayers(teamId);
  const refresh = useTeamRefresh(teamId);
  if (roster.isPending) return <SkeletonRows n={8} height={60} />;
  if (!roster.data) return <Page refresh={refresh}><ErrorState onRetry={() => roster.refetch()} /></Page>;
  if (!roster.data.length) return <Page refresh={refresh}><EmptyState text={t('team.noRoster')} /></Page>;
  const injured = roster.data.filter((p) => p.status?.state === 'injured');
  const active = roster.data.filter((p) => p.status?.state !== 'injured');
  const left = former.data ?? [];
  const open = (id: number) => router.push(`/player/${id}`);
  return (
    <Page refresh={refresh}>
      <Block><RosterHeader />{active.map((p, i) => <RosterRow key={p.id} p={p} last={i === active.length - 1} onPress={() => open(p.id)} />)}</Block>
      {injured.length ? (
        <Block title={t('team.injuredList')}>
          <RosterHeader />
          {injured.map((p, i) => <RosterRow key={p.id} p={p} last={i === injured.length - 1} onPress={() => open(p.id)} />)}
        </Block>
      ) : null}
      {left.length ? (
        <Block title={t('team.leftList')}>
          <RosterHeader />
          {left.map((p, i) => <RosterRow key={p.id} p={p} last={i === left.length - 1} onPress={() => open(p.id)} note={leftReason(p, t)}
            noteColor={p.reason.type === 'news' ? colors.away : undefined} />)}
        </Block>
      ) : null}
      <OfflineNotice offline={roster.isError} />
    </Page>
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
      contentContainerStyle={{ paddingHorizontal: space.lg, paddingTop: space.sm, paddingBottom: 120, gap: space.sm }}
      ListFooterComponent={<OfflineNotice offline={news.isError} />}
      renderItem={({ item }) => <NewsRow n={item} />} /></Pullable>
  );
}
