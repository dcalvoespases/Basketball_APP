import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import type { GameRow } from '@/api/types';
import { plusMinusColor, signed } from '@/lib/colors';
import { formatDate } from '@/lib/format';
import { useLang } from '@/state/prefs';
import { useTheme } from '@/theme';
import { space } from '@/theme/tokens';

import { TeamLink } from './TeamLink';
import { Badge, T, TeamLogo } from './ui';

const W = { res: 58, min: 46, num: 26, pm: 36 };

export function GameTable({ games }: { games: GameRow[] }) {
  const { t } = useTranslation();
  const lang = useLang();
  const { colors } = useTheme();
  const head = (label: string, w: number) => <T v="tiny" muted numberOfLines={1} style={{ width: w, textAlign: 'center' }}>{label}</T>;
  return (
    <View>
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingBottom: space.sm }}>
        <T v="tiny" muted style={{ flex: 1 }}>{t('player.cols.opp')}</T>
        {head(t('player.cols.result'), W.res)}{head(t('stat.min'), W.min)}{head(t('stat.pts'), W.num)}
        {head(t('stat.reb'), W.num)}{head(t('stat.ast'), W.num)}{head(t('stat.pm'), W.pm)}
      </View>
      {games.map((g) => (
        <View key={g.match_id} accessibilityLabel={`${g.is_home ? t('common.home') : t('common.away')} ${g.opponent?.name ?? ''}`} style={{ flexDirection: 'row', alignItems: 'center', minHeight: 48, borderTopWidth: 1, borderTopColor: colors.border }}>
          <TeamLink team={g.opponent} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 5 }}>
            <TeamLogo uri={g.opponent?.logo} size={22} />
            <View style={{ flex: 1, gap: 2 }}>
              <T v="label" numberOfLines={1}>{g.is_home ? t('common.vs') : '@'} {g.opponent?.abbr}</T>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <Badge text={g.is_home ? t('common.homeShort') : t('common.awayShort')} color={colors.text} bg={colors.surfaceAlt} />
                <T v="tiny" muted numberOfLines={1} style={{ flexShrink: 1 }}>{formatDate(g.date, lang, { weekday: undefined })}</T>
              </View>
            </View>
          </TeamLink>
          <View style={{ width: W.res, alignItems: 'center' }}>
            <T v="label" color={g.result === 'W' ? colors.positive : colors.negative} style={{ fontWeight: '800' }}>{g.result === 'W' ? t('common.win') : g.result === 'L' ? t('common.loss') : ''}</T>
            <T v="tiny" muted num numberOfLines={1}>{g.score.team}-{g.score.opponent}</T>
          </View>
          <T v="tiny" num numberOfLines={1} style={{ width: W.min, textAlign: 'center' }}>{g.minutes ?? '—'}</T>
          <T v="label" num style={{ width: W.num, textAlign: 'center' }}>{g.points ?? '—'}</T>
          <T v="label" num style={{ width: W.num, textAlign: 'center' }}>{g.rebounds ?? '—'}</T>
          <T v="label" num style={{ width: W.num, textAlign: 'center' }}>{g.assists ?? '—'}</T>
          <T v="label" num color={plusMinusColor(g.plus_minus, colors)} style={{ width: W.pm, textAlign: 'center' }}>{signed(g.plus_minus)}</T>
        </View>
      ))}
    </View>
  );
}
