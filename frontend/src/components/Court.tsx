import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';
import Svg, { Circle, ClipPath, Defs, G, Path, Rect, Text as SvgText } from 'react-native-svg';

import type { Shot, Zone } from '@/api/types';
import { FG_DOMAIN, mix, readableOn, swatches as rampSwatches, volumeColor, zoneColor } from '@/lib/colors';
import { COURT_BOX, DIVIDERS, fromSvg, LINES, SHAPES, toSvg, VIEW, zoneAt, ZONE_LABEL } from '@/lib/court';
import { useTheme } from '@/theme';
import { FACES } from '@/theme/tokens';

import { T } from './ui';

const FONT = FACES.mono['600'];
const FONT_LIGHT = FACES.mono['400'];

export type CourtMode = 'fg' | 'volume';

type Props = {
  zones: Zone[]; shots: Shot[]; mode: CourtMode; showShots: boolean; selected: string | null; onSelect: (zone: string) => void;
};

/** Half court: each of the ten ACB zones is a tile coloured by FG% (or volume) and labelled made/attempted plus FG%. */
export function Court({ zones, shots, mode, showShots, selected, onSelect }: Props) {
  const { colors, scheme } = useTheme();
  const { t } = useTranslation();
  const size = useRef({ w: 0, h: 0 });
  const by = Object.fromEntries(zones.map((z) => [z.zone, z]));
  const maxAtt = Math.max(0, ...zones.map((z) => z.attempts));

  const fillOf = (name: string): string | null => {
    const z = by[name];
    if (!z || !z.attempts) return null;
    const base = mode === 'fg' ? zoneColor(z.pct, scheme === 'dark') : volumeColor(z.attempts, maxAtt, scheme === 'dark');
    // With a zone selected, the others fade towards the court colour so the selection stands out.
    return base && selected && selected !== name ? mix(base, colors.court, 0.6) : base;
  };
  const zone = (d: string, name: string) => (
    <Path key={name} d={d} fill={fillOf(name) ?? colors.court} />
  );
  const sep = { stroke: colors.court, strokeWidth: 140, fill: 'none' as const, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  const line = { stroke: colors.text, strokeOpacity: 0.5, strokeWidth: 55, fill: 'none' as const, strokeLinejoin: 'round' as const, strokeLinecap: 'round' as const };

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
          <ClipPath id="court"><Rect x={COURT_BOX.x} y={COURT_BOX.y} width={COURT_BOX.w} height={COURT_BOX.h} rx={COURT_BOX.r} /></ClipPath>
        </Defs>
        <Rect x={COURT_BOX.x} y={COURT_BOX.y} width={COURT_BOX.w} height={COURT_BOX.h} rx={COURT_BOX.r} fill={colors.court} />
        <G clipPath="url(#court)">
          <G clipPath="url(#outside)">
            {zone(SHAPES.leftHalf, 'wing_three_left')}
            {zone(SHAPES.rightHalf, 'wing_three_right')}
            {zone(SHAPES.wedge39, 'top_three')}
            {zone(SHAPES.cornerLeft, 'corner_three_left')}
            {zone(SHAPES.cornerRight, 'corner_three_right')}
            <Path d={DIVIDERS.outside} {...sep} />
          </G>
          <G clipPath="url(#inside)">
            {zone(SHAPES.leftHalf, 'mid_range_left')}
            {zone(SHAPES.rightHalf, 'mid_range_right')}
            {zone(SHAPES.wedge30, 'mid_range_center')}
            <Path d={DIVIDERS.insideRays} {...sep} />
            {zone(SHAPES.paint, 'paint')}
            {zone(SHAPES.restricted, 'restricted_area')}
            <Path d={DIVIDERS.insideEdges} {...sep} />
          </G>
        </G>

        <Path d={LINES.boundary} {...line} />
        <Path d={LINES.paint} {...line} />
        <Path d={LINES.ftArcSolid} {...line} />
        <Path d={LINES.ftArcDashed} {...line} strokeDasharray="220 260" />
        <Path d={LINES.restricted} {...line} />
        <Path d={LINES.three} {...line} />
        <Path d={LINES.backboard} {...line} strokeWidth={90} strokeOpacity={0.85} />
        <Path d={LINES.rimStem} {...line} />
        <Path d={LINES.rim} {...line} stroke={colors.accentFill} strokeOpacity={1} strokeWidth={70} />

        {showShots && shots.map((s, i) => {
          const p = toSvg(s.x, s.y);
          return s.made
            ? <Circle key={i} cx={p.x} cy={p.y} r={160} fill={colors.accentFill} stroke={colors.surface} strokeWidth={36} />
            : <Circle key={i} cx={p.x} cy={p.y} r={140} fill="none" stroke={colors.textMuted} strokeWidth={60} />;
        })}

        {!showShots && zones.map((z) => {
          const fill = fillOf(z.zone);
          if (!z.attempts || !fill) return null;
          const [x, y] = ZONE_LABEL[z.zone] ?? [0, 0];
          const p = toSvg(x, y);
          const ink = readableOn(fill);
          const corner = z.zone.startsWith('corner');
          return (
            <G key={z.zone}>
              <SvgText x={p.x} y={p.y + (corner ? 130 : 0)} fontSize={corner ? 400 : 560} fontFamily={FONT} textAnchor="middle" fill={ink}>{`${z.made}/${z.attempts}`}</SvgText>
              {!corner && z.pct != null ? <SvgText x={p.x} y={p.y + 420} fontSize={380} fontFamily={FONT_LIGHT} textAnchor="middle" fill={ink} fillOpacity={0.85}>{`${Math.round(z.pct)}%`}</SvgText> : null}
            </G>
          );
        })}
      </Svg>
    </Pressable>
  );
}

export function CourtLegend({ mode, maxAttempts }: { mode: CourtMode; maxAttempts: number }) {
  const { t } = useTranslation();
  const { scheme } = useTheme();
  const swatches = rampSwatches(mode === 'fg' ? 'fg' : 'vol', scheme === 'dark');
  const [lo, hi] = mode === 'fg' ? [`≤${FG_DOMAIN.low}%`, `≥${FG_DOMAIN.high}%`] : ['1', String(maxAttempts)];
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, justifyContent: 'center' }}
      accessibilityLabel={mode === 'fg' ? `${t('player.legendLow')} ${lo} - ${t('player.legendHigh')} ${hi}` : `${t('player.legendLess')} - ${t('player.legendMore')}`}>
      <T v="caption" muted num>{lo}</T>
      <View style={{ flexDirection: 'row', borderRadius: 6, overflow: 'hidden' }}>
        {swatches.map((c) => <View key={c} style={{ width: 30, height: 12, backgroundColor: c }} />)}
      </View>
      <T v="caption" muted num>{hi}</T>
    </View>
  );
}
