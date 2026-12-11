import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Line, Path } from 'react-native-svg';

import { useTheme } from '@/theme';

/** Page atmosphere: a vertical wash of the base colour with half a court (centre circle, key, three-point arc) fading in the corner. */
export function Backdrop() {
  const { colors, scheme } = useTheme();
  const ink = scheme === 'dark' ? '#F2EDE4' : '#121110';
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} aria-hidden>
      <LinearGradient colors={[colors.bgTop, colors.bgBottom]} style={StyleSheet.absoluteFill} />
      <Svg width={460} height={460} viewBox="0 0 460 460" style={{ position: 'absolute', top: -150, right: -190, opacity: scheme === 'dark' ? 0.07 : 0.07 }}>
        <Circle cx={230} cy={230} r={92} stroke={ink} strokeWidth={2} fill="none" />
        <Circle cx={230} cy={230} r={168} stroke={ink} strokeWidth={2} fill="none" />
        <Line x1={0} y1={230} x2={460} y2={230} stroke={ink} strokeWidth={2} />
        <Path d="M60 460 V330 H170 V460" stroke={ink} strokeWidth={2} fill="none" />
      </Svg>
    </View>
  );
}
