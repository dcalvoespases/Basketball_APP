import { useTranslation } from 'react-i18next';
import { ActivityIndicator, View } from 'react-native';

import type { Match } from '@/api/types';
import { useGoogleCalendar } from '@/lib/gcal';
import { useTheme } from '@/theme';
import { radius, space } from '@/theme/tokens';

import { Icon } from './Icon';
import { PressableScale } from './motion';
import { T } from './ui';

/** "Add to Google Calendar" for a game with a confirmed start time: an icon on cards, a wide button with
 * `wide`. A check once it is in the calendar; tapping again updates the event (new time, for example).
 * Hidden when the server has no Google Calendar set up. */
export function CalendarButton({ m, wide }: { m: Match; wide?: boolean }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const g = useGoogleCalendar();
  if (!g.available || m.state !== 'scheduled' || !m.start_utc || !m.time) return null;
  const added = g.added(m.id);
  const busy = g.busy === m.id || g.busy === 'connect';
  const label = t(added ? 'gcal.added' : 'gcal.add');
  const icon = busy ? <ActivityIndicator size="small" color={colors.accent} />
    : <Icon name={added ? 'check' : 'calendar'} size={18} color={added ? colors.accent : wide ? colors.onAccent : colors.textMuted} />;
  if (wide) {
    return (
      <PressableScale accessibilityRole="button" accessibilityLabel={label} disabled={busy} onPress={() => g.add(m.id)}
        style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.sm, minHeight: 48, borderRadius: radius.pill,
          backgroundColor: added ? colors.accentSoft : colors.accentFill, paddingHorizontal: space.lg }}>
        {icon}
        <View style={{ alignItems: 'center' }}>
          <T v="label" color={added ? colors.accent : colors.onAccent}>{label}</T>
          {added ? <T v="tiny" muted>{t('gcal.update')}</T> : null}
        </View>
      </PressableScale>
    );
  }
  return (
    <PressableScale accessibilityRole="button" accessibilityLabel={label} disabled={busy} onPress={() => g.add(m.id)}
      hitSlop={6} style={{ width: 36, height: 36, marginRight: space.md, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center',
        backgroundColor: added ? colors.accentSoft : colors.surfaceAlt }}>
      {icon}
    </PressableScale>
  );
}
