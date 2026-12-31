import { useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { useCalendar, useStandings, useTeam } from '@/api/hooks';
import { Fold } from '@/components/Fold';
import { Arrive } from '@/components/motion';
import { Half, Hero, Line } from '@/components/Half';
import { Icon } from '@/components/Icon';
import { FormDots, Pair } from '@/components/Row';
import { Frame, Page, TopBar } from '@/components/Screen';
import { GamesSection, PlayersSection, TeamNewsSection, useTeamRefresh } from '@/components/TeamTabs';
import { ErrorState, Skeleton, T, TeamLogo } from '@/components/ui';
import { Words } from '@/components/Words';
import { plusMinusColor, signed } from '@/lib/colors';
import { formatNumber, ordinal } from '@/lib/format';
import { tick } from '@/lib/haptics';
import { useLang, usePrefs } from '@/state/prefs';
import { useTheme } from '@/theme';
import { space, touch } from '@/theme/tokens';

type Tab = 'next' | 'played' | 'players' | 'news';

export default function TeamScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const teamId = Number(id);
  const { t } = useTranslation();
  const lang = useLang();
  const { colors } = useTheme();
  const { prefs, update } = usePrefs();
  const [picked, setTab] = useState<Tab | null>(null);
  const team = useTeam(teamId);
  const cal = useCalendar(teamId);
  const tab = picked ?? (cal.data?.length && cal.data.every((e) => e.state === 'finished') ? 'played' : 'next'); // with the season over, the played ones
  const standings = useStandings();
  const refresh = useTeamRefresh(teamId);
  const fav = prefs.favoriteTeamId === teamId;
  const d = team.data;
  const row = standings.data?.find((r) => r.team.id === teamId); // the home and away record lives in the table
  const form = useMemo(() => (cal.data ?? []).filter((e) => e.result).slice(-5).map((e) => e.result!), [cal.data]);

  const star = (
    <Pressable accessibilityRole="button" accessibilityState={{ selected: fav }} accessibilityLabel={fav ? t('team.favoriteUnset') : t('team.favoriteSet')}
      onPress={() => { tick(); update({ favoriteTeamId: fav ? null : teamId }); }}
      style={({ pressed }) => ({ minHeight: touch, minWidth: touch, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.55 : 1 })}>
      <Icon name="star" size={22} color={colors.text} filled={fav} />
    </Pressable>
  );
  const top = <TopBar right={star} />;
  const [waited] = useState(team.isPending); // the page opened before its data was here
  if (team.isPending) return <Frame>{top}<Page flush bar={false} refresh={refresh}><View style={{ backgroundColor: colors.up, alignItems: 'center', paddingTop: 16, paddingBottom: 54 }}><Skeleton height={44} width={150} /></View></Page></Frame>;
  if (!d) return <Frame>{top}<Page flush bar={false} refresh={refresh}><ErrorState onRetry={() => team.refetch()} /></Page></Frame>;
  const s = d.standing;
  const pct = s && s.played ? s.wins / s.played : null;
  return (
    <Frame>
      {top}
      <Page flush bar={false} refresh={refresh}>
        <Arrive on={waited}>
          <Half>
            <Hero value={s ? ordinal(s.position, lang) : undefined} name={s ? undefined : d.name} label={s ? d.name : undefined} />
          </Half>
          <Line circle={<TeamLogo uri={d.logo} size={40} />} />
          {s ? <T style={{ textAlign: 'center', marginBottom: space.md }}>{t('team.recordLine', { w: s.wins, l: s.losses })}</T> : null}
          {s ? (
            <Fold title={t('team.detail')}>
              {pct != null ? <Pair label={t('team.winShare')} value={`${formatNumber(pct * 100, lang)}%`} /> : null}
              {row ? <Pair label={t('common.home')} value={`${row.home.wins}-${row.home.losses}`} /> : null}
              {row ? <Pair label={t('common.away')} value={`${row.away.wins}-${row.away.losses}`} /> : null}
              <Pair label={t('standings.plusMinus')} value={<T v="label" num color={plusMinusColor(s.plus_minus, colors)}>{signed(s.plus_minus, lang)}</T>} />
              {form.length ? <Pair label={t('preview.last5')} value={<FormDots form={form} />} /> : null}
              {s.streak.type && s.streak.count ? <Pair label={t('standings.streak')} value={`${t(s.streak.type === 'W' ? 'common.win' : 'common.loss')}${s.streak.count}`} /> : null}
              {d.stadium.name ? <Pair label={t('team.stadium')} value={d.stadium.name} small={d.stadium.capacity ? t('team.capacity', { n: formatNumber(d.stadium.capacity, lang) }) : undefined} /> : null}
            </Fold>
          ) : null}
          <View style={{ marginTop: space.md }}>
            <Words<Tab> big value={tab} onChange={setTab} options={[
              { key: 'next', label: t('team.upcoming') }, { key: 'played', label: t('team.played') }, { key: 'players', label: t('team.roster') }, { key: 'news', label: t('team.news') }]} />
          </View>
          {tab === 'next' && <GamesSection key="next" team={d} />}
          {tab === 'played' && <GamesSection key="played" team={d} played />}
          {tab === 'players' && <PlayersSection teamId={teamId} />}
          {tab === 'news' && <TeamNewsSection teamId={teamId} />}
        </Arrive>
      </Page>
    </Frame>
  );
}
