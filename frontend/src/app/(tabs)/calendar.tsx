import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, useWindowDimensions, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';

import { useMatchesWithLive } from '@/api/hooks';
import type { Match } from '@/api/types';
import { Half, LineBar } from '@/components/Half';
import { Icon } from '@/components/Icon';
import { MatchCard } from '@/components/MatchViews';
import { EXPO_OUT, Rise } from '@/components/motion';
import { Row } from '@/components/Row';
import { Page, useRefresh } from '@/components/Screen';
import { ErrorState, OfflineNotice, SkeletonRows, T } from '@/components/ui';
import { formatDate, formatTitle, madridToday } from '@/lib/format';
import { tick } from '@/lib/haptics';
import { addDays, addMonths, defaultDay, matchDays, monthGrid, weekOf, type DayStats } from '@/lib/insights';
import { useLang, usePrefs } from '@/state/prefs';
import { useTheme } from '@/theme';
import { maxContentWidth, SIDE, space, touch } from '@/theme/tokens';

type Marks = { stats: Map<string, DayStats>; selected: string; today: string; fav: Set<string>; going: Set<string>; onSelect: (d: string) => void };

/** One day: its weekday letter (week view only), its number, and a dot under it: grey when games are played, orange when your team plays or you
 * are going to a game.
 * Today's number is in the accent colour. In the month view the chosen day is a filled circle. */
function Day({ d, m, letter, dim, circled }: { d: string; m: Marks; letter?: boolean; dim?: boolean; circled?: boolean }) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const lang = useLang();
  const s = m.stats.get(d);
  const sel = d === m.selected, today = d === m.today, mine = m.fav.has(d), going = m.going.has(d);
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected: sel }} onPress={() => { tick(); m.onSelect(d); }}
      accessibilityLabel={`${formatDate(d, lang, { weekday: 'long', day: 'numeric', month: 'long' })}${s ? `, ${s.total}` : ''}${mine ? `, ${t('calendar.favoritePlays')}` : ''}${going ? `, ${t('attend.on')}` : ''}`}
      style={({ pressed }) => ({ flex: 1, minHeight: letter ? 70 : 50, alignItems: 'center', justifyContent: 'center', gap: 2, opacity: pressed ? 0.55 : dim ? 0.4 : 1 })}>
      {letter ? <T v="caption" muted>{formatTitle(d, lang, { weekday: 'narrow', day: undefined, month: undefined })}</T> : null}
      <View style={{ width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: circled && sel ? colors.text : 'transparent' }}>
        <T v="day" num style={sel || today ? { fontWeight: '600' } : undefined} color={circled && sel ? colors.bg : undefined}>{Number(d.slice(8, 10))}</T>
      </View>
      <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: mine || going ? colors.accentFill : s ? colors.line : 'transparent' }} />
    </Pressable>
  );
}

/** The ring that slides along the line to the chosen weekday (week view). */
function Slider({ col, width }: { col: number; width: number }) {
  const { colors } = useTheme();
  const reduced = useReducedMotion();
  const cell = (width - SIDE * 2) / 7;
  const x = useSharedValue(col);
  useEffect(() => { x.value = reduced ? col : withTiming(col, { duration: 320, easing: EXPO_OUT }); }, [col, reduced, x]);
  const a = useAnimatedStyle(() => ({ transform: [{ translateX: SIDE + x.value * cell + cell / 2 - 11 }] }));
  return <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: 0, top: -11, width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: colors.text, backgroundColor: colors.bg }, a]} />;
}

