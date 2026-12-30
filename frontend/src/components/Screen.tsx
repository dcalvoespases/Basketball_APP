import { FlashList, type FlashListProps } from '@shopify/flash-list';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, RefreshControl, ScrollView, View, type RefreshControlProps } from 'react-native';
import Animated, { cancelAnimation, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming, Easing } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { bump } from '@/lib/haptics';
import { useTheme } from '@/theme';
import { maxContentWidth, space, touch } from '@/theme/tokens';

import { Icon } from './Icon';
import { DUR, EXPO_OUT, PressableScale } from './motion';
import { Backdrop } from './Backdrop';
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

/** Small refresh icon that spins while a user-triggered refresh runs. */
export function RefreshButton({ refresh }: { refresh: RefreshControlProps }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const reduced = useReducedMotion();
  const turn = useSharedValue(0);
  const spin = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.value}deg` }] }));
  useEffect(() => {
    if (refresh.refreshing && !reduced) turn.value = withRepeat(withTiming(360, { duration: 800, easing: Easing.linear }), -1);
    else { cancelAnimation(turn); turn.value = withTiming(0, { duration: DUR.fast }); }
  }, [refresh.refreshing, reduced, turn]);
  return (
    <PressableScale accessibilityRole="button" accessibilityLabel={t('common.refresh')} accessibilityState={{ busy: !!refresh.refreshing }}
      onPress={() => { if (!refresh.refreshing) refresh.onRefresh?.(); }}
      hitSlop={8} style={{ minWidth: touch, minHeight: touch, alignItems: 'center', justifyContent: 'center' }}>
      <Animated.View style={spin}><Icon name="refresh" size={22} color={colors.text} /></Animated.View>
    </PressableScale>
  );
}

/** Title bar used by the three tab screens (they have no native header). */
export function TabHeader({ title, subtitle, refresh }: { title: string; subtitle?: string; refresh?: RefreshControlProps }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={{ paddingTop: insets.top + space.sm, paddingBottom: space.xs }}>
      <View style={{ width: '100%', maxWidth: maxContentWidth, alignSelf: 'center', paddingLeft: space.lg, paddingRight: space.sm, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <View style={{ flexShrink: 1 }}>
          {/* 23 px fits the longest title (CLASSIFICACIÓ); shrinks further on narrow phones instead of cutting */}
          <T v="display" accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}
            style={{ textTransform: 'uppercase', fontSize: 23, lineHeight: 28 }}>{title}</T>
          {subtitle ? <T v="caption" muted numberOfLines={2}>{subtitle}</T> : null}
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          {refresh ? <RefreshButton refresh={refresh} /> : null}
        </View>
      </View>
    </View>
  );
}

/** Frame of a screen opened on top of the tabs (game, team, player): a solid background with the court, so the screen
 * underneath no longer shows through while it slides in. */
export function Frame({ children }: { children: ReactNode }) {
  return <View style={{ flex: 1 }}><Backdrop />{children}</View>;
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

const BAR_ROOM = 144; // the last row can scroll clear of the floating tab bar, also above a phone's three-button navigation

export function Page({ children, refresh, tight }: { children: ReactNode; refresh?: RefreshControlProps; tight?: boolean }) {
  return (
    <Pullable refresh={refresh}>
      <ScrollView style={{ flex: 1 }} {...bouncy} refreshControl={refresh ? <RefreshControl {...refresh} /> : undefined}
        contentContainerStyle={{ padding: space.lg, paddingTop: tight ? space.xs : space.lg, paddingBottom: BAR_ROOM, width: '100%', maxWidth: maxContentWidth, alignSelf: 'center' }} keyboardShouldPersistTaps="handled">
        {children}
      </ScrollView>
    </Pullable>
  );
}

const Gap = () => <View style={{ height: space.sm }} />;

/** A page that is one long list (news). Only the cards near the screen exist, and a card that scrolls out is reused for the next
 * one (FlashList), so a hundred stories scroll like ten. Rows must take everything from their item: they keep no state of their own. */
export function ListPage<I>({ refresh, ...list }: FlashListProps<I> & { refresh: RefreshControlProps }) {
  return (
    <Pullable refresh={refresh}>
      <View style={{ flex: 1, width: '100%', maxWidth: maxContentWidth, alignSelf: 'center' }}>
        <FlashList {...bouncy} refreshControl={<RefreshControl {...refresh} />} ItemSeparatorComponent={Gap} keyboardShouldPersistTaps="handled"
          maintainVisibleContentPosition={{ disabled: true }} // a filter replaces the whole list: nothing to hold in place
          contentContainerStyle={{ padding: space.lg, paddingBottom: BAR_ROOM }} {...list} />
      </View>
    </Pullable>
  );
}
