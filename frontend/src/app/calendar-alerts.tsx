import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { TextInput, View } from 'react-native';

import { Frame, Page } from '@/components/Screen';
import { Icon } from '@/components/Icon';
import { PressableScale } from '@/components/motion';
import { Card, Chip, Section, T } from '@/components/ui';
import { loadEventOptions, saveEventOptions } from '@/lib/gcal';
import { DEFAULT_OPTIONS, EVENT_COLORS, eventBody, REMINDER_CHOICES, type EventOptions } from '@/lib/gcalCore';
import { teamCircles } from '@/lib/teamEmoji';
import { useTheme } from '@/theme';
import { radius, space } from '@/theme/tokens';

const DARK_TEXT_ON = new Set(['11', '9']); // on these two colours Google shows white text

/** Screen to customize the events the app puts in Google Calendar: a live preview, extra information, the colour and the reminder. */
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
      <Page>
        <Section title={t('gcal.preview')} first>
          <Card style={{ gap: space.md }}>
            <View style={{ backgroundColor: hex, borderRadius: radius.md, padding: space.md, gap: 2 }}>
              <T v="label" color={onColor}>{sample}</T>
              <T v="caption" color={onColor}>20:30 - 23:00</T>
              {o.note.trim() ? <T v="caption" color={onColor} style={{ marginTop: space.xs }}>{o.note.trim()}</T> : null}
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
              <Icon name="clock" size={16} color={colors.textMuted} />
              <T v="caption" muted>{o.reminder === null ? t('gcal.reminderNone') : t('gcal.reminderLine', { when: reminderLabel(o.reminder) })}</T>
            </View>
          </Card>
        </Section>

        <Section title={t('gcal.circles')}>
          <View style={{ flexDirection: 'row', gap: space.sm }}>
            <Chip label={t('gcal.circlesOn')} active={o.circles} onPress={() => change({ circles: true })} />
            <Chip label={t('gcal.circlesOff')} active={!o.circles} onPress={() => change({ circles: false })} />
          </View>
          <T v="caption" muted style={{ marginTop: space.sm }}>{t('gcal.circlesHint')}</T>
        </Section>

        <Section title={t('gcal.note')}>
          <TextInput value={o.note} onChangeText={(v) => change({ note: v.slice(0, 500) })} multiline accessibilityLabel={t('gcal.note')}
            placeholder={t('gcal.notePlaceholder')} placeholderTextColor={colors.textMuted}
            style={{ minHeight: 88, textAlignVertical: 'top', borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, color: colors.text, padding: space.md, fontSize: 15 }} />
        </Section>

        <Section title={t('gcal.color')}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.md }}>
            {EVENT_COLORS.map((c) => (
              <PressableScale key={c.id} accessibilityRole="button" accessibilityState={{ selected: c.id === o.colorId }} accessibilityLabel={`${t('gcal.color')} ${c.id}`}
                onPress={() => change({ colorId: c.id })}
                style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: c.hex, alignItems: 'center', justifyContent: 'center', borderWidth: c.id === o.colorId ? 3 : 0, borderColor: colors.text }}>
                {c.id === o.colorId ? <Icon name="check" size={18} color={DARK_TEXT_ON.has(c.id) ? '#fff' : '#1d1d1d'} /> : null}
              </PressableScale>
            ))}
          </View>
          <T v="caption" muted style={{ marginTop: space.sm }}>{t('gcal.colorHint')}</T>
        </Section>

        <Section title={t('gcal.reminder')}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
            {REMINDER_CHOICES.map((m) => <Chip key={String(m)} label={reminderLabel(m)} active={o.reminder === m} onPress={() => change({ reminder: m })} />)}
          </View>
        </Section>

        <T v="caption" muted>{t('gcal.applyNote')}</T>
        <PressableScale accessibilityRole="button" onPress={() => change(DEFAULT_OPTIONS)} style={{ alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center' }}>
          <T v="label" color={colors.accent}>{t('gcal.reset')}</T>
        </PressableScale>
      </Page>
    </Frame>
  );
}
