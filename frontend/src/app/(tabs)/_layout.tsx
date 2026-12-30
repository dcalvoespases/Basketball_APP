import { Tabs } from 'expo-router';
import type { BottomTabBarProps, BottomTabNavigationOptions } from 'expo-router/tabs';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Easing as RNEasing, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { type SharedValue, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSequence, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { Icon, type IconName } from '@/components/Icon';
import { DUR, EXPO_OUT, PressableScale, SMOOTH_OUT } from '@/components/motion';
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

// Geometry of the bar (px). The bar floats above the bottom of the screen, with rounded corners and the page showing around it.
// Every tab keeps its place in the row; behind the selected one sits an orange circle, and a small bump rises from the bar's
// top edge above it. Bump and circle slide along when the tab changes.
const H = 62, BW = 34, BH = 9, CIRCLE = 38, ICON_Y = 22;
const SIDE = 12, MAX_W = 440, R = 26;
const END = BW + 0.7 * R; // the first and last tab's centre is at least this far in, so their bump rises from the straight edge, not the corner
// The bump's trip when the tab changes: it shrinks (never vanishes), travels and grows back. The phases overlap (it starts
// moving while it shrinks and grows while it arrives), so the whole trip takes about a quarter of a second.
const SHRINK = 90, GROW = 190, MOVE = 230, MOVE_AFTER = 40, MIN = 0.4;

const BAR = { dark: '#1C1C1C', light: '#FFFFFF' };
const LINE = { dark: 'rgba(255,255,255,0.10)', light: 'rgba(0,0,0,0.14)' };
const DIM = { dark: '#8A8A85', light: '#77776F' };
const SHADOW = { dark: '0 4px 14px rgba(0,0,0,0.6)', light: '0 4px 14px rgba(20,20,20,0.16)' }; // tight: a wide soft shadow over the scrolling page is costly to draw

// The bump: a smooth swell on the bar's top edge, overlapping it by 2 px so both read as one piece.
const SWELL = `C${0.5 * BW} ${BH} ${0.5 * BW} 0 ${BW} 0C${1.5 * BW} 0 ${1.5 * BW} ${BH} ${2 * BW} ${BH}`;
const SWELL_FILL = `M0 ${BH + 2}L0 ${BH}${SWELL}L${2 * BW} ${BH + 2}Z`;
const SWELL_EDGE = `M0 ${BH}${SWELL}`;

/** Floating bottom bar. Tabs stay where they are; the selected one has a coloured circle behind its icon and a small bump above it.
 * Changing tab, the bump and the circle glide along the bar (ease-out, no bounce) while the icons change colour. */
function TabBar({ state, descriptors, emitter, navigateToTab }: BottomTabBarProps) {
  const { colors, scheme } = useTheme();
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const { width: screen } = useWindowDimensions();
  const n = state.routes.length;
  const W = Math.min(screen - 2 * SIDE, MAX_W);
  const pad = Math.max(0, (END - W / (2 * n)) / (1 - 1 / n));
  const cell = (W - 2 * pad) / n;
  const at = useSharedValue(state.index); // the circle and the icons
  const bumpAt = useSharedValue(state.index); // the bump
  const bumpScale = useSharedValue(1);
  useEffect(() => {
    if (reduced) { at.value = state.index; bumpAt.value = state.index; bumpScale.value = 1; return; }
    at.value = withTiming(state.index, { duration: DUR.base, easing: EXPO_OUT });
    bumpScale.value = withSequence(withTiming(MIN, { duration: SHRINK, easing: SMOOTH_OUT }), withTiming(1, { duration: GROW, easing: SMOOTH_OUT }));
    bumpAt.value = withDelay(MOVE_AFTER, withTiming(state.index, { duration: MOVE, easing: EXPO_OUT }));
  }, [state.index, reduced, at, bumpAt, bumpScale]);
  const bar = BAR[scheme], line = LINE[scheme];
  // only numbers and shared values inside these: the UI thread cannot call ordinary functions
  const bump = useAnimatedStyle(() => ({ transform: [{ translateX: pad + (bumpAt.value + 0.5) * cell - BW }, { scaleX: bumpScale.value }, { scaleY: bumpScale.value }] }));
  const disc = useAnimatedStyle(() => ({ transform: [{ translateX: pad + (at.value + 0.5) * cell - CIRCLE / 2 }] }));
  return (
    <View pointerEvents="box-none" style={[styles.wrap, { width: W, left: (screen - W) / 2, bottom: Math.max(insets.bottom, 10) + 4 }]} accessibilityRole="tablist">
      <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: BH, bottom: 0, borderRadius: R, backgroundColor: bar, borderWidth: StyleSheet.hairlineWidth, borderColor: line, boxShadow: SHADOW[scheme] }} />
      <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: 0, top: 0, width: 2 * BW, height: BH + 3, transformOrigin: '50% 100%' }, bump]}>
        <Svg width={2 * BW} height={BH + 3}>
          <Path d={SWELL_FILL} fill={bar} />
          <Path d={SWELL_EDGE} fill="none" stroke={line} strokeWidth={StyleSheet.hairlineWidth} />
        </Svg>
      </Animated.View>
      <Animated.View pointerEvents="none" style={[styles.disc, { backgroundColor: colors.accentFill }, disc]} />
      <View style={[styles.row, { left: pad, right: pad }]}>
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
              <TabFace at={at} i={i} icon={ICONS[route.name] ?? 'ball'} label={label} dim={DIM[scheme]} lit={colors.onAccent} text={colors.text} />
            </PressableScale>
          );
        })}
      </View>
    </View>
  );
}

/** One tab: the icon changes from dim to the colour that reads on the circle, and the label from dim to bright, as the circle passes. */
function TabFace({ at, i, icon, label, dim, lit, text }: { at: SharedValue<number>; i: number; icon: IconName; label: string; dim: string; lit: string; text: string }) {
  const off = useAnimatedStyle(() => ({ opacity: 1 - Math.max(0, 1 - Math.abs(at.value - i)) }));
  const on = useAnimatedStyle(() => ({ opacity: Math.max(0, 1 - Math.abs(at.value - i)) }));
  const t = (color: string) => <T v="tiny" color={color} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85} style={{ letterSpacing: 0 }}>{label}</T>;
  return (
    <View style={styles.face}>
      <View style={styles.icon}>
        <Animated.View style={off}><Icon name={icon} size={22} color={dim} /></Animated.View>
        <Animated.View style={[StyleSheet.absoluteFill, styles.center, on]}><Icon name={icon} size={22} color={lit} /></Animated.View>
      </View>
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
  wrap: { position: 'absolute', height: BH + H },
  row: { position: 'absolute', top: BH, height: H, flexDirection: 'row' },
  tab: { flex: 1, height: H, alignItems: 'center', paddingTop: ICON_Y - 12 },
  face: { alignItems: 'center', gap: 8, width: 84 }, // wider than the tab: a long label (Classificació) may spill over its neighbours
  icon: { alignItems: 'center', justifyContent: 'center', width: 24, height: 24 },
  center: { alignItems: 'center', justifyContent: 'center' },
  disc: { position: 'absolute', left: 0, top: BH + ICON_Y - CIRCLE / 2, width: CIRCLE, height: CIRCLE, borderRadius: CIRCLE / 2 },
});
