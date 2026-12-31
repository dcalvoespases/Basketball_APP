import Constants from 'expo-constants';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, Switch, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTeams } from '@/api/hooks';
import type { NotifType } from '@/api/types';
import { Fold } from '@/components/Fold';
import { Icon } from '@/components/Icon';
import { Choice, Heading, Row } from '@/components/Row';
import { Page } from '@/components/Screen';
import { T, TeamLogo } from '@/components/ui';
import { LANG_CODES, resources, type LangCode } from '@/i18n/languages';
import { usualName } from '@/lib/format';
import { tick } from '@/lib/haptics';
import { useGoogleCalendar } from '@/lib/gcal';
import { effectiveNotif, openSystemSettings } from '@/lib/push';
import { usePrefs, type ThemeMode } from '@/state/prefs';
import { useTheme } from '@/theme';
import { radius, SIDE, space, touch } from '@/theme/tokens';

const NOTIF_GROUPS: { key: 'team' | 'injuries' | 'league'; types: NotifType[] }[] = [
  { key: 'team', types: ['match_start', 'quarter_end', 'match_end', 'top_player', 'trade', 'team_news'] },
  { key: 'injuries', types: ['injury', 'injury_all'] },
  { key: 'league', types: ['round_done', 'copa_set', 'coach'] },
];

/** The favourite team: every crest in a grid of four, the chosen one on a soft ground. */
function TeamGrid() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { prefs, update } = usePrefs();
  const teams = useTeams();
  const cell = (id: number | null, name: string, logo?: string | null) => {
    const on = prefs.favoriteTeamId === id;
    return (
      <Pressable key={id ?? 'none'} accessibilityRole="radio" accessibilityState={{ selected: on }} accessibilityLabel={name} onPress={() => { tick(); update({ favoriteTeamId: id }); }}
        style={({ pressed }) => ({ width: '25%', minHeight: 76, alignItems: 'center', justifyContent: 'center', gap: 4, padding: 4, borderRadius: radius.md, backgroundColor: on ? colors.soft : 'transparent', opacity: pressed ? 0.55 : 1 })}>
        {id == null ? <View style={{ width: 32, height: 32, borderRadius: 16, borderWidth: 2, borderColor: colors.line }} /> : <TeamLogo uri={logo} size={32} />}
        <T v="caption" numberOfLines={2} muted={!on} style={{ textAlign: 'center' }}>{id == null ? name : usualName(name)}</T>
      </Pressable>
    );
  };
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -4 }}>
      {cell(null, t('common.none'))}
      {(teams.data ?? []).map((x) => cell(x.id, x.short_name || x.name, x.logo))}
    </View>
  );
}

/** Connect or disconnect the Google account that "Add to Google Calendar" uses (phone builds with a Google client id). */
function GoogleRows() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const g = useGoogleCalendar();
  if (!g.available) return null;
  const go = <Icon name="chevron" size={18} color={colors.textMuted} />;
  return (
    <>
      <Heading>{t('settings.google')}</Heading>
      {g.connected ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingHorizontal: SIDE }}>
          <T v="body" style={{ flex: 1 }}>{t('settings.googleConnected', { email: g.email ?? '' })}</T>
          <Pressable accessibilityRole="button" onPress={g.disconnect} hitSlop={8} style={{ minHeight: touch, justifyContent: 'center' }}>
            <T v="label" color={colors.loss}>{t('settings.googleDisconnect')}</T>
          </Pressable>
        </View>
      ) : (
        <Row name={t('settings.googleConnect')} small={t('settings.googleHint')} onPress={g.connect} value={g.isBusy('connect') ? <ActivityIndicator color={colors.text} /> : go} />
      )}
      {g.connected ? <Row name={t('gcal.customize')} onPress={() => router.push('/calendar-alerts')} value={go} /> : null}
    </>
  );
}

export default function SettingsScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { prefs, update, lang, push, permission, setNotif } = usePrefs();
  const teams = useTeams();
  const fav = teams.data?.find((x) => x.id === prefs.favoriteTeamId);

  return (
    <Page flush>
      <T v="words" accessibilityRole="header" style={{ paddingHorizontal: SIDE, paddingTop: insets.top + 12, paddingBottom: space.md }}>{t('settings.title')}</T>

      <Fold title={t('settings.favorite')} short={fav?.short_name ?? t('common.none')}>
        <TeamGrid />
        <T v="caption" muted style={{ marginTop: space.sm }}>{t('settings.favoriteHint')}</T>
      </Fold>
      <Fold title={t('settings.language')} short={resources[lang].language_name}>
        {LANG_CODES.map((c: LangCode) => <Choice key={c} label={resources[c].language_name} selected={lang === c} onPress={() => update({ language: c })} />)}
      </Fold>
      <Fold title={t('settings.appearance')} short={t(`settings.theme.${prefs.theme}`)}>
        {(['system', 'light', 'dark'] as ThemeMode[]).map((m) => <Choice key={m} label={t(`settings.theme.${m}`)} selected={prefs.theme === m} onPress={() => update({ theme: m })} />)}
      </Fold>

      <Heading>{t('settings.notifications')}</Heading>
      {NOTIF_GROUPS.map((g) => {
        const on = g.types.filter((k) => effectiveNotif(prefs.notif[k], permission)).length;
        return (
          <Fold key={g.key} title={t(`settings.notifGroup.${g.key}`)} short={t('settings.notifCount', { on, n: g.types.length })}>
            {g.types.map((k) => (
              <View key={k} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52 }}>
                <View style={{ flex: 1 }}>
                  <T>{t(`settings.notif.${k}`)}</T>
                  {k === 'injury_all' || g.key === 'league' ? <T v="caption" muted>{t(`settings.notifHint.${k}`)}</T> : null}
                </View>
                <Switch value={effectiveNotif(prefs.notif[k], permission)} onValueChange={(v) => setNotif(k, v)}
                  accessibilityLabel={t(`settings.notif.${k}`)} trackColor={{ true: colors.text, false: colors.line }} thumbColor={colors.bg} {...({ activeThumbColor: colors.bg } as object)} />
              </View>
            ))}
            {g.key === 'team' && prefs.favoriteTeamId == null ? <T v="caption" muted style={{ marginTop: space.xs }}>{t('settings.push.needTeam')}</T> : null}
          </Fold>
        );
      })}
      {permission === 'denied' ? (
        <Pressable accessibilityRole="button" onPress={openSystemSettings} hitSlop={6} style={{ paddingHorizontal: SIDE, paddingTop: space.sm }}>
          <T v="caption" color={colors.accent}>{t('settings.push.denied')}</T>
        </Pressable>
      ) : push && push !== 'registered' ? ( // "active on this device" is not shown: only problems are
        <T v="caption" muted style={{ paddingHorizontal: SIDE, paddingTop: space.sm }}>{t(`settings.push.${push}`)}</T>
      ) : null}

      <GoogleRows />

      <T v="caption" muted num style={{ paddingHorizontal: SIDE, marginTop: space.xl }}>{t('settings.version', { v: Constants.expoConfig?.version ?? '1.0.0' })}</T>
    </Page>
  );
}
