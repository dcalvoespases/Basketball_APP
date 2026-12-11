import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';

import { useAllMatches, useLiveMatches } from '@/api/hooks';
import type { Match } from '@/api/types';
import { Icon } from '@/components/Icon';
import { MatchCard } from '@/components/MatchViews';
import { enter, PressableScale } from '@/components/motion';
import { Page, TabHeader, useRefresh } from '@/components/Screen';
import { EmptyState, ErrorState, OfflineNotice, SkeletonRows, T } from '@/components/ui';
import { formatDate, madridToday } from '@/lib/format';
import { tick } from '@/lib/haptics';
import { addDays, defaultDay, matchDays, weekOf, type DayStats } from '@/lib/insights';
import { useLang, usePrefs } from '@/state/prefs';
import { useTheme } from '@/theme';
import { radius, space, touch } from '@/theme/tokens';

/** Small progress ring for one day: how many of its games are finished (orange) or live (red-orange). */
function DayRing({ stats, size = 26 }: { stats?: DayStats; size?: number }) {
  const { colors } = useTheme();
  if (!stats) return <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}><View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: colors.track }} /></View>;
  const r = size / 2 - 3, len = 2 * Math.PI * r;
  const done = stats.finished / stats.total, live = (stats.finished + stats.live) / stats.total;
  return (
    <Svg width={size} height={size} style={{ transform: [{ rotate: '-90deg' }] }}>
      <Circle cx={size / 2} cy={size / 2} r={r} stroke={colors.track} strokeWidth={4} fill="none" />
      {live > done ? <Circle cx={size / 2} cy={size / 2} r={r} stroke={colors.live} strokeWidth={4} fill="none" strokeDasharray={`${len * live} ${len}`} strokeLinecap="round" /> : null}
      {done > 0 ? <Circle cx={size / 2} cy={size / 2} r={r} stroke={colors.accentFill} strokeWidth={4} fill="none" strokeDasharray={`${len * done} ${len}`} strokeLinecap="round" /> : null}
    </Svg>
  );
}

function WeekStrip({ days, stats, selected, today, onSelect }: { days: string[]; stats: Map<string, DayStats>; selected: string; today: string; onSelect: (d: string) => void }) {
  const { colors } = useTheme();
  const lang = useLang();
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
      {days.map((d) => {
        const sel = d === selected;
        const s = stats.get(d);
        return (
          <PressableScale key={d} accessibilityRole="button" accessibilityState={{ selected: sel }} scaleTo={0.94}
            accessibilityLabel={`${formatDate(d, lang, { weekday: 'long', day: 'numeric', month: 'long' })}${s ? `, ${s.total}` : ''}`}
            onPress={() => { tick(); onSelect(d); }}
            style={[styles.day, sel && { backgroundColor: colors.text }]}>
            <T v="tiny" color={sel ? colors.bg : d === today ? colors.accent : colors.textMuted} style={{ textTransform: 'uppercase' }}>
              {formatDate(d, lang, { weekday: 'narrow', day: undefined, month: undefined })}
            </T>
            <DayRing stats={s} />
            <T v="caption" num color={sel ? colors.bg : s ? colors.text : colors.textMuted}>{Number(d.slice(8, 10))}</T>
          </PressableScale>
        );
      })}
    </View>
  );
}

