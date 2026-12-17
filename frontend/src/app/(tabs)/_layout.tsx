import { Tabs } from 'expo-router';
import type { BottomTabBarProps, BottomTabNavigationOptions } from 'expo-router/tabs';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Easing as RNEasing, StyleSheet, View } from 'react-native';
import Animated, { type SharedValue, useAnimatedStyle, useReducedMotion, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, type IconName } from '@/components/Icon';
import { DUR, EXPO_OUT, PressableScale } from '@/components/motion';
import { T } from '@/components/ui';
import { tick } from '@/lib/haptics';
import { useTheme } from '@/theme';

const ICONS: Record<string, IconName> = { index: 'bars', today: 'pulse', calendar: 'calendar', news: 'news', settings: 'gear' };

const SLIDE = 18; // px a tab screen glides in from, toward the side of the tab it came from

/** Tab screens cross-fade with a short glide toward the tab you picked (the bar's indicator moves the same way). */
const glide: NonNullable<BottomTabNavigationOptions['sceneStyleInterpolator']> = ({ current }) => ({
  sceneStyle: {
    opacity: current.progress.interpolate({ inputRange: [-1, 0, 1], outputRange: [0, 1, 0] }),
    transform: [{ translateX: current.progress.interpolate({ inputRange: [-1, 0, 1], outputRange: [-SLIDE, 0, SLIDE] }) }],
  },
});
const GLIDE_SPEC = { animation: 'timing', config: { duration: DUR.base, easing: RNEasing.bezier(0.22, 1, 0.36, 1) } } as const;

const BAR_H = 62, CIRCLE = 58, RING = 6, LIFT = 18;

// The bar has one colour: black in the dark theme, cream in the light one (a very light bar would vanish against the page).
const BAR = { dark: '#1A1A1A', light: '#EFE8D6' };
const DIM = { dark: '#8A8A85', light: '#7B7563' };

/** Fixed bar across the bottom, all in one colour. The selected tab rises in a circle of the bar's colour, ringed with the
 * page's own colour so the page seems to bite into the bar around it. Changing tab, the circle first sinks, glides along
 * the bar and rises again (no bounce); the icon of each tab follows it. */
function TabBar({ state, descriptors, emitter, navigateToTab }: BottomTabBarProps) {
  const { colors, scheme } = useTheme();
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const [width, setWidth] = useState(0);
  const n = state.routes.length;
  const cell = width ? width / n : 0;
  const at = useSharedValue(state.index);
  const lift = useSharedValue(1);
  useEffect(() => {
    if (reduced) { at.value = state.index; return; }
    at.value = withTiming(state.index, { duration: DUR.slow, easing: EXPO_OUT });
    lift.value = withSequence(withTiming(0, { duration: DUR.fast, easing: EXPO_OUT }), withTiming(1, { duration: DUR.slow, easing: EXPO_OUT }));
  }, [state.index, reduced, at, lift]);
  const bar = BAR[scheme], dim = DIM[scheme];
  const circle = useAnimatedStyle(() => ({ transform: [{ translateX: at.value * cell + (cell - CIRCLE) / 2 }, { translateY: -LIFT * lift.value }] }));
  return (
    <View style={[styles.bar, { backgroundColor: bar, paddingBottom: insets.bottom, borderTopColor: scheme === 'light' ? 'rgba(0,0,0,0.14)' : 'rgba(255,255,255,0.08)' }]}
      accessibilityRole="tablist" onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {cell > 0 && <Animated.View pointerEvents="none" style={[styles.circle, { backgroundColor: bar, borderColor: colors.bgBottom }, circle]} />}
      <View style={styles.row}>
        {state.routes.map((route, i) => {
          const focused = state.index === i;
          const label = descriptors[route.key].options.title ?? route.name;
          return (
            <PressableScale key={route.key} accessibilityRole="tab" accessibilityState={{ selected: focused }} accessibilityLabel={label} scaleTo={0.92}
              onPress={() => {
                const e = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
                if (!focused && !e.defaultPrevented) { tick(); navigateToTab(route.key); }
              }}
              style={styles.tab}>
              <TabFace at={at} lift={lift} i={i} icon={ICONS[route.name] ?? 'ball'} label={label} lit={colors.accentFill} dim={dim} text={colors.text} />
            </PressableScale>
          );
        })}
      </View>
    </View>
  );
}

/** One tab: its icon rises with the circle when it is the selected one, and fades between dim and lit as the circle passes. */
function TabFace({ at, lift, i, icon, label, lit, dim, text }: { at: SharedValue<number>; lift: SharedValue<number>; i: number; icon: IconName; label: string; lit: string; dim: string; text: string }) {
  // 'worklet': the animations below run on the UI thread, which cannot call an ordinary function (this crashed the app on launch)
  const near = (v: number) => { 'worklet'; return Math.max(0, 1 - Math.abs(v - i)); };
  const on = useAnimatedStyle(() => ({ opacity: near(at.value), transform: [{ translateY: -LIFT * near(at.value) * lift.value }] }));
  const off = useAnimatedStyle(() => ({ opacity: 1 - near(at.value) }));
  const labelColor = useAnimatedStyle(() => ({ opacity: 0.55 + 0.45 * near(at.value) }));
  return (
    <View style={styles.face}>
      <Animated.View style={[styles.icon, off]}><Icon name={icon} size={22} color={dim} /></Animated.View>
      <Animated.View style={[styles.icon, on, { position: 'absolute', top: 0 }]}><Icon name={icon} size={22} color={lit} /></Animated.View>
      <Animated.View style={labelColor}><T v="tiny" color={text} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85} style={{ letterSpacing: 0 }}>{label}</T></Animated.View>
    </View>
  );
}

export default function TabsLayout() {
  const { t } = useTranslation();
  const reduced = useReducedMotion();
  return (
    <Tabs tabBar={(p) => <TabBar {...p} />} screenOptions={{
      headerShown: false, sceneStyle: { backgroundColor: 'transparent' },
      ...(reduced ? {} : { animation: 'shift', sceneStyleInterpolator: glide, transitionSpec: GLIDE_SPEC }),
    }}>
      <Tabs.Screen name="index" options={{ title: t('tabs.standings') }} />
      <Tabs.Screen name="today" options={{ title: t('tabs.today') }} />
      <Tabs.Screen name="calendar" options={{ title: t('tabs.calendar') }} />
      <Tabs.Screen name="news" options={{ title: t('tabs.news') }} />
      <Tabs.Screen name="settings" options={{ title: t('tabs.settings') }} />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  bar: { position: 'absolute', left: 0, right: 0, bottom: 0, borderTopWidth: StyleSheet.hairlineWidth },
  row: { flexDirection: 'row', height: BAR_H },
  circle: { position: 'absolute', top: -CIRCLE / 2 + 12, left: 0, width: CIRCLE, height: CIRCLE, borderRadius: CIRCLE / 2, borderWidth: RING },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  face: { alignItems: 'center', justifyContent: 'flex-end', height: BAR_H - 12, gap: 4 },
  icon: { alignItems: 'center', justifyContent: 'center', height: 24 },
});
