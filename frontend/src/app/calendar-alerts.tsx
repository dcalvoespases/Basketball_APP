import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, TextInput, View } from 'react-native';

import { Fold } from '@/components/Fold';
import { Icon } from '@/components/Icon';
import { Choice } from '@/components/Row';
import { Frame, Page, TopBar } from '@/components/Screen';
import { T } from '@/components/ui';
import { loadEventOptions, saveEventOptions } from '@/lib/gcal';
import { DEFAULT_OPTIONS, EVENT_COLORS, eventBody, REMINDER_CHOICES, type EventOptions } from '@/lib/gcalCore';
import { teamCircles } from '@/lib/teamEmoji';
import { useTheme } from '@/theme';
import { radius, SIDE, space, touch } from '@/theme/tokens';

const DARK_TEXT_ON = new Set(['11', '9']); // on these two colours Google shows white text

/** Screen to customize the events the app puts in Google Calendar: a live preview, and folds for the colour, the reminder, the team colours
 * in the title and an extra note. */
export default function CalendarAlertsScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const [o, setO] = useState<EventOptions>(DEFAULT_OPTIONS);
  useEffect(() => { void loadEventOptions().then(setO); }, []);
  const change = (patch: Partial<EventOptions>) => setO((cur) => { const next = { ...cur, ...patch }; void saveEventOptions(next); return next; });

  const sample = eventBody('Barça', 'Real Madrid', '2026-12-13T19:30:00Z', 'x', o, teamCircles({ name: 'Barça' }), teamCircles({ name: 'Real Madrid' })).summary;
  const hex = EVENT_COLORS.find((c) => c.id === o.colorId)?.hex ?? EVENT_COLORS[0].hex;
  const onColor = DARK_TEXT_ON.has(o.colorId) ? '#fff' : '#1d1d1d';
  const reminderLabel = (m: number | null) => m === null ? t('gcal.reminderNone') : m === 0 ? t('gcal.reminderStart')
    : m < 60 ? t('gcal.reminderMin', { n: m }) : m < 1440 ? t('gcal.reminderHour', { n: m / 60 }) : t('gcal.reminderDay');

  return (
    <Frame>
      <TopBar title={t('gcal.customize')} tone="bg" />
      <Page flush bar={false}>
        <View style={{ paddingHorizontal: SIDE, gap: space.sm }}>
          <T v="title" accessibilityRole="header">{t('gcal.preview')}</T>
          <View style={{ backgroundColor: hex, borderRadius: radius.md, padding: space.md, gap: 2 }}>
            <T v="label" color={onColor}>{sample}</T>
            <T v="caption" color={onColor}>20:30 - 23:00</T>
            {o.note.trim() ? <T v="caption" color={onColor} style={{ marginTop: space.xs }}>{o.note.trim()}</T> : null}
          </View>
          <T v="caption" muted>{o.reminder === null ? t('gcal.reminderNone') : t('gcal.reminderLine', { when: reminderLabel(o.reminder) })}</T>
        </View>

        <View style={{ marginTop: space.lg }}>
          <Fold title={t('gcal.color')}>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.md }}>
              {EVENT_COLORS.map((c) => (
                <Pressable key={c.id} accessibilityRole="button" accessibilityState={{ selected: c.id === o.colorId }} accessibilityLabel={`${t('gcal.color')} ${c.id}`}
                  onPress={() => change({ colorId: c.id })} hitSlop={2}
                  style={({ pressed }) => ({ width: touch, height: touch, borderRadius: touch / 2, backgroundColor: c.hex, alignItems: 'center', justifyContent: 'center', borderWidth: c.id === o.colorId ? 3 : 0, borderColor: colors.text, opacity: pressed ? 0.55 : 1 })}>
                  {c.id === o.colorId ? <Icon name="check" size={18} color={DARK_TEXT_ON.has(c.id) ? '#fff' : '#1d1d1d'} /> : null}
                </Pressable>
              ))}
            </View>
            <T v="caption" muted style={{ marginTop: space.sm }}>{t('gcal.colorHint')}</T>
          </Fold>
          <Fold title={t('gcal.reminder')} short={reminderLabel(o.reminder)}>
            {REMINDER_CHOICES.map((m) => <Choice key={String(m)} label={reminderLabel(m)} selected={o.reminder === m} onPress={() => change({ reminder: m })} />)}
          </Fold>
          <Fold title={t('gcal.circles')} short={t(o.circles ? 'gcal.circlesOn' : 'gcal.circlesOff')}>
            <Choice label={t('gcal.circlesOn')} selected={o.circles} onPress={() => change({ circles: true })} />
            <Choice label={t('gcal.circlesOff')} selected={!o.circles} onPress={() => change({ circles: false })} />
            <T v="caption" muted>{t('gcal.circlesHint')}</T>
          </Fold>
          <Fold title={t('gcal.note')} short={o.note.trim() ? o.note.trim().slice(0, 24) : undefined}>
            <TextInput value={o.note} onChangeText={(v) => change({ note: v.slice(0, 500) })} multiline accessibilityLabel={t('gcal.note')}
              placeholder={t('gcal.notePlaceholder')} placeholderTextColor={colors.textMuted}
              style={{ minHeight: 88, textAlignVertical: 'top', borderRadius: radius.md, backgroundColor: colors.soft, color: colors.text, padding: space.md, fontSize: 15 }} />
          </Fold>
        </View>

        <T v="caption" muted style={{ paddingHorizontal: SIDE, marginTop: space.lg }}>{t('gcal.applyNote')}</T>
        <Pressable accessibilityRole="button" onPress={() => change(DEFAULT_OPTIONS)} style={({ pressed }) => ({ minHeight: touch, justifyContent: 'center', paddingHorizontal: SIDE, opacity: pressed ? 0.55 : 1 })}>
          <T v="label" style={{ textDecorationLine: 'underline' }}>{t('gcal.reset')}</T>
        </Pressable>
      </Page>
    </Frame>
  );
}
