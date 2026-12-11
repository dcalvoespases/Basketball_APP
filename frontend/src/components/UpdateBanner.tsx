import * as Updates from 'expo-updates';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { AppState, Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '@/theme';
import { radius, space } from '@/theme/tokens';

import { Icon } from './Icon';
import { PressableScale } from './motion';
import { T } from './ui';

/** Checks for an EAS update when the app opens or comes back to the front, downloads it, then shows
 * "Tap this to update"; the tap restarts the app on the new version. Nothing on web or in development. */
export function UpdateBanner() {
  return Platform.OS === 'web' || __DEV__ || !Updates.isEnabled ? null : <Banner />;
}

function Banner() {
  const { isUpdatePending } = Updates.useUpdates();
  const { t } = useTranslation();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  useEffect(() => {
    const check = () => Updates.checkForUpdateAsync()
      .then((r) => (r.isAvailable ? Updates.fetchUpdateAsync() : undefined))
      .catch(() => undefined); // offline or no update server: try again next time
    check();
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') check(); });
    return () => sub.remove();
  }, []);
  if (!isUpdatePending) return null;
  return (
    <PressableScale accessibilityRole="button" accessibilityLabel={t('update.tap')} onPress={() => Updates.reloadAsync()}
      style={{ position: 'absolute', top: insets.top + space.sm, left: space.lg, right: space.lg, zIndex: 50, flexDirection: 'row', alignItems: 'center', gap: space.sm,
        paddingVertical: space.md, paddingHorizontal: space.lg, borderRadius: radius.pill, backgroundColor: colors.accentFill }}>
      <Icon name="refresh" size={18} color={colors.onAccent} />
      <T v="label" color={colors.onAccent} style={{ flex: 1 }}>{t('update.tap')}</T>
    </PressableScale>
  );
}