export default function CalendarScreen() {
  const { t } = useTranslation();
  const lang = useLang();
  const { colors } = useTheme();
  const { prefs } = usePrefs();
  const { width: screen } = useWindowDimensions();
  const matches = useMatchesWithLive();
  const refresh = useRefresh([matches.refetch]);
  const today = madridToday();
  const all = useMemo(() => matches.data ?? [], [matches.data]);
  const stats = useMemo(() => matchDays(all), [all]);
  const [selected, setSelected] = useState<string | null>(null); // null = follow the default day as data arrives
  const day = selected ?? defaultDay(stats, today);
  const week = weekOf(day);
  const [month, setMonth] = useState(false);
  const fav = new Set(prefs.favoriteTeamId == null ? []
    : all.filter((m) => m.home.team?.id === prefs.favoriteTeamId || m.away.team?.id === prefs.favoriteTeamId).map((m) => m.date ?? ''));
  const going = new Set(all.filter((m) => prefs.attending.includes(m.id)).map((m) => m.date ?? ''));
  const games = all.filter((m) => m.date === day && m.state !== 'unscheduled')
    .sort((a, b) => (a.start_utc ?? '').localeCompare(b.start_utc ?? '') || a.id - b.id);
  const rounds = [...new Set(games.map((m: Match) => m.round))];
  const marks: Marks = { stats, selected: day, today, fav, going, onSelect: setSelected };
  const near = Math.abs(Date.parse(day) - Date.parse(today)) < 183 * 86400000; // the month alone says which one it is

  const jump = (n: number) => {
    tick();
    if (!month) { setSelected(addDays(day, n * 7)); return; }
    const first = addMonths(day, n);
    setSelected([...stats.keys()].sort().find((d) => d.slice(0, 7) === first.slice(0, 7)) ?? first); // its first game day
  };
  const nextDay = [...stats.keys()].sort().find((d) => d > day);
  const btn = (label: string, onPress: () => void, extra?: object) => (
    <Pressable accessibilityRole="button" onPress={() => { tick(); onPress(); }} style={({ pressed }) => ({ minHeight: touch, paddingHorizontal: 8, justifyContent: 'center', opacity: pressed ? 0.55 : 1, ...extra })}>
      <T v="label" numberOfLines={1}>{label}</T>
    </Pressable>
  );
  const arrow = (name: 'chevronLeft' | 'chevron', label: string, n: number) => (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={() => jump(n)} style={({ pressed }) => ({ width: 40, height: touch, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.55 : 1 })}>
      <Icon name={name} size={20} color={colors.text} />
    </Pressable>
  );
  const head = (
    <>
      <T v="words" accessibilityRole="header" numberOfLines={1} style={{ flex: 1 }}>{formatTitle(day, lang, { weekday: undefined, day: undefined, month: 'long', year: near ? undefined : 'numeric' })}</T>
      {day !== today ? btn(t('common.today'), () => setSelected(today)) : null}
      {btn(t(month ? 'calendar.showWeek' : 'calendar.showMonth'), () => setMonth((v) => !v))}
      {arrow('chevronLeft', t(month ? 'calendar.prevMonth' : 'calendar.prevWeek'), -1)}
      {arrow('chevron', t(month ? 'calendar.nextMonth' : 'calendar.nextWeek'), 1)}
    </>
  );
  const weeks = month ? monthGrid(day) : [week];

  return (
    <Page flush refresh={refresh}>
      <Half head={head} top>
        <Rise id={month ? `m${day.slice(0, 7)}` : `w${week[0]}`} y={10} ms={320} at={0}>
          <View style={{ paddingHorizontal: SIDE, paddingBottom: space.md }}>
            {month ? (
              <View style={{ flexDirection: 'row' }}>
                {weeks[0].map((d) => <T key={d} v="caption" muted style={{ flex: 1, textAlign: 'center' }}>{formatTitle(d, lang, { weekday: 'narrow', day: undefined, month: undefined })}</T>)}
              </View>
            ) : null}
            {weeks.map((w) => (
              <View key={w[0]} style={{ flexDirection: 'row' }}>
                {w.map((d) => <Day key={d} d={d} m={marks} letter={!month} circled={month} dim={month && d.slice(0, 7) !== day.slice(0, 7)} />)}
              </View>
            ))}
          </View>
        </Rise>
      </Half>
      <View style={{ height: 32 }}>
        <LineBar />
        {!month ? <Slider col={Math.max(0, week.indexOf(day))} width={Math.min(screen, maxContentWidth)} /> : null}
      </View>

      <View style={{ paddingHorizontal: SIDE, marginTop: space.xl, marginBottom: space.sm }}>
        <T v="words" accessibilityRole="header">{formatTitle(day, lang, { weekday: 'long', day: 'numeric', month: 'long' })}</T>
        {rounds.length ? <T v="caption" muted>{rounds.map((r) => t('common.round', { n: r })).join(', ')}</T> : null}
      </View>

      {matches.isPending ? <SkeletonRows n={4} height={52} />
        : !matches.data ? <ErrorState onRetry={() => matches.refetch()} />
        : games.length === 0 ? (
          <>
            <T muted style={{ paddingHorizontal: SIDE, paddingTop: space.md }}>{t('calendar.restDay')}</T>
            {nextDay ? <Row name={t('calendar.nextGameDay')} onPress={() => { tick(); setSelected(nextDay); }} value={<Icon name="chevron" size={18} color={colors.textMuted} />} /> : null}
          </>
        ) : (
          <View style={{ marginTop: space.sm }}>
            {games.map((m, i) => <Rise key={m.id} i={Math.min(i, 8)} id={day}><MatchCard m={m} highlightTeam={prefs.favoriteTeamId} line={i > 0} /></Rise>)}
          </View>
        )}
      <OfflineNotice offline={matches.isError} />
    </Page>
  );
}
