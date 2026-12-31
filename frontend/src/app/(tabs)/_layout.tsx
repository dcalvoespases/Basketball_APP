import { Tabs } from 'expo-router';
import type { BottomTabBarProps, BottomTabNavigationOptions } from 'expo-router/tabs';
import { type ReactNode, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Easing as RNEasing, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { Easing, type SharedValue, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';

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

// Geometry of the bar (px). The bar floats above the bottom of the screen, with rounded corners and the page showing around it.
// Inside it a low court sits behind the icons (the names stay below it): free-throw line and circle, three-point arc and centre circle
// on each half, a small rim at each end. The selected tab's place on the court (its lane, its arc area or the centre circle) is painted.
const H = 54, R = 14, SIDE = 12, MAX_W = 440, END = 41; // END: the first and last tab's centre is at least this far in, clear of the corner
const CT = 8, CY = 5, CH = 28, ICON = 18; // the court: inset from the bar's sides, top, height; the icon size
const RING = 20, ED = 0.75, RIM = 7, FT = 9, BULGE = 15; // centre circle radius, painted lane's inset from the court's edge, rim's distance from the end, free-throw circle radius, arc depth
const MOVE = 280, LAG = 18, SWAP = 160; // ms: the paint's front edge, how long its back edge waits (longer and a far jump paints the whole bar), name change
const GLIDE = Easing.bezier(0.33, 1, 0.68, 1); // softer than the app's usual curve: the eye follows the paint across the bar

const BAR = { dark: '#1B1E1C', light: '#FFFFFF' };
const LINE = { dark: '#303532', light: '#D9DEDB' };
const INK = { dark: '#454B48', light: '#BFC5C2' }; // the court at rest: far fainter than the icons
const DIM = { dark: '#9BA19E', light: '#5B615E' };
const SHADOW = { dark: '0 4px 14px rgba(0,0,0,0.6)', light: '0 4px 14px rgba(20,20,20,0.16)' }; // tight: a wide soft shadow over the scrolling page is costly to draw

/** Floating bottom bar. Tabs stay where they are; the selected one's place on the court is painted solid orange. Changing tab, the
 * paint runs along the court: its front edge arrives first and the back edge follows. Each icon has a dark copy inside the paint, so it
 * changes colour exactly where the edge passes. */
function TabBar({ state, descriptors, emitter, navigateToTab }: BottomTabBarProps) {
  const { colors, scheme } = useTheme();
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const { width: screen } = useWindowDimensions();
  const n = state.routes.length;
  const W = Math.min(screen - 2 * SIDE, MAX_W);
  const pad = Math.max(0, (END - W / (2 * n)) / (1 - 1 / n));
  const cell = (W - 2 * pad) / n;
  const lo = useSharedValue(state.index); // the lit stretch of the court, in tabs: from lo to hi
  const hi = useSharedValue(state.index + 1);
  const shown = useRef(state.index);
  useEffect(() => {
    const from = shown.current, to = state.index;
    if (from === to) return;
    shown.current = to;
    if (reduced) { lo.value = to; hi.value = to + 1; return; }
    const move = { duration: MOVE, easing: GLIDE };
    if (to > from) { hi.value = withTiming(to + 1, move); lo.value = withDelay(LAG, withTiming(to, move)); } // the edge that leads is the one on the side it goes to
    else { lo.value = withTiming(to, move); hi.value = withDelay(LAG, withTiming(to + 1, move)); }
  }, [state.index, reduced, lo, hi]);
  const bar = BAR[scheme], line = LINE[scheme], ink = INK[scheme], paint = colors.accentFill;

  // The court, left half (the right half is its mirror). x runs across the court, from its left end; free-throw line at k, start of the arc at e.
  const CW = W - 2 * CT, m = CH / 2, T = ED, B = CH - ED;
  const k = pad + cell / 2 - CT + cell / 2 - RIM, e = pad + cell * 1.5 - CT + cell / 2 - 8 - 14;
  const arc = `Q${e + 14 + BULGE} ${m} ${e} `;
  const ft = `V${m - FT}A${FT} ${FT} 0 0 1 ${k} ${m + FT}`; // the free-throw circle, bulging toward the middle
  const dx = Math.sqrt(RING * RING - (m - T) ** 2); // where the centre circle meets the court's top and bottom
  const half = `M${k} 0${ft}V${CH}M${e} 0${arc}${CH}`;
  const centre = `M${CW / 2 + dx} ${T}A${RING} ${RING} 0 0 1 ${CW / 2 + dx} ${B}M${CW / 2 - dx} ${B}A${RING} ${RING} 0 0 1 ${CW / 2 - dx} ${T}`;
  const lane = `M5 ${T}H${k - 5}A5 5 0 0 1 ${k} ${T + 5}V${B - 5}A5 5 0 0 1 ${k - 5} ${B}H5A5 5 0 0 1 ${ED} ${B - 5}V${T + 5}A5 5 0 0 1 5 ${T}Z`;
  const z = k + FT + 3; // the arc area is painted from just past the free-throw circle, which centres it on its icon
  const zone = `M${z + 5} ${T}H${e}${arc}${B}H${z + 5}A5 5 0 0 1 ${z} ${B - 5}V${T + 5}A5 5 0 0 1 ${z + 5} ${T}Z`;
  const ring = `M${CW / 2 - dx} ${T}H${CW / 2 + dx}A${RING} ${RING} 0 0 1 ${CW / 2 + dx} ${B}H${CW / 2 - dx}A${RING} ${RING} 0 0 1 ${CW / 2 - dx} ${T}Z`;
  const court = { position: 'absolute', left: CT, top: CY, width: CW, height: CH } as const;
  const mirror = `translate(${CW} 0) scale(-1 1)`;
  const places = [
    { x0: 0, x1: k, mir: false, d: lane, rim: true }, { x0: z, x1: e + 15, mir: false, d: zone },
    { x0: e, x1: CW - e, d: ring },
    { x0: CW - e - 15, x1: CW - z, mir: true, d: zone }, { x0: CW - k, x1: CW, mir: true, d: lane, rim: true },
  ];
  return (
    <View pointerEvents="box-none" style={[styles.wrap, { width: W, left: (screen - W) / 2, bottom: Math.max(insets.bottom, 10) + 4 }]} accessibilityRole="tablist">
      <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, borderRadius: R, backgroundColor: bar, borderWidth: StyleSheet.hairlineWidth, borderColor: line, boxShadow: SHADOW[scheme] }} />
      <View pointerEvents="none" style={court}>
        <Svg width={CW} height={CH}>
          <Path d={half} stroke={ink} strokeWidth={1} fill="none" />
          <Path d={half} stroke={ink} strokeWidth={1} fill="none" transform={mirror} />
          <Path d={centre} stroke={ink} strokeWidth={1} fill="none" />
          <Circle cx={RIM} cy={m} r={2.2} stroke={ink} strokeWidth={1} fill="none" />
          <Circle cx={CW - RIM} cy={m} r={2.2} stroke={ink} strokeWidth={1} fill="none" />
        </Svg>
      </View>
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
              <TabFace focused={focused} icon={ICONS[route.name] ?? 'ball'} label={label} dim={DIM[scheme]} text={colors.text} />
            </PressableScale>
          );
        })}
      </View>
      <View pointerEvents="none" style={court}>
        {places.map((pl, i) => (
          <Lit key={i} lo={lo} hi={hi} i={i} x0={pl.x0} x1={pl.x1} w={CW} h={CH}>
            <Svg width={CW} height={CH}>
              <Path d={pl.d} fill={paint} transform={pl.mir ? mirror : undefined} />
              {pl.rim && <Circle cx={pl.mir ? CW - RIM : RIM} cy={m} r={2.2} stroke={colors.onAccent} strokeWidth={1.5} fill="none" />}
            </Svg>
            <View style={{ position: 'absolute', left: pad + cell * (i + 0.5) - CT - ICON / 2, top: m - ICON / 2 }}>
              <Icon name={ICONS[state.routes[i]?.name] ?? 'ball'} size={ICON} color={colors.onAccent} />
            </View>
          </Lit>
        ))}
      </View>
    </View>
  );
}

