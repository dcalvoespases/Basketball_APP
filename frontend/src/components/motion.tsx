import { Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { FadeInDown, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/** Staggered entrance for the first rows of a list; later rows appear instantly so scrolling stays calm. */
export const enter = (index = 0) => (index > 7 ? undefined : FadeInDown.delay(index * 45).duration(320));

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
      onPressIn={(e) => { pressed.value = withTiming(1, { duration: 90 }); onPressIn?.(e); }}
      onPressOut={(e) => { pressed.value = withTiming(0, { duration: 160 }); onPressOut?.(e); }}
      style={[style, anim]}
    />
  );
}
