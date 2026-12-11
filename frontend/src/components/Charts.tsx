import { useEffect, useState, type ReactNode } from 'react';
import { View, type TextProps } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import Svg, { Circle, G, Line, Polygon, Text as SvgText } from 'react-native-svg';

import { useTheme } from '@/theme';
import { FACES, radius, space } from '@/theme/tokens';

import { T } from './ui';

/** 0 -> 1 over `ms` with an exponential ease-out, once per change of `key`; 1 at once when motion is reduced. */
export function useGrow(key: unknown, ms = 900): number {
  const reduced = useReducedMotion();
  const [p, setP] = useState(0);
  useEffect(() => {
    if (reduced) return;
    let raf = 0;
    const start = Date.now();
    const step = () => {
      const t = Math.min(1, (Date.now() - start) / ms);
      setP(t === 1 ? 1 : 1 - 2 ** (-10 * t));
      if (t < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [key, ms, reduced]);
  return reduced ? 1 : p;
}

/** A number that rolls up to its value on first show. */
export function RollingNumber({ value, digits = 0, format, ...text }: { value: number; digits?: number; format?: (n: number) => string } & TextProps & Parameters<typeof T>[0]) {
  const p = useGrow(value);
  const n = value * p;
  return <T {...text}>{format ? format(n) : n.toFixed(digits)}</T>;
}

/** Ring of radial ticks: the first `value` share in orange (optionally a second share in the darker orange), the rest on the track. */
export function TickRing({ value, second = 0, size = 168, ticks = 64, children, label }: {
  value: number; second?: number; size?: number; ticks?: number; children?: ReactNode; label?: string;
}) {
  const { colors } = useTheme();
  const p = useGrow(`${value}-${second}`);
  const lit = Math.round(Math.max(0, Math.min(1, value)) * ticks * p);
  const lit2 = Math.round(Math.max(0, Math.min(1, value + second)) * ticks * p);
  const r1 = size / 2 - 2, r0 = r1 - size * 0.09;
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }} accessibilityRole="image" accessibilityLabel={label}>
      <Svg width={size} height={size} style={{ position: 'absolute' }}>
        {Array.from({ length: ticks }, (_, i) => {
          const a = (i / ticks) * Math.PI * 2 - Math.PI / 2;
          const c = Math.cos(a), s = Math.sin(a);
          const color = i < lit ? colors.accentFill : i < lit2 ? colors.accentMid : colors.track;
          return <Line key={i} x1={size / 2 + c * r0} y1={size / 2 + s * r0} x2={size / 2 + c * r1} y2={size / 2 + s * r1} stroke={color} strokeWidth={size > 120 ? 2.6 : 2} strokeLinecap="round" />;
        })}
      </Svg>
      <View style={{ alignItems: 'center', justifyContent: 'center', width: r0 * 2 - 16, height: r0 * 2 - 16, borderRadius: r0, backgroundColor: colors.surfaceAlt }}>
        {children}
      </View>
    </View>
  );
}

/** Thin horizontal bar split into parts with small gaps (the dashboard's "148" bar). */
export function SegmentBar({ parts, height = 8 }: { parts: { value: number; color: string }[]; height?: number }) {
  const total = parts.reduce((s, x) => s + x.value, 0) || 1;
  return (
    <View style={{ flexDirection: 'row', gap: 3, height }}>
      {parts.filter((x) => x.value > 0).map((x, i) => (
        <View key={i} style={{ flex: x.value / total, backgroundColor: x.color, borderRadius: 2 }} />
      ))}
    </View>
  );
}

/** One "stage bar": label, a pill bar over a track and the value, as in the statistics reference. */
export function StageBar({ label, value, max, display, highlight, left }: {
  label: string; value: number; max: number; display: string; highlight?: boolean; left?: ReactNode;
}) {
  const { colors } = useTheme();
  const p = useGrow(`${value}/${max}`);
  const share = max > 0 ? Math.max(0.04, Math.min(1, value / max)) * p : 0;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 30 }} accessibilityLabel={`${label} ${display}`}>
      {left}
      <T v="caption" numberOfLines={1} style={{ width: 92 }} muted={!highlight}>{label}</T>
      <View style={{ flex: 1, height: 14, borderRadius: radius.pill, backgroundColor: colors.track, overflow: 'hidden' }}>
        <View style={{ width: `${share * 100}%`, height: '100%', borderRadius: radius.pill, backgroundColor: highlight ? colors.accentFill : colors.accentMid }} />
      </View>
      <T v="caption" num style={{ minWidth: 46, textAlign: 'right' }} color={highlight ? colors.text : colors.textMuted}>{display}</T>
    </View>
  );
}