/** One lit place of the court, shown only between the light's two edges. Two nested views with hidden overflow cut away what is
 * left of the back edge and right of the front edge; the drawing inside is moved back so it never shifts. */
function Lit({ lo, hi, i, x0, x1, w, h, children }: { lo: SharedValue<number>; hi: SharedValue<number>; i: number; x0: number; x1: number; w: number; h: number; children: ReactNode }) {
  // only numbers and shared values inside these: the UI thread cannot call ordinary functions
  const right = useAnimatedStyle(() => ({ transform: [{ translateX: x0 + (x1 - x0) * Math.min(1, Math.max(0, hi.value - i)) - w }] }));
  const left = useAnimatedStyle(() => ({ transform: [{ translateX: x0 + (x1 - x0) * Math.min(1, Math.max(0, lo.value - i)) - (x0 + (x1 - x0) * Math.min(1, Math.max(0, hi.value - i))) + w }] }));
  const still = useAnimatedStyle(() => ({ transform: [{ translateX: -(x0 + (x1 - x0) * Math.min(1, Math.max(0, lo.value - i))) }] }));
  const box = { position: 'absolute', left: 0, top: 0, width: w, height: h, overflow: 'hidden' } as const;
  return (
    <Animated.View style={[box, right]}>
      <Animated.View style={[box, left]}>
        <Animated.View style={[box, still]}>{children}</Animated.View>
      </Animated.View>
    </Animated.View>
  );
}

/** One tab: its name goes from dim to bright when it is picked (the paint, drawn over the icon, changes the icon). */
function TabFace({ focused, icon, label, dim, text }: { focused: boolean; icon: IconName; label: string; dim: string; text: string }) {
  const reduced = useReducedMotion();
  const on = useSharedValue(focused ? 1 : 0);
  useEffect(() => { on.value = reduced ? (focused ? 1 : 0) : withTiming(focused ? 1 : 0, { duration: SWAP, easing: EXPO_OUT }); }, [focused, reduced, on]);
  const lit = useAnimatedStyle(() => ({ opacity: on.value }));
  const off = useAnimatedStyle(() => ({ opacity: 1 - on.value }));
  const t = (color: string) => <T v="caption" color={color} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85} style={{ letterSpacing: 0 }}>{label}</T>;
  return (
    <View style={styles.face}>
      <View style={styles.icon}>
        <Icon name={icon} size={ICON} color={dim} />
      </View>
      <View style={styles.center}>
        <Animated.View style={off}>{t(dim)}</Animated.View>
        <Animated.View style={[StyleSheet.absoluteFill, styles.center, lit]}>{t(text)}</Animated.View>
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
  row: { position: 'absolute', top: 0, height: H, flexDirection: 'row' },
  tab: { flex: 1, height: H, alignItems: 'center', paddingTop: CY + CH / 2 - ICON / 2 },
  face: { alignItems: 'center', gap: 9, width: 84 }, // wider than the tab: a long label (Classificació) may spill over its neighbours
  icon: { alignItems: 'center', justifyContent: 'center', width: ICON, height: ICON },
  center: { alignItems: 'center', justifyContent: 'center' },
});
