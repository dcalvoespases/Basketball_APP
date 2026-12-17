import { Tabs } from 'expo-router';
import type { BottomTabBarProps, BottomTabNavigationOptions } from 'expo-router/tabs';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Easing as RNEasing, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { type SharedValue, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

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

// Geometry of the floating bar (px). The bar is a rounded bar; a "bump" rises from its top edge above the selected tab,
// and a circle with a soft halo sits on the bump. Bump and circle slide along when the tab changes.
const H = 56, EXTRA = 38, PADX = 42, BW = 52, BH = 26, CIRCLE = 44, HALO = CIRCLE + 8;
const RISE = 10; // the circle's centre sits this far above the bar's top edge, so the bump shows as a cradle under it

const BAR = { dark: '#1C1C1C', light: '#FFFFFF' };
const LINE = { dark: 'rgba(255,255,255,0.10)', light: 'rgba(0,0,0,0.14)' };
const DIM = { dark: '#8A8A85', light: '#77776F' };
const SHADOW = { dark: '0 8px 24px rgba(0,0,0,0.55)', light: '0 8px 24px rgba(20,20,20,0.12)' };

// The bump: a smooth hill (a fixed shape) that overlaps the bar's top edge by 2 px so both read as one piece.
const HILL = `C${0.5 * BW} ${BH} ${0.5 * BW} 0 ${BW} 0C${1.5 * BW} 0 ${1.5 * BW} ${BH} ${2 * BW} ${BH}`;
const HILL_FILL = `M0 ${BH + 2}L0 ${BH}${HILL}L${2 * BW} ${BH + 2}Z`;
const HILL_EDGE = `M0 ${BH}${HILL}`;

/** Floating bar. The selected tab has a bump above it and a circle on the bump; changing tab, the bump and the circle glide
 * along the bar to the new one (ease-out, no bounce) while the icons cross-fade between the circle and the bar. */
function TabBar({ state, descriptors, emitter, navigateToTab }: BottomTabBarProps) {
  const { colors, scheme } = useTheme();
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const { width: screen } = useWindowDimensions();
  const n = state.routes.length;
  const W = Math.min(screen - 24, 440);
  const cell = (W - 2 * PADX) / n;
  const at = useSharedValue(state.index);
  useEffect(() => {
    at.value = reduced ? state.index : withTiming(state.index, { duration: DUR.slow, easing: EXPO_OUT });
  }, [state.index, reduced, at]);
  const bar = BAR[scheme], line = LINE[scheme];
  // only numbers and shared values inside these: the UI thread cannot call ordinary functions
  const bump = useAnimatedStyle(() => ({ transform: [{ translateX: PADX + (at.value + 0.5) * cell - BW }] }));
  const ring = useAnimatedStyle(() => ({ transform: [{ translateX: PADX + (at.value + 0.5) * cell - HALO / 2 }] }));
  return (
    <View pointerEvents="box-none" style={[styles.wrap, { bottom: Math.max(insets.bottom, 10) + 4 }]}>
      <View pointerEvents="box-none" style={{ width: W, height: EXTRA + H }} accessibilityRole="tablist">
        <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: EXTRA, height: H, borderRadius: H / 2, backgroundColor: bar, borderWidth: StyleSheet.hairlineWidth, borderColor: line, boxShadow: SHADOW[scheme] }} />
        <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: 0, top: EXTRA - BH, width: 2 * BW, height: BH + 2 }, bump]}>
          <Svg width={2 * BW} height={BH + 2}>
            <Path d={HILL_FILL} fill={bar} />
            <Path d={HILL_EDGE} fill="none" stroke={line} strokeWidth={1} />
          </Svg>
        </Animated.View>
        <Animated.View pointerEvents="none" style={[styles.halo, { borderColor: colors.accentFill }, ring]}>
          <View style={[styles.circle, { backgroundColor: colors.accentFill }]}>
            {state.routes.map((route, i) => <CircleIcon key={route.key} at={at} i={i} icon={ICONS[route.name] ?? 'ball'} color={colors.onAccent} />)}
          </View>
        </Animated.View>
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
                <TabFace at={at} i={i} icon={ICONS[route.name] ?? 'ball'} label={label} dim={DIM[scheme]} text={colors.text} />
              </PressableScale>
            );
          })}
        </View>
      </View>
    </View>
  );
}

/** The icon inside the moving circle: visible only while the circle is over this tab. */
function CircleIcon({ at, i, icon, color }: { at: SharedValue<number>; i: number; icon: IconName; color: string }) {
  const style = useAnimatedStyle(() => ({ opacity: Math.max(0, 1 - Math.abs(at.value - i)) }));
  return <Animated.View style={[StyleSheet.absoluteFill, styles.center, style]}><Icon name={icon} size={22} color={color} /></Animated.View>;
}

/** One tab in the bar: dim icon and label; when the circle arrives the icon moves up into it and the label turns bright. */
function TabFace({ at, i, icon, label, dim, text }: { at: SharedValue<number>; i: number; icon: IconName; label: string; dim: string; text: string }) {
  const off = useAnimatedStyle(() => ({ opacity: 1 - Math.max(0, 1 - Math.abs(at.value - i)) }));
  const on = useAnimatedStyle(() => ({ opacity: Math.max(0, 1 - Math.abs(at.value - i)) }));
  const t = (color: string) => <T v="tiny" color={color} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85} style={{ letterSpacing: 0 }}>{label}</T>;
  return (
    <View style={styles.face}>
      <Animated.View style={[styles.icon, off]}><Icon name={icon} size={22} color={dim} /></Animated.View>
      <View style={styles.center}>
        <Animated.View style={off}>{t(dim)}</Animated.View>
        <Animated.View style={[StyleSheet.absoluteFill, styles.center, on]}>{t(text)}</Animated.View>
      </View>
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
  wrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  row: { position: 'absolute', top: EXTRA, left: PADX, right: PADX, height: H, flexDirection: 'row' },
  tab: { flex: 1, height: H, alignItems: 'center', justifyContent: 'center' },
  face: { alignItems: 'center', gap: 4, width: 84 }, // wider than the tab: a long label (Classificació) may spill over its neighbours
  icon: { alignItems: 'center', justifyContent: 'center', height: 24 },
  center: { alignItems: 'center', justifyContent: 'center' },
  halo: { position: 'absolute', left: 0, top: EXTRA - RISE - HALO / 2, width: HALO, height: HALO, borderRadius: HALO / 2, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  circle: { width: CIRCLE, height: CIRCLE, borderRadius: CIRCLE / 2, alignItems: 'center', justifyContent: 'center' },
});
