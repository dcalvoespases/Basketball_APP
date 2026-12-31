import { useEffect, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '@/theme';
import { SIDE, touch } from '@/theme/tokens';

import { EXPO_OUT, PressableScale } from './motion';
import { T } from './ui';

/** The top half of a page: a flat panel as high as its content, with the page's own row on top (`head`, 44 px). A tab's panel
 * also covers the status bar (`top`); an inner page has a fixed row of its own above the scroll. */
export function Half({ head, top, children }: { head?: ReactNode; top?: boolean; children?: ReactNode }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View style={{ backgroundColor: colors.up, paddingTop: top ? insets.top : 0 }}>
      {head ? <View style={{ minHeight: touch, flexDirection: 'row', alignItems: 'center', paddingLeft: SIDE, paddingRight: 12 }}>{head}</View> : null}
      {children}
    </View>
  );
}

/** The one big thing of a page, centred: a position, a score, a name. A tap on it opens what it is about. */
export function Hero({ value, name, label, onPress, hint }: { value?: string; name?: string; label?: ReactNode; onPress?: () => void; hint?: string }) {
  const inner = (
    <View style={{ alignItems: 'center', gap: 6, paddingTop: 10, paddingBottom: 48, paddingHorizontal: SIDE }}>
      {value ? <T v="display" num numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} style={{ textAlign: 'center' }}>{value}</T> : null}
      {name ? <T v="hero" numberOfLines={3} style={{ textAlign: 'center' }}>{name}</T> : null}
      {typeof label === 'string' ? <T style={{ textAlign: 'center' }}>{label}</T> : label}
    </View>
  );
  return onPress ? <Pressable accessibilityRole="button" accessibilityLabel={hint} onPress={onPress} style={({ pressed }) => ({ opacity: pressed ? 0.55 : 1 })}>{inner}</Pressable> : inner;
}

/** The halfway line, drawn from the centre outwards when the page opens (never again on a refresh). */
export function LineBar() {
  const { colors } = useTheme();
  const reduced = useReducedMotion();
  const p = useSharedValue(reduced ? 1 : 0);
  useEffect(() => { if (!reduced) p.value = withTiming(1, { duration: 480, easing: EXPO_OUT }); }, [reduced, p]);
  const a = useAnimatedStyle(() => ({ transform: [{ scaleX: p.value }] }));
  return <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: 0, right: 0, top: -1, height: 2, backgroundColor: colors.line }, a]} />;
}

/** The line under the panel, with the centre circle on it: the badge, the shirt number or the clock. The circle opens 60 ms after the line.
 * With `onPress` a tap on it opens what it shows; screen readers already have the same button in the Hero above. */
export function Line({ circle, onPress }: { circle?: ReactNode; onPress?: () => void }) {
  const { colors } = useTheme();
  const reduced = useReducedMotion();
  const p = useSharedValue(reduced ? 1 : 0);
  useEffect(() => { if (!reduced) p.value = withDelay(60, withTiming(1, { duration: 360, easing: EXPO_OUT })); }, [reduced, p]);
  const a = useAnimatedStyle(() => ({ opacity: p.value, transform: [{ scale: 0.7 + 0.3 * p.value }] }));
  return (
    <View style={{ height: 32 }}>
      <LineBar />
      {circle ? (
        <Animated.View style={[{ position: 'absolute', left: '50%', top: -30, width: 60, height: 60, marginLeft: -30, borderRadius: 30, borderWidth: 2, borderColor: colors.line, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' }, a]}>
          {onPress ? <PressableScale accessible={false} focusable={false} aria-hidden onPress={onPress} hitSlop={8} scaleTo={0.92} style={{ width: 56, height: 56, alignItems: 'center', justifyContent: 'center' }}>{circle}</PressableScale> : circle}
        </Animated.View>
      ) : null}
    </View>
  );
}
