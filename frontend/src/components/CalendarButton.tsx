import { useTranslation } from 'react-i18next';
import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable } from 'react-native';

import { type CalendarGame, useGoogleCalendar } from '@/lib/gcal';
import { useTheme } from '@/theme';
import { radius, touch } from '@/theme/tokens';

import { ActionDialog } from './Dialog';
import { Icon } from './Icon';
import { T } from './ui';

/** "Add to Google Calendar" for a game with a confirmed start time, a soft button next to Going on the game's own page. A check once it is
 * in the calendar; tapping again offers to update it. Shown once a Google account is connected in Settings. */
export function CalendarButton({ m }: { m: CalendarGame }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const g = useGoogleCalendar();
  const [ask, setAsk] = useState(false);
  if (!g.available || !g.connected || m.state !== 'scheduled' || !m.start_utc || !m.time) return null;
  const game = `${m.home ?? ''} - ${m.away ?? ''}`;
  const added = g.added(m.id);
  const busy = g.isBusy(m.id);
  const label = t(added ? 'gcal.added' : 'gcal.add');
  // not in the calendar yet: add it. Already in: ask whether to refresh it or take it out again (a tap by mistake).
  const press = () => (added ? setAsk(true) : g.add(m));
  const dialog = (
    <ActionDialog visible={ask} title={game} message={t('gcal.added')} onClose={() => setAsk(false)} actions={[
      { label: t('gcal.updateEvent'), tone: 'accent', onPress: () => g.add(m) },
      { label: t('gcal.customize'), onPress: () => router.push('/calendar-alerts') },
      { label: t('gcal.remove'), tone: 'danger', onPress: () => g.remove(m.id) },
      { label: t('common.cancel'), onPress: () => undefined },
    ]} />
  );
  const icon = busy ? <ActivityIndicator size="small" color={colors.text} /> : <Icon name={added ? 'check' : 'calendar'} size={18} color={colors.text} />;
  return (
    <>
    {dialog}
    <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={busy} onPress={press} hitSlop={4}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: touch, paddingHorizontal: 16, borderRadius: radius.md, backgroundColor: pressed ? colors.line : colors.soft })}>
      {icon}
      <T v="label">{label}</T>
    </Pressable>
    </>
  );
}
