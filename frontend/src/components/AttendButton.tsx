import { useTranslation } from 'react-i18next';

import { tick } from '@/lib/haptics';
import { usePrefs } from '@/state/prefs';
import { useTheme } from '@/theme';
import { touch } from '@/theme/tokens';

import { Icon } from './Icon';
import { PressableScale } from './motion';
import { T } from './ui';

/** "I am going to this game": deliberately quiet, a small line of text. A game marked here is tinted orange in every list. */
export function AttendButton({ id }: { id: number }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { prefs, update } = usePrefs();
  const on = prefs.attending.includes(id);
  const color = on ? colors.accent : colors.textMuted;
  return (
    <PressableScale accessibilityRole="switch" accessibilityState={{ checked: on }} accessibilityLabel={t('attend.on')} hitSlop={6}
      onPress={() => { tick(); update({ attending: on ? prefs.attending.filter((x) => x !== id) : [...prefs.attending, id] }); }}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: touch }}>
      <Icon name="ticket" size={15} color={color} />
      <T v="caption" color={color}>{t(on ? 'attend.on' : 'attend.off')}</T>
    </PressableScale>
  );
}
