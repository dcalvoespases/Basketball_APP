import { useEffect, type ReactNode } from 'react';
import { Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { Easing, FadeIn, FadeInDown, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/** House motion (jsolee-kit): ease-out exponential, things settle like a real object, nothing bounces. */
export const EXPO_OUT = Easing.bezier(0.22, 1, 0.36, 1);
export const SMOOTH_OUT = Easing.bezier(0.25, 0.4, 0.25, 1);
export const DUR = { press: 120, fast: 200, base: 320, slow: 480 } as const;

/** Staggered entrance for the first rows of a list (a short rise and fade); later rows appear instantly so
 * scrolling stays calm. */
// No .withInitialValues(): on web Reanimated then leaves the finished element absolutely positioned (rows pile up).
export const enter = (index = 0) => (index > 7 ? undefined : FadeInDown.delay(index * 40).duration(DUR.slow).easing(EXPO_OUT));

/** Content that changes with a tab or a filter: the new content fades in. */
export function Swap({ k, children, style }: { k: string; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <Animated.View key={k} style={style}
      entering={FadeIn.duration(DUR.base).easing(EXPO_OUT)}>
      {children}
    </Animated.View>
  );
}

/** A part of a screen that stays built while hidden, so showing it again is only a fade (no rebuild). `built` false = not built
 *  yet: nothing is drawn until it is shown or built in the background. */
export function Pane({ show, built = true, children }: { show: boolean; built?: boolean; children: ReactNode }) {
  const reduced = useReducedMotion();
  const o = useSharedValue(show ? 1 : 0);
  useEffect(() => {
    o.value = show && !reduced ? withTiming(1, { duration: DUR.base, easing: EXPO_OUT }) : show ? 1 : 0; // hidden: back to 0, so the next show fades in
  }, [show, reduced, o]);
  const fade = useAnimatedStyle(() => ({ opacity: o.value }));
  if (!built && !show) return null;
  return <Animated.View style={[{ display: show ? 'flex' : 'none' }, fade]}>{children}</Animated.View>;
}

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
