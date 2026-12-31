import { Tabs } from 'expo-router';
import type { BottomTabBarProps, BottomTabNavigationOptions } from 'expo-router/tabs';
import { type ReactNode, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Easing as RNEasing, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { type SharedValue, useAnimatedStyle, useDerivedValue, useReducedMotion, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { Icon, type IconName } from '@/components/Icon';
import { EXPO_OUT, PressableScale } from '@/components/motion';
import { T } from '@/components/ui';
import { tick } from '@/lib/haptics';
import { useTheme } from '@/theme';

const ICONS: Record<string, IconName> = { index: 'bars', today: 'pulse', calendar: 'calendar', news: 'news', settings: 'gear' };

const SLIDE = 24; // px a tab screen glides in from, toward the side of the tab it came from

/** Tab screens cross-fade with a short glide toward the tab you picked (the bar's indicator moves the same way). */
const glide: NonNullable<BottomTabNavigationOptions['sceneStyleInterpolator']> = ({ current }) => ({
  sceneStyle: {
    opacity: current.progress.interpolate({ inputRange: [-1, 0, 1], outputRange: [0, 1, 0] }),
    transform: [{ translateX: current.progress.interpolate({ inputRange: [-1, 0, 1], outputRange: [-SLIDE, 0, SLIDE] }) }],
  },
});
// It starts gently: a curve that does most of its road in the first instants loses it in the frames a new screen takes to be drawn.
const GLIDE_SPEC = { animation: 'timing', config: { duration: 360, easing: RNEasing.bezier(0.3, 0, 0.1, 1) } } as const;

// Geometry of the bar (px). The bar floats above the bottom of the screen, with rounded corners and the page showing around it.
// The line that crosses the app's pages runs along it, open around each icon, and the selected tab has the centre circle, in orange.
const H = 56, R = 14, SIDE = 12, MAX_W = 440, END = 44; // END: the first and last tab's centre is at least this far in, clear of the corner
const Y = 20, C = 16, ICON = 18, NAME = 37; // the line's height, the circle's radius, the icon size, the top of the names
const SW = 2, SWAP = 160; // the light's thickness; ms for the name to change
const RUN = { mass: 1, stiffness: 484, damping: 44, overshootClamping: true } as const; // no bounce, and a new tap halfway goes on from where the light is

const BAR = { dark: '#1B1E1C', light: '#FFFFFF' };
const LINE = { dark: '#303532', light: '#D9DEDB' };
const INK = { dark: '#454B48', light: '#BFC5C2' }; // the line at rest: far fainter than the icons
const DIM = { dark: '#9BA19E', light: '#5B615E' };
const SHADOW = { dark: '0 4px 14px rgba(0,0,0,0.6)', light: '0 4px 14px rgba(20,20,20,0.16)' }; // tight: a wide soft shadow over the scrolling page is costly to draw

/** Floating bottom bar. The selected tab is inside an orange circle. Changing tab, the circle opens into a piece of light of the same
 * length, which runs along the line, goes around every icon on its way (one half above it, the other below) and closes around the new tab. */
function TabBar({ state, descriptors, emitter, navigateToTab }: BottomTabBarProps) {
  const { colors, scheme } = useTheme();
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const { width: screen } = useWindowDimensions();
  const n = state.routes.length;
  const W = Math.min(screen - 2 * SIDE, MAX_W);
  const pad = Math.max(0, (END - W / (2 * n)) / (1 - 1 / n));
  const cell = (W - 2 * pad) / n;
  const p = useSharedValue(state.index); // where the light is, in tabs
  useEffect(() => { p.value = reduced ? state.index : withSpring(state.index, RUN); }, [state.index, reduced, p]);
  const bar = BAR[scheme], line = LINE[scheme], ink = INK[scheme];

  const cx = state.routes.map((_, i) => pad + cell * (i + 0.5));
  const stops = [1, ...cx.flatMap((x) => [x - C, x + C]), W - 1];
  const track = stops.map((x, i) => `${i % 2 ? `H${x}` : `M${x} ${Y}`}`).join('');
  const rings = cx.map((x) => `M${x - C} ${Y}a${C} ${C} 0 1 1 ${2 * C} 0a${C} ${C} 0 1 1 ${-2 * C} 0`).join('');
  return (
    <View pointerEvents="box-none" style={[styles.wrap, { width: W, left: (screen - W) / 2, bottom: Math.max(insets.bottom, 10) + 4 }]} accessibilityRole="tablist">
      <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, borderRadius: R, backgroundColor: bar, borderWidth: StyleSheet.hairlineWidth, borderColor: line, boxShadow: SHADOW[scheme] }} />
      <View pointerEvents="none" style={styles.art}>
        <Svg width={W} height={NAME}><Path d={track} stroke={ink} strokeWidth={1.5} fill="none" /></Svg>
      </View>
      <Light p={p} x0={cx[0] ?? 0} cell={cell} w={W}>
        <Svg width={W} height={NAME}><Path d={track + rings} stroke={colors.accentFill} strokeWidth={SW} fill="none" /></Svg>
      </Light>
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
              <TabFace p={p} i={i} focused={focused} icon={ICONS[route.name] ?? 'ball'} label={label} dim={DIM[scheme]} text={colors.text} />
            </PressableScale>
          );
        })}
      </View>
    </View>
  );
}

