import { useEffect, type ReactNode } from 'react';
import { Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { Easing, FadeIn, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/** House motion (jsolee-kit): ease-out exponential, things settle like a real object, nothing bounces. */
export const EXPO_OUT = Easing.bezier(0.22, 1, 0.36, 1);
export const DUR = { press: 120, fast: 200, base: 320, slow: 480 } as const;

type Props = Omit<PressableProps, 'style'> & { style?: StyleProp<ViewStyle>; scaleTo?: number };

/** Pressable with a small scale + fade on press (skipped when the system asks for reduced motion). */
export function PressableScale({ style, scaleTo = 0.97, onPressIn, onPressOut, ...rest }: Props) {
  const reduced = useReducedMotion();
  const pressed = useSharedValue(0);
  const anim = useAnimatedStyle(() => ({
    transform: [{ scale: reduced ? 1 : 1 - pressed.value * (1 - scaleTo) }],
    opacity: 1 - pressed.value * 0.12,
  }));
  return (
    <AnimatedPressable
      {...rest}
      onPressIn={(e) => { pressed.value = withTiming(1, { duration: DUR.press, easing: EXPO_OUT }); onPressIn?.(e); }}
      onPressOut={(e) => { pressed.value = withTiming(0, { duration: DUR.base, easing: EXPO_OUT }); onPressOut?.(e); }}
      style={[style, anim]}
    />
  );
}

/** The content of a page that had to wait for its data: it fades in where the placeholder was. `on` is false when the data was already
 * there, because then the page's own entrance is enough. */
export function Arrive({ on, children }: { on: boolean; children: ReactNode }) {
  return <Animated.View entering={on ? FadeIn.duration(DUR.base).easing(EXPO_OUT) : undefined}>{children}</Animated.View>;
}

/** A thing rising into place: opacity and a short rise, `i` rows later each 22 ms apart. It plays when it is first drawn, and again when `id`
 * changes (the number of a row after a new word is chosen), never when its data is refreshed. */
export function Rise({ id = 0, i = 0, y = 10, ms = 360, at = 60, step = 22, children, style }: {
  id?: string | number; i?: number; y?: number; ms?: number; at?: number; step?: number; children: ReactNode; style?: StyleProp<ViewStyle>;
}) {
  const reduced = useReducedMotion();
  const p = useSharedValue(reduced ? 1 : 0);
  useEffect(() => {
    if (reduced) { p.value = 1; return; }
    p.value = 0;
    p.value = withDelay(at + i * step, withTiming(1, { duration: ms, easing: EXPO_OUT }));
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps -- only a new id plays it again
  const a = useAnimatedStyle(() => ({ opacity: p.value, transform: [{ translateY: (1 - p.value) * y }] }));
  return <Animated.View style={[style, a]}>{children}</Animated.View>;
}
