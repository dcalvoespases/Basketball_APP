import Constants from 'expo-constants';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, FlatList, Modal, Pressable, Switch, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTeams } from '@/api/hooks';
import { API_BASE_URL } from '@/api/client';
import type { NotifType } from '@/api/types';
import { Icon } from '@/components/Icon';
import { Page } from '@/components/Screen';
import { PressableScale } from '@/components/motion';
import { Card, Section, Segmented, T, TeamLogo } from '@/components/ui';
import { useGoogleCalendar } from '@/lib/gcal';
import { LANG_CODES, resources, type LangCode } from '@/i18n/languages';
import { usePrefs, type ThemeMode } from '@/state/prefs';
import { useTheme } from '@/theme';
import { radius, space, touch } from '@/theme/tokens';

const NOTIF_GROUPS: { key: 'team' | 'injuries' | 'league'; types: NotifType[] }[] = [
  { key: 'team', types: ['match_start', 'quarter_end', 'match_end', 'top_player', 'trade', 'team_news'] },
  { key: 'injuries', types: ['injury', 'injury_all'] },
  { key: 'league', types: ['round_done', 'copa_set', 'coach'] },
];

function PickRow({ id, name, logo, selected, onPick }: { id: number | null; name: string; logo?: string | null; selected: boolean; onPick: (id: number | null) => void }) {
  const { colors } = useTheme();
  return (
    <PressableScale scaleTo={0.99} accessibilityRole="button" accessibilityState={{ selected }} onPress={() => onPick(id)}
      style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: touch + 6, paddingHorizontal: space.lg }}>
      {id == null ? <View style={{ width: 32 }} /> : <TeamLogo uri={logo} size={32} />}
      <T style={{ flex: 1 }}>{name}</T>
      {selected ? <Icon name="check" color={colors.accent} /> : null}
    </PressableScale>
  );
}

function TeamPicker({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { prefs, update } = usePrefs();
  const insets = useSafeAreaInsets();
  const teams = useTeams();
  const pick = (id: number | null) => { update({ favoriteTeamId: id }); onClose(); };
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={{ flex: 1, backgroundColor: colors.overlay, justifyContent: 'flex-end' }} onPress={onClose} accessibilityLabel={t('common.close')}>
        <Pressable style={{ backgroundColor: colors.surface, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg, maxHeight: '80%', paddingBottom: insets.bottom }}>
          <View style={{ padding: space.lg }}><T v="title">{t('settings.pickTeam')}</T></View>
          <FlatList data={teams.data ?? []} keyExtractor={(x) => String(x.id)}
            ListHeaderComponent={<PickRow id={null} name={t('common.none')} selected={prefs.favoriteTeamId === null} onPick={pick} />}
            renderItem={({ item }) => <PickRow id={item.id} name={item.name} logo={item.logo} selected={prefs.favoriteTeamId === item.id} onPick={pick} />} />
        </Pressable>
      </Pressable>
    </Modal>
  );
}

/** Connect or disconnect the Google account that "Add to Google Calendar" uses; hidden if the server has no Google set up. */
function GoogleSection() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const g = useGoogleCalendar();
  if (!g.available) return null;
  return (
    <Section title={t('settings.google')}>
      <Card style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: touch + 8 }}
        onPress={g.connected ? undefined : g.connect} label={g.connected ? undefined : t('settings.googleConnect')}>
        <Icon name="calendar" color={g.connected ? colors.accent : colors.textMuted} />
        <View style={{ flex: 1, gap: 2 }}>
          <T v="label">{g.connected ? t('settings.googleConnected', { email: g.email ?? '' }) : t('settings.googleConnect')}</T>
          <T v="caption" muted>{t('settings.googleHint')}</T>
        </View>
        {g.connected ? (
          <Pressable accessibilityRole="button" onPress={g.disconnect} hitSlop={8}>
            <T v="label" color={colors.negative}>{t('settings.googleDisconnect')}</T>
          </Pressable>
        ) : g.busy === 'connect' ? <ActivityIndicator color={colors.accent} /> : <Icon name="chevron" color={colors.textMuted} />}
      </Card>
    </Section>
  );
}

