import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import Svg, { Circle, Line, Path, Rect } from 'react-native-svg';

import type { BoxPlayer, BoxSide, TeamBrief } from '@/api/types';
import { useTheme } from '@/theme';
import { radius, space } from '@/theme/tokens';

import { PressableScale } from './motion';
import { Avatar, Card, T, TeamLogo, TeamName } from './ui';

// A FIBA half court in decimetres, basket at the top; the view stops just past the three-point arc.
const W = 150, H = 100, CX = 75, RIM = 15.75, THREE = 67.5, CORNER = 9;
const CORNER_Y = RIM + Math.sqrt(THREE ** 2 - (CX - CORNER) ** 2);

// Where the five stand (percent of the court), in the order the box score lists them: top of the key, wings, blocks.
const SPOTS: [number, number][] = [[50, 70], [18, 52], [82, 52], [33, 27], [67, 27]];

const surname = (p: BoxPlayer) => {
  const w = (p.name ?? '').trim().split(/\s+/);
  return /^(jr\.?|sr\.?|ii|iii|iv)$/i.test(w[w.length - 1] ?? '') && w.length > 2 ? w.slice(-2).join(' ') : w[w.length - 1] || '—';
};

/** The five players on court for one team, each with their picture and surname, standing on a half-court drawing. */
export function LiveCourt({ side, team }: { side: BoxSide; team: TeamBrief | null }) {
  const router = useRouter();
  const { t } = useTranslation();
  const { colors } = useTheme();
  const line = { stroke: colors.courtLine, strokeWidth: 0.7, fill: 'none', opacity: 0.35 } as const;
  return (
    <Card style={{ padding: space.md, gap: space.sm }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
        <TeamLogo uri={team?.logo} size={22} />
        <View style={{ flex: 1, flexDirection: 'row' }}><TeamName team={team} /></View>
        <T v="tiny" muted>{t('live.onCourt')}</T>
      </View>
      <View style={{ width: '100%', aspectRatio: W / H, borderRadius: radius.md, overflow: 'hidden', backgroundColor: colors.surfaceAlt }}>
        <Svg width="100%" height="100%" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" style={{ position: 'absolute' }}>
          <Rect x={50.5} y={0} width={49} height={58} {...line} />
          <Circle cx={CX} cy={58} r={18} {...line} />
          <Path d={`M${CORNER} 0V${CORNER_Y}A${THREE} ${THREE} 0 0 0 ${W - CORNER} ${CORNER_Y}V0`} {...line} />
          <Path d={`M${CX - 12.5} ${RIM}A12.5 12.5 0 0 0 ${CX + 12.5} ${RIM}`} {...line} />
          <Circle cx={CX} cy={RIM} r={2.25} {...line} />
          <Line x1={CX - 9} y1={12} x2={CX + 9} y2={12} {...line} />
        </Svg>
        {side.on_court.slice(0, 5).map((p, i) => (
          <PressableScale key={p.player_id} scaleTo={0.95} accessibilityRole="link" accessibilityLabel={p.name ?? ''}
            onPress={() => router.push(`/player/${p.player_id}`)}
            style={{ position: 'absolute', left: `${SPOTS[i][0]}%`, top: `${SPOTS[i][1]}%`, width: 76, marginLeft: -38, marginTop: -26, alignItems: 'center', gap: 2 }}>
            <Avatar uri={p.photo} name={p.name ?? '?'} size={34} />
            <T v="tiny" numberOfLines={1} style={{ maxWidth: 76 }}>{surname(p)}</T>
          </PressableScale>
        ))}
      </View>
    </Card>
  );
}
