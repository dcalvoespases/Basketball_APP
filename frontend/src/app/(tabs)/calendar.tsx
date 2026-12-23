import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';

import { useMatchesWithLive } from '@/api/hooks';
import type { Match } from '@/api/types';
import { Icon } from '@/components/Icon';
import { MatchCard } from '@/components/MatchViews';
import { enter, PressableScale, Swap } from '@/components/motion';
import { Page, TabHeader, useRefresh } from '@/components/Screen';
import { EmptyState, ErrorState, OfflineNotice, SkeletonRows, T } from '@/components/ui';
import { formatDate, madridToday } from '@/lib/format';
import { tick } from '@/lib/haptics';
import { addDays, addMonths, defaultDay, matchDays, monthGrid, weekOf, type DayStats } from '@/lib/insights';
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
      <Circle cx={size / 2} cy={size / 2} r={r} stroke={colors.textMuted} strokeOpacity={0.55} strokeWidth={4} fill="none" />
      {live > done ? <Circle cx={size / 2} cy={size / 2} r={r} stroke={colors.live} strokeWidth={4} fill="none" strokeDasharray={`${len * live} ${len}`} strokeLinecap="round" /> : null}
      {done > 0 ? <Circle cx={size / 2} cy={size / 2} r={r} stroke={colors.accentFill} strokeWidth={4} fill="none" strokeDasharray={`${len * done} ${len}`} strokeLinecap="round" /> : null}
    </Svg>
  );
}

/** One day cell: weekday letter (week view only), progress ring, the date, a star when your team plays, and a soft orange background when you attend a game. */
function DayCell({ d, s, sel, today, star, going, dim, letter, onSelect }: {
  d: string; s?: DayStats; sel: boolean; today: boolean; star: boolean; going: boolean; dim?: boolean; letter?: boolean; onSelect: (d: string) => void;
}) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const lang = useLang();
  return (
    <PressableScale accessibilityRole="button" accessibilityState={{ selected: sel }} scaleTo={0.94}
      accessibilityLabel={`${formatDate(d, lang, { weekday: 'long', day: 'numeric', month: 'long' })}${s ? `, ${s.total}` : ''}${star ? `, ${t('calendar.favoritePlays')}` : ''}${going ? `, ${t('attend.on')}` : ''}`}
      onPress={() => { tick(); onSelect(d); }}
      style={[styles.day, letter ? null : styles.monthDay, going && { backgroundColor: colors.goingBar }, sel && { backgroundColor: colors.text }, dim && !sel && { opacity: 0.35 }]}>
      {letter ? (
        <T v="tiny" color={sel ? colors.bg : today ? colors.accent : colors.textMuted}>
          {formatDate(d, lang, { weekday: 'narrow', day: undefined, month: undefined })}
        </T>
      ) : null}
      <DayRing stats={s} size={letter ? 26 : 20} />
      <T v="caption" num color={sel ? colors.bg : today ? colors.accent : s ? colors.text : colors.textMuted}>{Number(d.slice(8, 10))}</T>
      {star ? <View style={styles.star} pointerEvents="none"><Icon name="star" size={11} color={colors.accentFill} filled /></View> : null}
    </PressableScale>
  );
}

function WeekStrip({ days, ...rest }: { days: string[]; stats: Map<string, DayStats>; selected: string; today: string; fav: Set<string>; going: Set<string>; onSelect: (d: string) => void }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
      {days.map((d) => <DayCell key={d} d={d} s={rest.stats.get(d)} sel={d === rest.selected} today={d === rest.today} star={rest.fav.has(d)} going={rest.going.has(d)} letter onSelect={rest.onSelect} />)}
    </View>
  );
}

