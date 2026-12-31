import { useTranslation } from 'react-i18next';
import { Pressable } from 'react-native';

import { tick } from '@/lib/haptics';
import { usePrefs } from '@/state/prefs';
import { useTheme } from '@/theme';
import { radius, touch } from '@/theme/tokens';

import { Ball } from './Row';
import { T } from './ui';

/** "I am going to this game": a soft button. Once on, it carries the ball, and the game says Going in every list. */
export function AttendButton({ id }: { id: number }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { prefs, update } = usePrefs();
  const on = prefs.attending.includes(id);
  return (
    <Pressable accessibilityRole="switch" accessibilityState={{ checked: on }} accessibilityLabel={t('attend.on')} hitSlop={4}
      onPress={() => { tick(); update({ attending: on ? prefs.attending.filter((x) => x !== id) : [...prefs.attending, id] }); }}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: touch, paddingHorizontal: 16, borderRadius: radius.md,
        backgroundColor: pressed ? colors.line : colors.soft })}>
      {on ? <Ball /> : null}
      <T v="label">{t(on ? 'attend.on' : 'attend.off')}</T>
    </Pressable>
  );
}
