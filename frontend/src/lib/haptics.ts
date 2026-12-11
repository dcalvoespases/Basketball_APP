import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

/** Light tick for selection changes; no-op on web. */
export function tick() {
  if (Platform.OS !== 'web') Haptics.selectionAsync().catch(() => undefined);
}

/** Firmer tap confirming that a refresh started; no-op on web. */
export function bump() {
  if (Platform.OS !== 'web') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
}