/** The whole month: a weekday header, then one row per week; days of the next/previous month are faded. */
function MonthGrid({ day, stats, selected, today, fav, going, onSelect }: { day: string; stats: Map<string, DayStats>; selected: string; today: string; fav: Set<string>; going: Set<string>; onSelect: (d: string) => void }) {
  const lang = useLang();
  const weeks = monthGrid(day);
  return (
    <View style={{ gap: 2 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        {weeks[0].map((d) => (
          <T key={d} v="tiny" muted style={{ width: 44, textAlign: 'center' }}>{formatDate(d, lang, { weekday: 'narrow', day: undefined, month: undefined })}</T>
        ))}
      </View>
      {weeks.map((w) => (
        <View key={w[0]} style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          {w.map((d) => <DayCell key={d} d={d} s={stats.get(d)} sel={d === selected} today={d === today} star={fav.has(d)} going={going.has(d)}
            dim={d.slice(0, 7) !== day.slice(0, 7)} onSelect={onSelect} />)}
        </View>
      ))}
    </View>
  );
}

export default function CalendarScreen() {
  const { t } = useTranslation();
  const lang = useLang();
  const { colors } = useTheme();
  const { prefs } = usePrefs();
  const matches = useMatchesWithLive();
  const refresh = useRefresh([matches.refetch]);
  const today = madridToday();
  const all = useMemo(() => matches.data ?? [], [matches.data]);
  const stats = useMemo(() => matchDays(all), [all]);
  const [selected, setSelected] = useState<string | null>(null); // null = follow the default day as data arrives
  const day = selected ?? defaultDay(stats, today);
  const week = weekOf(day);
  const [month, setMonth] = useState(false);
  const fav = useMemo(() => new Set(prefs.favoriteTeamId == null ? []
    : all.filter((m) => m.home.team?.id === prefs.favoriteTeamId || m.away.team?.id === prefs.favoriteTeamId).map((m) => m.date ?? '')), [all, prefs.favoriteTeamId]);
  const going = useMemo(() => new Set(all.filter((m) => prefs.attending.includes(m.id)).map((m) => m.date ?? '')), [all, prefs.attending]);
  const games = useMemo(() => all.filter((m) => m.date === day && m.state !== 'unscheduled')
    .sort((a, b) => (a.start_utc ?? '').localeCompare(b.start_utc ?? '') || a.id - b.id), [all, day]);
  const rounds = [...new Set(games.map((m: Match) => m.round))];
  const s = stats.get(day);

  const jump = (n: number) => {
    tick();
    if (!month) { setSelected(addDays(day, n * 7)); return; }
    const first = addMonths(day, n);
    setSelected([...stats.keys()].sort().find((d) => d.slice(0, 7) === first.slice(0, 7)) ?? first); // its first game day
  };
  const nextGameDay = () => {
    const next = [...stats.keys()].sort().find((d) => d > day);
    if (next) { tick(); setSelected(next); }
  };

  return (
    <View style={{ flex: 1 }}>
      <TabHeader title={t('calendar.title')} subtitle={formatDate(day, lang, { weekday: undefined, day: undefined, month: 'long', year: 'numeric' })} refresh={refresh} />
      <Page refresh={refresh}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: space.sm }}>
          <PressableScale accessibilityRole="button" accessibilityLabel={t(month ? 'calendar.prevMonth' : 'calendar.prevWeek')} onPress={() => jump(-1)} style={styles.arrow}>
            <Icon name="chevronLeft" size={20} color={colors.text} />
          </PressableScale>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.xs }}>
            <PressableScale accessibilityRole="button" onPress={() => { tick(); setSelected(defaultDay(stats, today)); }} style={{ minHeight: touch, justifyContent: 'center', paddingHorizontal: space.md }}>
              <T v="label" color={colors.accent}>{t('common.today')}</T>
            </PressableScale>
            <PressableScale accessibilityRole="switch" accessibilityState={{ checked: month }} onPress={() => { tick(); setMonth((v) => !v); }}
              style={[styles.toggle, { backgroundColor: colors.surfaceAlt }]}>
              <Icon name="calendar" size={15} color={colors.text} />
              <T v="label">{t(month ? 'calendar.showWeek' : 'calendar.showMonth')}</T>
            </PressableScale>
          </View>
          <PressableScale accessibilityRole="button" accessibilityLabel={t(month ? 'calendar.nextMonth' : 'calendar.nextWeek')} onPress={() => jump(1)} style={styles.arrow}>
            <Icon name="chevron" size={20} color={colors.text} />
          </PressableScale>
        </View>
        <Swap k={month ? `m${day.slice(0, 7)}` : `w${week[0]}`}>
          {month ? <MonthGrid day={day} stats={stats} selected={day} today={today} fav={fav} going={going} onSelect={setSelected} />
            : <WeekStrip days={week} stats={stats} selected={day} today={today} fav={fav} going={going} onSelect={setSelected} />}
        </Swap>

        <View style={{ marginTop: space.xl, marginBottom: space.md, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', paddingHorizontal: space.xs }}>
          <View style={{ flex: 1, gap: 2 }}>
            <T v="title" accessibilityRole="header">{formatDate(day, lang, { weekday: 'long', day: 'numeric', month: 'long' })}</T>
            <T v="caption" muted>
              {s ? [rounds.map((r) => t('common.round', { n: r })).join(' · '), t('calendar.dayCount', { done: s.finished, total: s.total })].filter(Boolean).join(' · ') : matches.isPending ? ' ' : t('calendar.noGames')}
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
  monthDay: { paddingVertical: 5, borderRadius: radius.md, gap: 3 },
  star: { position: 'absolute', top: 2, right: 3 },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: touch - 8, paddingHorizontal: space.md, borderRadius: radius.pill },
  arrow: { width: touch, height: touch, alignItems: 'center', justifyContent: 'center' },
  next: { alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: touch, paddingHorizontal: space.lg, borderRadius: radius.pill, borderWidth: StyleSheet.hairlineWidth },
});
