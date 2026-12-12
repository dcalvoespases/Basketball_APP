import { useLayoutEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';

import { useTheme } from '@/theme';

import { EXPO_OUT } from './motion';

/** When the theme or the language changes, everything would swap in one frame. This lays the old background over
 * the app for a moment and fades it away, so the change dissolves in instead. */
export function ChangeVeil() {
  const { colors, scheme } = useTheme();
  const { i18n } = useTranslation();
  const lang = i18n.language;
  const reduced = useReducedMotion();
  const veil = useSharedValue(0);
  const [seen, setSeen] = useState({ scheme, lang, bg: colors.bg });
  const [change, setChange] = useState({ n: 0, tone: colors.bg });
  if (seen.scheme !== scheme || seen.lang !== lang) { // React's "previous value" pattern: re-renders before painting
    setChange((c) => ({ n: c.n + 1, tone: seen.bg }));
    setSeen({ scheme, lang, bg: colors.bg });
  }

  useLayoutEffect(() => { // before paint, so the new look never flashes before the veil is up
    if (!change.n || reduced) return;
    veil.value = 1;
    veil.value = withTiming(0, { duration: 520, easing: EXPO_OUT });
  }, [change.n, reduced, veil]);

  const style = useAnimatedStyle(() => ({ opacity: veil.value }));
  return <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: change.tone }, style]} aria-hidden />;
}