export default function CalendarScreen() {
  const { t } = useTranslation();
  const lang = useLang();
  const { colors } = useTheme();
  const { prefs } = usePrefs();
  const matches = useAllMatches();
  const live = useLiveMatches();
  const refresh = useRefresh([matches.refetch, live.refetch]);
  const today = madridToday();

  // Live scores come from the cheap polled query; they replace the same games in the full list.
  const all = useMemo(() => {
    const byId = new Map((live.data ?? []).map((m) => [m.id, m]));
    return (matches.data ?? []).map((m) => byId.get(m.id) ?? m);
  }, [matches.data, live.data]);
  const stats = useMemo(() => matchDays(all), [all]);
  const [selected, setSelected] = useState<string | null>(null); // null = follow the default day as data arrives
  const day = selected ?? defaultDay(stats, today);
  const week = weekOf(day);
  const games = useMemo(() => all.filter((m) => m.date === day && m.state !== 'unscheduled')
    .sort((a, b) => (a.start_utc ?? '').localeCompare(b.start_utc ?? '') || a.id - b.id), [all, day]);
  const rounds = [...new Set(games.map((m: Match) => m.round))];
  const s = stats.get(day);

  const jump = (n: number) => { tick(); setSelected(addDays(day, n)); };
  const nextGameDay = () => {
    const next = [...stats.keys()].sort().find((d) => d > day);
    if (next) { tick(); setSelected(next); }
  };

  return (
    <View style={{ flex: 1 }}>
      <TabHeader title={t('calendar.title')} subtitle={formatDate(day, lang, { weekday: undefined, day: undefined, month: 'long', year: 'numeric' })} refresh={refresh} />
      <Page refresh={refresh}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: space.sm }}>
          <PressableScale accessibilityRole="button" accessibilityLabel={t('calendar.prevWeek')} onPress={() => jump(-7)} style={styles.arrow}>
            <Icon name="chevronLeft" size={20} color={colors.text} />
          </PressableScale>
          <PressableScale accessibilityRole="button" onPress={() => { tick(); setSelected(defaultDay(stats, today)); }} style={{ minHeight: touch, justifyContent: 'center', paddingHorizontal: space.md }}>
            <T v="label" color={colors.accent}>{t('common.today')}</T>
          </PressableScale>
          <PressableScale accessibilityRole="button" accessibilityLabel={t('calendar.nextWeek')} onPress={() => jump(7)} style={styles.arrow}>
            <Icon name="chevron" size={20} color={colors.text} />
          </PressableScale>
        </View>
        <WeekStrip days={week} stats={stats} selected={day} today={today} onSelect={setSelected} />

        <View style={{ marginTop: space.xl, marginBottom: space.md, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', paddingHorizontal: space.xs }}>
          <View style={{ flex: 1, gap: 2 }}>
            <T v="title" accessibilityRole="header">{formatDate(day, lang, { weekday: 'long', day: 'numeric', month: 'long' })}</T>
            <T v="caption" muted>
              {s ? [rounds.map((r) => t('common.round', { n: r })).join(' · '), t('calendar.dayCount', { done: s.finished, total: s.total })].filter(Boolean).join(' · ') : t('calendar.noGames')}
            </T>
          </View>
        </View>

        {matches.isPending ? <SkeletonRows n={4} height={86} />
          : !matches.data ? <ErrorState onRetry={() => matches.refetch()} />
          : games.length === 0 ? (
            <View>
              <EmptyState icon="calendar" text={t('calendar.restDay')} />
              <PressableScale accessibilityRole="button" onPress={nextGameDay} style={[styles.next, { borderColor: colors.border }]}>
                <T v="label">{t('calendar.nextGameDay')}</T>
                <Icon name="chevron" size={18} color={colors.accent} />
              </PressableScale>
            </View>
          ) : (
            <View style={{ gap: space.sm }}>
              {games.map((m, i) => <Animated.View key={m.id} entering={enter(i)}><MatchCard m={m} highlightTeam={prefs.favoriteTeamId} /></Animated.View>)}
            </View>
          )}
        <OfflineNotice offline={matches.isError} />
      </Page>
    </View>
  );
}

const styles = StyleSheet.create({
  day: { width: 44, paddingVertical: space.sm, borderRadius: radius.pill, alignItems: 'center', gap: 6 },
  arrow: { width: touch, height: touch, alignItems: 'center', justifyContent: 'center' },
  next: { alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: touch, paddingHorizontal: space.lg, borderRadius: radius.pill, borderWidth: StyleSheet.hairlineWidth },
});