/** The orange copy of the line and its circles, seen only between the light's two ends. Along the road (line, half a circle, line) the
 * light always has the length of half a circle, so on a tab it is the whole circle, top and bottom. Two nested views with hidden overflow
 * cut away what is right of the front end and left of the back end; the drawing inside is moved back so it never shifts. */
function Light({ p, x0, cell, w, children }: { p: SharedValue<number>; x0: number; cell: number; w: number; children: ReactNode }) {
  const arc = Math.PI * C, step = arc + cell - 2 * C; // the length of half a circle, and of the road from one tab to the next
  // only numbers and shared values inside these: the UI thread cannot call ordinary functions
  const a = useDerivedValue(() => {
    const s = p.value * step, k = Math.floor(s / step), u = s - k * step;
    return x0 + k * cell + (u < arc ? -C * Math.cos(u / C) : C + u - arc) - SW / 2;
  });
  const b = useDerivedValue(() => {
    const s = p.value * step + arc, k = Math.floor(s / step), u = s - k * step;
    return x0 + k * cell + (u < arc ? -C * Math.cos(u / C) : C + u - arc) + SW / 2;
  });
  const right = useAnimatedStyle(() => ({ transform: [{ translateX: b.value - w }] }));
  const left = useAnimatedStyle(() => ({ transform: [{ translateX: a.value - b.value + w }] }));
  const still = useAnimatedStyle(() => ({ transform: [{ translateX: -a.value }] }));
  const box = { position: 'absolute', left: 0, top: 0, width: w, height: NAME, overflow: 'hidden' } as const;
  return (
    <Animated.View pointerEvents="none" style={[box, right]}>
      <Animated.View style={[box, left]}>
        <Animated.View style={[box, still]}>{children}</Animated.View>
      </Animated.View>
    </Animated.View>
  );
}

/** One tab: its name goes from dim to bright when it is picked, and its icon lights up while the light is around it. */
function TabFace({ p, i, focused, icon, label, dim, text }: { p: SharedValue<number>; i: number; focused: boolean; icon: IconName; label: string; dim: string; text: string }) {
  const reduced = useReducedMotion();
  const on = useSharedValue(focused ? 1 : 0);
  useEffect(() => { on.value = reduced ? (focused ? 1 : 0) : withTiming(focused ? 1 : 0, { duration: SWAP, easing: EXPO_OUT }); }, [focused, reduced, on]);
  const lit = useAnimatedStyle(() => ({ opacity: on.value }));
  const off = useAnimatedStyle(() => ({ opacity: 1 - on.value }));
  const iconOn = useAnimatedStyle(() => ({ opacity: Math.min(1, Math.max(0, 1.25 - 1.9 * Math.abs(p.value - i))) }));
  const iconOff = useAnimatedStyle(() => ({ opacity: 1 - Math.min(1, Math.max(0, 1.25 - 1.9 * Math.abs(p.value - i))) }));
  const t = (color: string, bold = false) => <T v="caption" color={color} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85} style={{ letterSpacing: 0, fontWeight: bold ? '600' : '500' }}>{label}</T>;
  return (
    <View style={styles.face}>
      <View style={styles.icon}>
        <Animated.View style={iconOff}><Icon name={icon} size={ICON} color={dim} /></Animated.View>
        <Animated.View style={[StyleSheet.absoluteFill, iconOn]}><Icon name={icon} size={ICON} color={text} /></Animated.View>
      </View>
      <View style={styles.center}>
        <Animated.View style={off}>{t(dim)}</Animated.View>
        <Animated.View style={[StyleSheet.absoluteFill, styles.center, styles.bold, lit]}>{t(text, true)}</Animated.View>
      </View>
    </View>
  );
}

export default function TabsLayout() {
  const { t } = useTranslation();
  const reduced = useReducedMotion();
  return (
    <Tabs tabBar={(p) => <TabBar {...p} />} backBehavior="history" screenOptions={{
      headerShown: false, sceneStyle: { backgroundColor: 'transparent' },
      // with reduced motion it takes no time, but it still runs: on the web it is what hides the tabs you are not on
      animation: 'shift', sceneStyleInterpolator: glide, transitionSpec: reduced ? { animation: 'timing', config: { duration: 0 } } : GLIDE_SPEC,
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
  wrap: { position: 'absolute', height: H },
  art: { position: 'absolute', left: 0, top: 0 },
  row: { position: 'absolute', top: 0, height: H, flexDirection: 'row' },
  tab: { flex: 1, height: H, alignItems: 'center', paddingTop: Y - ICON / 2 },
  face: { alignItems: 'center', gap: NAME - Y - ICON / 2, width: 84 }, // wider than the tab: a long label (Classificació) may spill over its neighbours
  icon: { alignItems: 'center', justifyContent: 'center', width: ICON, height: ICON },
  bold: { left: -8, right: -8 }, // the bold name is a little wider than the plain one that gives the box its size
  center: { alignItems: 'center', justifyContent: 'center' },
});