export default function SettingsScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { prefs, update, lang, push } = usePrefs();
  const teams = useTeams();
  const [picker, setPicker] = useState(false);
  const fav = teams.data?.find((x) => x.id === prefs.favoriteTeamId);

  return (
    <View style={{ flex: 1 }}>
      <Page>
        <Section title={t('settings.language')}>
          <Segmented<LangCode> value={lang} onChange={(l) => update({ language: l })}
            options={LANG_CODES.map((c) => ({ key: c, label: resources[c].language_name }))} />
        </Section>

        <Section title={t('settings.appearance')}>
          <Segmented<ThemeMode> value={prefs.theme} onChange={(m) => update({ theme: m })}
            options={(['system', 'light', 'dark'] as const).map((m) => ({ key: m, label: t(`settings.theme.${m}`) }))} />
        </Section>

        <Section title={t('settings.favorite')}>
          <Card onPress={() => setPicker(true)} label={t('settings.pickTeam')} style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: touch + 8 }}>
            {fav ? <TeamLogo uri={fav.logo} size={36} /> : <Icon name="star" color={colors.textMuted} />}
            <View style={{ flex: 1 }}>
              <T v="label">{fav?.name ?? t('common.none')}</T>
              <T v="caption" muted>{t('settings.favoriteHint')}</T>
            </View>
            <Icon name="chevron" color={colors.textMuted} />
          </Card>
        </Section>

        <Section title={t('settings.notifications')}>
          <View style={{ gap: space.md }}>
            {NOTIF_GROUPS.map((g) => (
              <View key={g.key} style={{ gap: space.xs }}>
                <T v="label" muted style={{ paddingHorizontal: space.xs }}>{t(`settings.notifGroup.${g.key}`)}</T>
                <Card style={{ padding: 0 }}>
                  {g.types.map((k, i) => (
                    <View key={k} style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: touch + 4, paddingHorizontal: space.md, paddingVertical: 6, borderTopWidth: i ? 1 : 0, borderTopColor: colors.border }}>
                      <View style={{ flex: 1 }}>
                        <T>{t(`settings.notif.${k}`)}</T>
                        {k === 'injury_all' || g.key === 'league' ? <T v="caption" muted>{t(`settings.notifHint.${k}`)}</T> : null}
                      </View>
                      <Switch value={prefs.notif[k]} onValueChange={(v) => update({ notif: { ...prefs.notif, [k]: v } })}
                        accessibilityLabel={t(`settings.notif.${k}`)} trackColor={{ true: colors.accent, false: colors.border }}
                        thumbColor="#fff" {...({ activeThumbColor: "#fff" } as object)} />
                    </View>
                  ))}
                </Card>
                {g.key === 'team' && prefs.favoriteTeamId == null ? (
                  <T v="caption" muted style={{ paddingHorizontal: space.xs }}>{t('settings.push.needTeam')}</T>
                ) : null}
              </View>
            ))}
          </View>
          <T v="caption" muted style={{ marginTop: space.sm, paddingHorizontal: space.xs }}>{t('settings.notifServerNote')}</T>
          {push ? (
            <T v="caption" color={push === 'registered' ? colors.positive : colors.textMuted} style={{ marginTop: space.xs, paddingHorizontal: space.xs }}>
              {t(`settings.push.${push}`)}
            </T>
          ) : null}
        </Section>

        <GoogleSection />

        <Section title={t('settings.server')}>
          <Card style={{ gap: 2 }}>
            <T v="caption" muted>{t('settings.apiUrl')}</T>
            <T v="label" selectable>{API_BASE_URL || t('settings.sameOrigin')}</T>
            <T v="caption" muted>{t('settings.apiUrlHint')}</T>
          </Card>
        </Section>

        <Section title={t('settings.about')}>
          <Card style={{ gap: space.sm }}>
            <T v="label">{t('app.name')} · {t('settings.version', { v: Constants.expoConfig?.version ?? '1.0.0' })}</T>
            <T v="label">{t('settings.sources')}</T>
            <T muted>{t('settings.sourcesText')}</T>
            <T v="caption" muted>{t('settings.disclaimer')}</T>
          </Card>
        </Section>
      </Page>
      <TeamPicker visible={picker} onClose={() => setPicker(false)} />
    </View>
  );
}
