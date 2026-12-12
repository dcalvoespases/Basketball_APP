import { useEffect, useState, type ReactNode } from 'react';
import { View, type TextProps } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { useTranslation } from 'react-i18next';
import Svg, { Line } from 'react-native-svg';

import { useTheme } from '@/theme';
import { radius, space } from '@/theme/tokens';

import { PressableScale } from './motion';
import { T, TeamLogo } from './ui';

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

/** Ring of radial ticks: the first `value` share in orange (optionally a second share in the darker orange), the
 * rest on the track. With `color`/`rest` (a team's wins and losses) the two shares grow together in those colours. */
export function TickRing({ value, second = 0, size = 168, ticks = 64, children, label, color, rest }: {
  value: number; second?: number; size?: number; ticks?: number; children?: ReactNode; label?: string; color?: string; rest?: string;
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
          const tone = i < lit ? color ?? colors.accentFill : rest ? (i < ticks * p ? rest : colors.track)
            : i < lit2 ? colors.accentMid : colors.track;
          return <Line key={i} x1={size / 2 + c * r0} y1={size / 2 + s * r0} x2={size / 2 + c * r1} y2={size / 2 + s * r1} stroke={tone} strokeWidth={size > 120 ? 2.6 : 2} strokeLinecap="round" />;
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
export function StageBar({ label, value, max, display, highlight, left, stacked }: {
  label: string; value: number; max: number; display: string; highlight?: boolean; left?: ReactNode;
  /** label and value on a line of their own above the bar, for long labels */
  stacked?: boolean;
}) {
  const { colors } = useTheme();
  const p = useGrow(`${value}/${max}`);
  const share = max > 0 ? Math.max(0.04, Math.min(1, value / max)) * p : 0;
  if (stacked) {
    return (
      <View style={{ gap: 5, paddingVertical: 4 }} accessibilityLabel={`${label} ${display}`}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.sm }}>
          <T v="caption" style={{ flex: 1 }} muted={!highlight}>{label}</T>
          <T v="caption" num color={highlight ? colors.text : colors.textMuted}>{display}</T>
        </View>
        <View style={{ height: 10, borderRadius: radius.pill, backgroundColor: colors.track, overflow: 'hidden' }}>
          <View style={{ width: `${share * 100}%`, height: '100%', borderRadius: radius.pill, backgroundColor: highlight ? colors.accentFill : colors.accentMid }} />
        </View>
      </View>
    );
  }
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

/** Rounded vertical bars over a track (one per game), the highlighted one in orange, labels under each bar. */
export function TrackBars({ bars, max, height = 120, onPress }: { bars: { key: string; value: number | null; label: string; logo?: string | null; highlight?: boolean }[]; max: number; height?: number; onPress?: (key: string) => void }) {
  const { colors } = useTheme();
  const p = useGrow(bars.map((b) => b.value).join());
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 6 }}>
      {bars.map((b) => {
        const share = max > 0 && b.value != null ? Math.max(0.03, b.value / max) * p : 0;
        const Box = onPress ? PressableScale : View;
        return (
          <Box key={b.key} style={{ flex: 1, alignItems: 'center', gap: 4 }} accessibilityLabel={`${b.label} ${b.value ?? '—'}`}
            {...(onPress ? { accessibilityRole: 'link' as const, scaleTo: 0.94, onPress: () => onPress(b.key) } : {})}>
            <T v="tiny" num muted={!b.highlight}>{b.value ?? '—'}</T>
            <View style={{ width: '100%', maxWidth: 30, height, borderRadius: radius.pill, backgroundColor: colors.track, justifyContent: 'flex-end', overflow: 'hidden' }}>
              <View style={{ height: `${share * 100}%`, borderRadius: radius.pill, backgroundColor: b.highlight ? colors.accentFill : colors.accentMid }} />
            </View>
            {b.logo !== undefined ? <TeamLogo uri={b.logo} size={22} /> : <T v="tiny" muted numberOfLines={1}>{b.label}</T>}
          </Box>
        );
      })}
    </View>
  );
}

/** Mini win/loss strip: one rounded square per game, green for a win, red for a loss. */
export function FormStrip({ form, size = 10 }: { form: ('W' | 'L')[]; size?: number }) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  return (
    <View style={{ flexDirection: 'row', gap: 3 }} accessible accessibilityLabel={form.map((r) => t(r === 'W' ? 'common.win' : 'common.loss')).join(', ')}>
      {form.map((r, i) => <View key={i} style={{ width: size, height: size, borderRadius: 3, backgroundColor: r === 'W' ? colors.win : colors.loss }} />)}
    </View>
  );
}

