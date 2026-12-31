import { useEffect, useState, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { FadeIn, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';

import { useTheme } from '@/theme';
import { ROW, SIDE } from '@/theme/tokens';

import { Icon } from './Icon';
import { DUR, EXPO_OUT } from './motion';
import { T } from './ui';

/** A rare fact that opens under its own line (`plain`: the content brings its own side margins): a title, its short answer while closed, and an arrow. The content is only drawn once it
 * is open and appears with a fade; the height never animates, so nothing below it slides. */
export function Fold({ title, short, children, open: shown, onToggle, plain }: {
  title: string; short?: ReactNode; children: ReactNode; open?: boolean; onToggle?: () => void; plain?: boolean;
}) {
  const { colors } = useTheme();
  const reduced = useReducedMotion();
  const [own, setOwn] = useState(false);
  const open = shown ?? own;
  const turn = useSharedValue(open ? 1 : 0);
  useEffect(() => { turn.value = reduced ? (open ? 1 : 0) : withTiming(open ? 1 : 0, { duration: DUR.fast + 60, easing: EXPO_OUT }); }, [open, reduced, turn]);
  const arrow = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.value * 180}deg` }] }));
  return (
    <View>
      <Pressable accessibilityRole="button" aria-expanded={open} accessibilityLabel={typeof short === 'string' && !open ? `${title}, ${short}` : title}
        onPress={() => (onToggle ? onToggle() : setOwn((v) => !v))}
        style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: ROW, paddingHorizontal: SIDE, opacity: pressed ? 0.55 : 1 })}>
        <T v={open ? 'label' : 'body'} style={{ flexShrink: 1 }}>{title}</T>
        <View style={{ flex: 1, flexShrink: 0, alignItems: 'flex-end' }}>{open ? null : typeof short === 'string' || typeof short === 'number' ? <T muted numberOfLines={2} style={{ textAlign: 'right' }}>{short}</T> : short}</View>
        <Animated.View style={arrow}><Icon name="chevronDown" size={18} color={colors.textMuted} /></Animated.View>
      </Pressable>
      {open ? <Animated.View entering={FadeIn.duration(DUR.fast + 60)} style={{ paddingBottom: 14, paddingHorizontal: plain ? 0 : SIDE }}>{children}</Animated.View> : null}
    </View>
  );
}
