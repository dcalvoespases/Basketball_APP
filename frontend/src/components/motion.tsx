import type { ReactNode } from 'react';
import { Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { Easing, FadeInDown, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/** House motion (jsolee-kit): ease-out exponential, things settle like a real object, nothing bounces. */
export const EXPO_OUT = Easing.bezier(0.22, 1, 0.36, 1);
export const SMOOTH_OUT = Easing.bezier(0.25, 0.4, 0.25, 1);
export const DUR = { press: 120, fast: 200, base: 320, slow: 480 } as const;

/** Staggered entrance for the first rows of a list (a short rise and fade); later rows appear instantly so
 * scrolling stays calm. */
export const enter = (index = 0) => (index > 7 ? undefined
  : FadeInDown.delay(index * 40).duration(DUR.slow).easing(EXPO_OUT).withInitialValues({ opacity: 0, transform: [{ translateY: 14 }] }));

/** Content that changes with a tab or a filter: the new content fades in and rises a few pixels. */
export function Swap({ k, children, style }: { k: string; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <Animated.View key={k} style={style}
      entering={FadeInDown.duration(DUR.base).easing(EXPO_OUT).withInitialValues({ opacity: 0, transform: [{ translateY: 8 }] })}>
      {children}
    </Animated.View>
  );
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
