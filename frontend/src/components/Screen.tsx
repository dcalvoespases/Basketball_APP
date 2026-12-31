import { FlashList, type FlashListProps } from '@shopify/flash-list';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, Pressable, RefreshControl, ScrollView, View, type RefreshControlProps } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { bump } from '@/lib/haptics';
import { useTheme } from '@/theme';
import { maxContentWidth, space, touch } from '@/theme/tokens';

import { Icon } from './Icon';
import { DUR, EXPO_OUT } from './motion';
import { T } from './ui';

/** Props that make every scroll view elastic (iOS bounce, Android stretch/glow). */
export const bouncy = { bounces: true, alwaysBounceVertical: true, overScrollMode: 'always' } as const;

/** Pull-to-refresh control that shows the spinner only for user-triggered refreshes. */
export function useRefresh(refetchers: (() => Promise<unknown>)[]): RefreshControlProps {
  const { colors } = useTheme();
  const [refreshing, setRefreshing] = useState(false);
  const latest = useRef(refetchers);
  useEffect(() => { latest.current = refetchers; });
  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    bump();
    try { await Promise.allSettled(latest.current.map((r) => r())); } finally { setRefreshing(false); }
  }, []);
  return { refreshing, onRefresh, tintColor: colors.accent, colors: [colors.accent] };
}

/** Frame of a screen opened on top of the tabs (game, team, player): one solid colour, so the screen underneath no longer shows through
 * while it slides in. */
export function Frame({ children }: { children: ReactNode }) {
  const { colors } = useTheme();
  return <View style={{ flex: 1, backgroundColor: colors.bg }}>{children}</View>;
}

/** The fixed row of an inner page: the way back at the left, what the page is called in the middle, one button at the right. It stays
 * put while the page scrolls under it. */
export function TopBar({ title, right, tone = 'up' }: { title?: string; right?: ReactNode; tone?: 'up' | 'bg' }) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  return (
    <View style={{ backgroundColor: tone === 'up' ? colors.up : colors.bg, paddingTop: insets.top }}>
      <View style={{ minHeight: touch, flexDirection: 'row', alignItems: 'center', paddingLeft: 8, paddingRight: 8 }}>
        <Pressable accessibilityRole="button" accessibilityLabel={t('common.back')} hitSlop={4} onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
          style={({ pressed }) => ({ width: touch, height: touch, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.55 : 1 })}>
          <Icon name="chevronLeft" size={22} color={colors.text} />
        </Pressable>
        <T v="title" accessibilityRole="header" numberOfLines={1} style={{ flex: 1, textAlign: 'center' }}>{title ?? ''}</T>
        <View style={{ minWidth: touch, minHeight: touch, alignItems: 'center', justifyContent: 'center' }}>{right}</View>
      </View>
    </View>
  );
}

/** The last line of a page: when it was last updated, and the way to refresh it (pulling down works too). */
export function Foot({ refresh, updated }: { refresh?: RefreshControlProps; updated?: number }) {
  const { t, i18n } = useTranslation();
  if (!refresh || !updated) return null;
  const time = new Intl.DateTimeFormat(i18n.language, { hour: '2-digit', minute: '2-digit' }).format(updated);
  return (
    <Pressable accessibilityRole="button" onPress={() => { if (!refresh.refreshing) refresh.onRefresh?.(); }}
      style={({ pressed }) => ({ minHeight: touch + 4, alignItems: 'center', justifyContent: 'center', marginTop: space.sm, opacity: pressed ? 0.55 : 1 })}>
      <T muted>{t('common.updated', { time })}</T>
    </Pressable>
  );
}

const PULL_THRESHOLD = 80;

