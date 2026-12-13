import { Tabs } from 'expo-router';
import type { BottomTabBarProps, BottomTabNavigationOptions } from 'expo-router/tabs';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Easing as RNEasing, StyleSheet, View } from 'react-native';
import Animated, { type SharedValue, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, type IconName } from '@/components/Icon';
import { DUR, EXPO_OUT, PressableScale } from '@/components/motion';
import { T } from '@/components/ui';
import { tick } from '@/lib/haptics';
import { useTheme } from '@/theme';
import { elevation, radius, touch } from '@/theme/tokens';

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

const PAD = 5, GAP = 2;

/** Floating black pill (in both themes). The lit tab sits on a lighter plate that slides from tab to tab, and
 * the icon and label of each tab fade between dim and lit as it passes, like a scoreboard. */
function TabBar({ state, descriptors, emitter, navigateToTab }: BottomTabBarProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const [width, setWidth] = useState(0);
  const n = state.routes.length;
  const cell = width ? (width - PAD * 2 - GAP * (n - 1)) / n : 0;
  const at = useSharedValue(state.index);
  useEffect(() => { at.value = reduced ? state.index : withTiming(state.index, { duration: DUR.base, easing: EXPO_OUT }); }, [state.index, reduced, at]);
  const plate = useAnimatedStyle(() => ({ transform: [{ translateX: at.value * (cell + GAP) }] }));
  return (
    <View pointerEvents="box-none" style={[styles.wrap, { bottom: Math.max(insets.bottom, 10) + 4 }]}>
      <View style={[styles.bar, { backgroundColor: colors.surfaceRaised, boxShadow: elevation.raised, borderColor: 'rgba(255,255,255,0.1)' }]}
        accessibilityRole="tablist" onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        {cell > 0 && <Animated.View pointerEvents="none" style={[styles.plate, { width: cell }, plate]} />}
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
              <TabFace at={at} i={i} icon={ICONS[route.name] ?? 'ball'} label={label} lit={colors.accentFill} />
            </PressableScale>
          );
        })}
      </View>
    </View>
  );
}

/** Icon and label drawn twice (dim and lit) and cross-faded by how close the sliding plate is. */
function TabFace({ at, i, icon, label, lit }: { at: SharedValue<number>; i: number; icon: IconName; label: string; lit: string }) {
  const on = useAnimatedStyle(() => ({ opacity: Math.max(0, 1 - Math.abs(at.value - i)) }));
  const off = useAnimatedStyle(() => ({ opacity: Math.min(1, Math.abs(at.value - i)) }));
  const face = (color: string, text: string) => (
    <>
      <Icon name={icon} size={20} color={color} />
      {/* five tabs: long labels (Classificació) shrink a little instead of being cut */}
      <T v="tiny" color={text} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85} style={{ letterSpacing: 0 }}>{label}</T>
    </>
  );
  return (
    <View style={styles.face}>
      <Animated.View style={[styles.layer, off]}>{face(DIM, DIM)}</Animated.View>
      <Animated.View style={[styles.layer, StyleSheet.absoluteFill, on]}>{face(lit, LIT_TEXT)}</Animated.View>
    </View>
  );
}

const DIM = '#8A8A85'; // inactive icons and labels on the always-dark bar
const LIT_TEXT = '#F5F5F2';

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
  wrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  bar: { flexDirection: 'row', width: '92%', maxWidth: 480, padding: PAD, gap: GAP, borderRadius: radius.pill, borderWidth: StyleSheet.hairlineWidth },
  plate: { position: 'absolute', top: PAD, bottom: PAD, left: PAD, borderRadius: radius.pill, backgroundColor: 'rgba(255,255,255,0.14)' },
  tab: { flex: 1, minHeight: touch + 8, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  face: { alignItems: 'center', justifyContent: 'center' },
  layer: { alignItems: 'center', justifyContent: 'center', gap: 3 },
});
