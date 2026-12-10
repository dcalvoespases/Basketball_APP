import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { useTheme } from '@/theme';
import { touch } from '@/theme/tokens';

import { Icon } from './Icon';
import { PressableScale } from './motion';

/** Gear shown in the top bar of every screen; opens Settings as a modal. */
export function SettingsButton() {
  const router = useRouter();
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <PressableScale accessibilityRole="button" accessibilityLabel={t('settings.title')} onPress={() => router.push('/settings')}
      hitSlop={8} style={{ minWidth: touch, minHeight: touch, alignItems: 'center', justifyContent: 'center' }}>
      <Icon name="gear" size={24} color={colors.text} />
    </PressableScale>
  );
}
