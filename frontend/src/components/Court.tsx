import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';
import Svg, { Circle, ClipPath, Defs, G, Path, Rect, Text as SvgText } from 'react-native-svg';

import type { Shot, Zone } from '@/api/types';
import { fromSvg, LINES, SHAPES, toSvg, VIEW, zoneAt, ZONE_LABEL } from '@/lib/court';
import { volumeOpacity, zoneColor } from '@/lib/colors';
import { useTheme } from '@/theme';

import { T } from './ui';

export type CourtMode = 'fg' | 'volume';

/** Half court with the ten ACB shot zones coloured by FG% or by volume, plus optional raw shot dots. */
export function Court({ zones, shots, mode, showShots, selected, onSelect }: {
  zones: Zone[]; shots: Shot[]; mode: CourtMode; showShots: boolean; selected: string | null; onSelect: (zone: string) => void;
}) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const size = useRef({ w: 0, h: 0 });
  const by = Object.fromEntries(zones.map((z) => [z.zone, z]));
  const maxAtt = Math.max(0, ...zones.map((z) => z.attempts));
  const fill = (zone: string) => {
    const z = by[zone];
    if (!z || z.attempts === 0) return { fill: colors.textMuted, fillOpacity: 0.07 };
    return mode === 'fg' ? { fill: zoneColor(z.pct), fillOpacity: 0.92 } : { fill: colors.accent, fillOpacity: volumeOpacity(z.attempts, maxAtt) };
  };
  const Zone = ({ d, zone }: { d: string; zone: string }) => (
    <>
      <Path d={d} fill={colors.surface} />
      <Path d={d} {...zoneProps(zone)} />
    </>
  );
  const zoneProps = (zone: string) => ({
    ...fill(zone),
    stroke: selected === zone ? colors.text : 'none', strokeWidth: 110,
  });
  const line = { stroke: colors.text, strokeOpacity: 0.55, strokeWidth: 70, fill: 'none' as const, strokeLinejoin: 'round' as const };

  return (
    // SVG touch handlers misbehave on web, so one Pressable maps the tap position to a zone instead.
    <Pressable accessibilityRole="image" accessibilityLabel={t('player.zones')} style={{ width: '100%', aspectRatio: VIEW.w / VIEW.h }}
      onPress={(e) => {
        const ev = e as unknown as { nativeEvent: { locationX: number; locationY: number; clientX?: number; clientY?: number }; currentTarget: { getBoundingClientRect?: () => DOMRect } };
        const rect = ev.currentTarget.getBoundingClientRect?.(); // web has no locationX on click events
        const lx = rect ? (ev.nativeEvent.clientX ?? 0) - rect.left : ev.nativeEvent.locationX;
        const ly = rect ? (ev.nativeEvent.clientY ?? 0) - rect.top : ev.nativeEvent.locationY;
        const box = rect ? { w: rect.width, h: rect.height } : size.current;
        if (!box.w) return;
        const [x, y] = fromSvg((lx / box.w) * VIEW.w, (ly / box.h) * VIEW.h);
        const hit = zoneAt(x, y);
        if (hit) onSelect(hit);
      }}
      onLayout={(e) => { size.current = { w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height }; }}>
      <Svg pointerEvents="none" width="100%" height="100%" viewBox={`0 0 ${VIEW.w} ${VIEW.h}`}>
        <Defs>
          <ClipPath id="outside"><Path d={SHAPES.outside} /></ClipPath>
          <ClipPath id="inside"><Path d={SHAPES.inside} /></ClipPath>
        </Defs>
        <G clipPath="url(#outside)">
          <Zone d={SHAPES.leftHalf} zone="wing_three_left" />
          <Zone d={SHAPES.rightHalf} zone="wing_three_right" />
          <Zone d={SHAPES.wedge39} zone="top_three" />
          <Zone d={SHAPES.cornerLeft} zone="corner_three_left" />
          <Zone d={SHAPES.cornerRight} zone="corner_three_right" />
        </G>
        <G clipPath="url(#inside)">
          <Zone d={SHAPES.leftHalf} zone="mid_range_left" />
          <Zone d={SHAPES.rightHalf} zone="mid_range_right" />
          <Zone d={SHAPES.wedge30} zone="mid_range_center" />
          <Zone d={SHAPES.paint} zone="paint" />
          <Zone d={SHAPES.restricted} zone="restricted_area" />
        </G>

        <Path d={LINES.boundary} {...line} />
        <Path d={LINES.paint} {...line} />
        <Path d={LINES.ftArcSolid} {...line} />
        <Path d={LINES.ftArcDashed} {...line} strokeDasharray="260 260" />
        <Path d={LINES.restricted} {...line} />
        <Path d={LINES.three} {...line} />
        <Path d={LINES.backboard} {...line} strokeWidth={90} strokeOpacity={0.9} />
        <Path d={LINES.rimStem} {...line} />
        <Path d={LINES.rim} {...line} stroke={colors.accent} strokeOpacity={1} strokeWidth={80} />

        {showShots && shots.map((s, i) => {
          const p = toSvg(s.x, s.y);
          return s.made
            ? <Circle key={i} cx={p.x} cy={p.y} r={120} fill={colors.positive} stroke="#fff" strokeWidth={30} />
            : <Circle key={i} cx={p.x} cy={p.y} r={110} fill="none" stroke={colors.negative} strokeWidth={50} />;
        })}

        {zones.map((z) => {
          const [x, y] = ZONE_LABEL[z.zone] ?? [0, 0];
          const p = toSvg(x, y);
          if (!z.attempts) return null;
          const w = z.zone.startsWith('corner') ? 1000 : 1500;
          return (
            <G key={z.zone}>
              <Rect x={p.x - w / 2} y={p.y - 330} width={w} height={640} rx={200} fill="rgba(10,12,16,0.72)" />
              <SvgText x={p.x} y={p.y + 150} fontSize={z.zone.startsWith('corner') ? 380 : 480} fontWeight="700" textAnchor="middle" fill="#fff">
                {z.pct == null ? '' : `${Math.round(z.pct)}%`}
              </SvgText>
            </G>
          );
        })}
      </Svg>
    </Pressable>
  );
}

export function CourtLegend({ mode }: { mode: CourtMode }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const swatches = mode === 'fg' ? [25, 35, 45, 55, 65].map((p) => zoneColor(p)) : [0.1, 0.3, 0.5, 0.7, 0.9].map((o) => colors.accent + Math.round(o * 255).toString(16).padStart(2, '0'));
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, justifyContent: 'center' }} accessibilityLabel={mode === 'fg' ? `${t('player.legendLow')} - ${t('player.legendHigh')}` : `${t('player.legendLess')} - ${t('player.legendMore')}`}>
      <T v="caption" muted>{mode === 'fg' ? t('player.legendLow') : t('player.legendLess')}</T>
      <View style={{ flexDirection: 'row', borderRadius: 6, overflow: 'hidden' }}>
        {swatches.map((c, i) => <View key={i} style={{ width: 28, height: 12, backgroundColor: c }} />)}
      </View>
      <T v="caption" muted>{mode === 'fg' ? t('player.legendHigh') : t('player.legendMore')}</T>
    </View>
  );
}
