import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import type { Stats } from '@/api/types';
import { formatNumber } from '@/lib/format';
import { fgPct } from '@/lib/stats';
import { useLang } from '@/state/prefs';
import { useTheme } from '@/theme';
import { radius, space } from '@/theme/tokens';

import { T } from './ui';

/** PTS, REB and AST as large hero tiles, everything else as a quiet grid. */
export function PlayerStats({ s }: { s: Stats }) {
  const { t } = useTranslation();
  const lang = useLang();
  const { colors } = useTheme();
  const n1 = (v: number | null) => formatNumber(v, lang, 1);
  const pct = (v: number | null) => (v == null ? '—' : `${formatNumber(v, lang, 1)}%`);
  const hero: [string, string][] = [[t('stat.pts'), n1(s.points)], [t('stat.reb'), n1(s.rebounds)], [t('stat.ast'), n1(s.assists)]];
  const more: [string, string][] = [
    [t('stat.stl'), n1(s.steals)], [t('stat.blk'), n1(s.blocks)], [t('stat.min'), s.minutes ?? '—'],
    [t('stat.fg'), pct(fgPct(s))], [t('stat.fg3'), pct(s.fg3_pct)], [t('stat.ft'), pct(s.ft_pct)],
    [t('stat.val'), n1(s.valuation)], [t('stat.to'), n1(s.turnovers)], [t('stat.gp'), s.games == null ? '—' : String(s.games)],
  ];
  return (
    <View style={{ gap: space.sm }}>
      <View style={{ flexDirection: 'row', gap: space.sm }}>
        {hero.map(([label, value], i) => (
          <View key={label} style={{ flex: 1, backgroundColor: i === 0 ? colors.accent : colors.surface, borderColor: i === 0 ? colors.accent : colors.border, borderWidth: 1, borderRadius: radius.md, paddingVertical: space.lg, alignItems: 'center', gap: 2 }}>
            <T num color={i === 0 ? colors.onAccent : colors.text} style={{ fontSize: 38, fontWeight: '800', lineHeight: 42 }}>{value}</T>
            <T v="label" color={i === 0 ? colors.onAccent : colors.textMuted}>{label}</T>
          </View>
        ))}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: radius.md, paddingVertical: space.xs }}>
        {more.map(([label, value]) => (
          <View key={label} style={{ width: '33.33%', paddingVertical: space.sm, alignItems: 'center' }}>
            <T v="heading" num>{value}</T>
            <T v="tiny" muted>{label}</T>
          </View>
        ))}
      </View>
    </View>
  );
}
