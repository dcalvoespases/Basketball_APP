import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Svg, { Circle, Line, Path, Rect } from 'react-native-svg';

import { useTheme } from '@/theme';

// A FIBA court in decimetres (15 m x 28 m), drawn lengthwise. Baskets sit 1.575 m in from each baseline.
const W = 150, H = 280, CX = 75, RIM = 15.75;
const THREE_R = 67.5, CORNER_X = 9;
const CORNER_Y = RIM + Math.sqrt(THREE_R ** 2 - (CX - CORNER_X) ** 2); // where the corner straights meet the arc

/** One end of the court; `flip` mirrors it to the far baseline. */
function End({ flip, ink }: { flip?: boolean; ink: string }) {
  const y = (v: number) => (flip ? H - v : v);
  const sweep = flip ? 1 : 0;
  const s = { stroke: ink, strokeWidth: 0.7, fill: 'none' };
  return (
    <>
      <Rect x={CX - 24.5} y={flip ? H - 58 : 0} width={49} height={58} {...s} />
      <Circle cx={CX} cy={y(58)} r={18} {...s} />
      <Path d={`M${CORNER_X} ${y(0)} V${y(CORNER_Y)} A${THREE_R} ${THREE_R} 0 0 ${sweep} ${W - CORNER_X} ${y(CORNER_Y)} V${y(0)}`} {...s} />
      <Path d={`M${CX - 12.5} ${y(RIM)} A12.5 12.5 0 0 ${sweep} ${CX + 12.5} ${y(RIM)}`} {...s} />
      <Circle cx={CX} cy={y(RIM)} r={2.25} {...s} />
      <Line x1={CX - 9} y1={y(12)} x2={CX + 9} y2={y(12)} {...s} />
    </>
  );
}

/** A full court standing upright, 150 x 280. */
export function CourtLines({ ink }: { ink: string }) {
  return (
    <>
      <Rect x={0.5} y={0.5} width={W - 1} height={H - 1} stroke={ink} strokeWidth={0.7} fill="none" />
      <Line x1={0} y1={H / 2} x2={W} y2={H / 2} stroke={ink} strokeWidth={0.7} />
      <Circle cx={CX} cy={H / 2} r={18} stroke={ink} strokeWidth={0.7} fill="none" />
      <End ink={ink} />
      <End flip ink={ink} />
    </>
  );
}

/** Page atmosphere: a vertical wash of the base colour, and a full court standing upright along the right edge,
 * half of it off screen, in faint lines behind everything. */
export function Backdrop() {
  const { colors, scheme } = useTheme();
  const { height } = useWindowDimensions();
  const ink = colors.courtLine;
  const w = (height * W) / H;
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { overflow: 'hidden' }]} aria-hidden>
      <LinearGradient colors={[colors.bgTop, colors.bgBottom]} style={StyleSheet.absoluteFill} />
      {/* Opacity sits on a wrapper: react-native-svg on a phone applies an Svg style opacity twice (view and lines). */}
      <View style={{ position: 'absolute', top: 0, right: -w * 0.52, opacity: scheme === 'dark' ? 0.075 : 0.07 }}>
      <Svg width={w} height={height} viewBox={`0 0 ${W} ${H}`}>
        <CourtLines ink={ink} />
      </Svg>
      </View>
    </View>
  );
}