/** Web only: elastic pull-down at the top of any scroll view inside, refreshing once dragged past 80px (RefreshControl does this natively). */
export function Pullable({ refresh, children }: { refresh?: RefreshControlProps; children: ReactNode }) {
  const { colors } = useTheme();
  const pull = useSharedValue(0);
  const start = useRef<{ x: number; y: number } | null>(null);
  const dragged = useRef(0);
  const content = useAnimatedStyle(() => ({ transform: [{ translateY: pull.value }] }));
  const icon = useAnimatedStyle(() => ({ opacity: Math.min(1, pull.value / 40), transform: [{ rotate: `${pull.value * 4}deg` }] }));
  const busy = !!refresh?.refreshing;
  useEffect(() => { pull.set(withTiming(busy ? 48 : 0, { duration: DUR.base, easing: EXPO_OUT })); }, [busy, pull]); // settles, no bounce
  if (Platform.OS !== 'web' || !refresh) return <>{children}</>;

  const point = (e: any) => (e.nativeEvent?.touches?.[0] ?? e.nativeEvent?.changedTouches?.[0]) as { clientX: number; clientY: number } | undefined;
  const atTop = (e: any) => {
    for (let el = e.target as HTMLElement | null; el && el !== e.currentTarget; el = el.parentElement) if (el.scrollTop > 0) return false;
    return true;
  };
  return (
    <View style={{ flex: 1, overflow: 'hidden' }}
      {...({
        onTouchStart: (e: any) => { const p = point(e); start.current = p && atTop(e) && !busy ? { x: p.clientX, y: p.clientY } : null; dragged.current = 0; },
        onTouchMove: (e: any) => {
          const p = point(e);
          if (!start.current || !p) return;
          const dy = p.clientY - start.current.y;
          if (dy <= 0 || dy < Math.abs(p.clientX - start.current.x)) { dragged.current = 0; pull.set(0); return; }
          dragged.current = dy;
          pull.set(Math.min(120, dy * 0.45)); // rubber band: the content follows the finger at less than 1:1
        },
        onTouchEnd: () => {
          const go = start.current && dragged.current > PULL_THRESHOLD;
          start.current = null;
          if (go) refresh.onRefresh?.(); else pull.set(withTiming(0, { duration: DUR.base, easing: EXPO_OUT }));
        },
      } as object)}>
      <Animated.View pointerEvents="none" style={[{ position: 'absolute', top: 12, left: 0, right: 0, alignItems: 'center' }, icon]}>
        <Icon name="refresh" size={22} color={colors.accent} />
      </Animated.View>
      <Animated.View style={[{ flex: 1 }, content]}>{children}</Animated.View>
    </View>
  );
}

const BAR_ROOM = 128; // the last row can scroll clear of the floating tab bar, also above a phone's three-button navigation

/** A scrolling page. `flush`: no padding, the page lays out its own margins. `updated` (a time) adds the refresh line at the end; `bar` is false on
 * a page without the tab bar. */
export function Page({ children, refresh, updated, tight, flush, bar = true }: { children: ReactNode; refresh?: RefreshControlProps; updated?: number; tight?: boolean; flush?: boolean; bar?: boolean }) {
  const insets = useSafeAreaInsets();
  const pad = flush ? { paddingTop: 0 } : { padding: space.lg, paddingTop: tight ? space.xs : space.lg };
  return (
    <Pullable refresh={refresh}>
      <ScrollView style={{ flex: 1 }} {...bouncy} refreshControl={refresh ? <RefreshControl {...refresh} /> : undefined}
        contentContainerStyle={{ ...pad, paddingBottom: bar ? BAR_ROOM : space.xl + 16 + insets.bottom, width: '100%', maxWidth: maxContentWidth, alignSelf: 'center' }} keyboardShouldPersistTaps="handled">
        {children}
        <Foot refresh={refresh} updated={updated} />
      </ScrollView>
    </Pullable>
  );
}

const Gap = () => <View style={{ height: space.sm }} />;

/** A page that is one long list (news). Only the cards near the screen exist, and a card that scrolls out is reused for the next
 * one (FlashList), so a hundred stories scroll like ten. Rows must take everything from their item: they keep no state of their own.
 * `flush`: the rows lay out their own margins and there is no gap between them. */
export function ListPage<I>({ refresh, updated, flush, ListFooterComponent, contentContainerStyle, ...list }: FlashListProps<I> & { refresh: RefreshControlProps; updated?: number; flush?: boolean }) {
  return (
    <Pullable refresh={refresh}>
      <View style={{ flex: 1, width: '100%', maxWidth: maxContentWidth, alignSelf: 'center' }}>
        <FlashList {...bouncy} refreshControl={<RefreshControl {...refresh} />} ItemSeparatorComponent={flush ? undefined : Gap} keyboardShouldPersistTaps="handled"
          maintainVisibleContentPosition={{ disabled: true }} // a filter replaces the whole list: nothing to hold in place
          contentContainerStyle={{ ...(flush ? null : { padding: space.lg }), paddingBottom: BAR_ROOM, ...(contentContainerStyle as object) }}
          ListFooterComponent={<>{ListFooterComponent as ReactNode}<Foot refresh={refresh} updated={updated} /></>} {...list} />
      </View>
    </Pullable>
  );
}
