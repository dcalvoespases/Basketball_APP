import { useTranslation } from 'react-i18next';
import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { type CalendarGame, useGoogleCalendar } from '@/lib/gcal';
import { useTheme } from '@/theme';
import { radius, space } from '@/theme/tokens';

import { ActionDialog } from './Dialog';
import { Icon } from './Icon';
import { PressableScale } from './motion';
import { T } from './ui';

/** "Add to Google Calendar" for a game with a confirmed start time: an icon on cards, a wide button with
 * `wide`. A check once it is in the calendar; tapping again updates the event (new time, for example).
 * Shown once a Google account is connected in Settings. */
export function CalendarButton({ m, wide }: { m: CalendarGame; wide?: boolean }) {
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
  const icon = busy ? <ActivityIndicator size="small" color={colors.accent} />
    : <Icon name={added ? 'check' : 'calendar'} size={18} color={added ? colors.accent : wide ? colors.onAccent : colors.textMuted} />;
  if (wide) {
    return (
      <>
      {dialog}
      <PressableScale accessibilityRole="button" accessibilityLabel={label} disabled={busy} onPress={press}
        style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.sm, minHeight: 48, borderRadius: radius.pill,
          backgroundColor: added ? colors.accentSoft : colors.accentFill, paddingHorizontal: space.lg }}>
        {icon}
        <View style={{ alignItems: 'center' }}>
          <T v="label" color={added ? colors.accent : colors.onAccent}>{label}</T>
          {added ? <T v="tiny" muted>{t('gcal.update')}</T> : null}
        </View>
      </PressableScale>
      </>
    );
  }
  return (
    <>
    {dialog}
    <PressableScale accessibilityRole="button" accessibilityLabel={label} disabled={busy} onPress={press}
      hitSlop={6} style={{ width: 36, height: 36, marginRight: space.md, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center',
        backgroundColor: added ? colors.accentSoft : colors.surfaceAlt }}>
      {icon}
    </PressableScale>
    </>
  );
}