/** Radar of 0-1 values on a hexagon-style grid with the axis labels around it. */
export function Radar({ axes, size = 260, label }: { axes: { label: string; value: number }[]; size?: number; label?: string }) {
  const { colors } = useTheme();
  const p = useGrow(axes.map((a) => a.value).join());
  const c = size / 2, R = size / 2 - 34;
  const pt = (i: number, r: number) => {
    const a = (i / axes.length) * Math.PI * 2 - Math.PI / 2;
    return [c + Math.cos(a) * r, c + Math.sin(a) * r];
  };
  const ring = (f: number) => axes.map((_, i) => pt(i, R * f).join(',')).join(' ');
  const shape = axes.map((ax, i) => pt(i, R * Math.max(0.03, Math.min(1, ax.value)) * p).join(',')).join(' ');
  return (
    <Svg width={size} height={size} accessibilityRole="image" accessibilityLabel={label}>
      {[0.25, 0.5, 0.75, 1].map((f) => <Polygon key={f} points={ring(f)} fill="none" stroke={colors.border} strokeWidth={1} />)}
      {axes.map((_, i) => { const [x, y] = pt(i, R); return <Line key={i} x1={c} y1={c} x2={x} y2={y} stroke={colors.border} strokeWidth={1} />; })}
      <Polygon points={shape} fill={colors.accentFill} fillOpacity={0.22} stroke={colors.accentFill} strokeWidth={2} strokeLinejoin="round" />
      {axes.map((ax, i) => { const [x, y] = pt(i, R * Math.max(0.03, Math.min(1, ax.value)) * p); return <Circle key={i} cx={x} cy={y} r={3.5} fill={colors.accentFill} />; })}
      {axes.map((ax, i) => {
        const [x, y] = pt(i, R + 18);
        return <SvgText key={ax.label} x={x} y={y + 4} fontSize={11} fontFamily={FACES.sans['600']} fill={colors.textMuted} textAnchor="middle">{ax.label}</SvgText>;
      })}
    </Svg>
  );
}

/** Concentric arcs, one per percentage (shooting splits), each on its own track. */
export function RadialRings({ rings, size = 150 }: { rings: { label: string; pct: number | null; color: string }[]; size?: number }) {
  const { colors } = useTheme();
  const p = useGrow(rings.map((r) => r.pct).join());
  const stroke = 11, gap = 5;
  return (
    <Svg width={size} height={size} accessibilityRole="image" accessibilityLabel={rings.map((r) => `${r.label} ${r.pct ?? '—'}%`).join(', ')}>
      {rings.map((ring, i) => {
        const r = size / 2 - stroke / 2 - i * (stroke + gap);
        const len = 2 * Math.PI * r;
        const share = Math.max(0, Math.min(100, ring.pct ?? 0)) / 100 * p;
        return (
          <G key={ring.label} transform={`rotate(-90 ${size / 2} ${size / 2})`}>
            <Circle cx={size / 2} cy={size / 2} r={r} stroke={colors.track} strokeWidth={stroke} fill="none" />
            <Circle cx={size / 2} cy={size / 2} r={r} stroke={ring.color} strokeWidth={stroke} fill="none"
              strokeDasharray={`${len * share} ${len}`} strokeLinecap="round" />
          </G>
        );
      })}
    </Svg>
  );
}

/** Rounded vertical bars over a track (one per game), the highlighted one in orange, labels under each bar. */
export function TrackBars({ bars, max, height = 120 }: { bars: { key: string; value: number | null; label: string; highlight?: boolean }[]; max: number; height?: number }) {
  const { colors } = useTheme();
  const p = useGrow(bars.map((b) => b.value).join());
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 6 }}>
      {bars.map((b) => {
        const share = max > 0 && b.value != null ? Math.max(0.03, b.value / max) * p : 0;
        return (
          <View key={b.key} style={{ flex: 1, alignItems: 'center', gap: 4 }} accessibilityLabel={`${b.label} ${b.value ?? '—'}`}>
            <T v="tiny" num muted={!b.highlight}>{b.value ?? '—'}</T>
            <View style={{ width: '100%', maxWidth: 30, height, borderRadius: radius.pill, backgroundColor: colors.track, justifyContent: 'flex-end', overflow: 'hidden' }}>
              <View style={{ height: `${share * 100}%`, borderRadius: radius.pill, backgroundColor: b.highlight ? colors.accentFill : colors.accentMid }} />
            </View>
            <T v="tiny" muted numberOfLines={1}>{b.label}</T>
          </View>
        );
      })}
    </View>
  );
}

/** Small legend swatch + label + value, used under charts. */
export function LegendItem({ color, label, value }: { color: string; label: string; value?: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <View style={{ width: 8, height: 8, borderRadius: 2, backgroundColor: color }} />
      <T v="caption" muted>{label}</T>
      {value ? <T v="caption" num>{value}</T> : null}
    </View>
  );
}

/** Mini win/loss strip: one rounded square per game, orange for a win, track for a loss. */
export function FormStrip({ form, size = 10 }: { form: ('W' | 'L')[]; size?: number }) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: 'row', gap: 3 }} accessibilityLabel={form.join(' ')}>
      {form.map((r, i) => <View key={i} style={{ width: size, height: size, borderRadius: 3, backgroundColor: r === 'W' ? colors.accentFill : colors.track }} />)}
    </View>
  );
}

