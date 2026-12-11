import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, StyleSheet, Text, View, type DimensionValue, type StyleProp, type TextProps, type TextStyle, type ViewStyle } from 'react-native';
import Animated, { cancelAnimation, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withSequence, withSpring, withTiming } from 'react-native-reanimated';

import { TODO_MARKER } from '@/api/types';
import { mix } from '@/lib/colors';
import { tick } from '@/lib/haptics';
import { useTheme } from '@/theme';
import { elevation, FACES, radius, space, tabular, touch, type } from '@/theme/tokens';

import { Icon, type IconName } from './Icon';
import { PressableScale } from './motion';

type Variant = keyof typeof type;

export function T({ v = 'body', muted, color, num, style, ...rest }: TextProps & {
  v?: Variant; muted?: boolean; color?: string; num?: boolean;
}) {
  const { colors } = useTheme();
  const { face, ...base } = type[v];
  const flat = StyleSheet.flatten([base, style]) as TextStyle;
  const w = String(flat.fontWeight ?? '400');
  const table: Record<string, string> = FACES[face];
  const weights = Object.keys(table).map(Number);
  const want = Number(w === 'bold' ? 700 : w === 'normal' ? 400 : w);
  const pick = weights.reduce((best, c) => (Math.abs(c - want) < Math.abs(best - want) || (Math.abs(c - want) === Math.abs(best - want) && c > best) ? c : best), weights[0]);
  return <Text maxFontSizeMultiplier={1.3} {...rest} style={[flat, { fontFamily: table[String(pick)], fontWeight: undefined, color: color ?? (muted ? colors.textMuted : colors.text) }, num && tabular]} />;
}

/** Renders backend text, or the "TO DO: SEARCH INFORMATION" marker muted and italic. */
export function Backend({ value, v = 'body', style }: { value: string | number | null | undefined; v?: Variant; style?: StyleProp<TextStyle> }) {
  if (value === TODO_MARKER) return <T v={v} muted style={[{ fontStyle: 'italic' }, style]}>{TODO_MARKER}</T>;
  return <T v={v} style={style}>{value == null ? '—' : String(value)}</T>;
}

/** Surface card. `hero` adds a soft accent gradient, `tint` a wash of a team colour; pass onPress to make it tappable. */
export function Card({ children, style, onPress, label, hero, flat, tint }: {
  children: ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void; label?: string; hero?: boolean; flat?: boolean; tint?: string | null;
}) {
  const { colors, scheme } = useTheme();
  const base: ViewStyle = {
    borderRadius: radius.lg, borderWidth: scheme === 'dark' ? StyleSheet.hairlineWidth : 0, padding: space.lg + 2, overflow: 'hidden',
    backgroundColor: colors.surface, borderColor: hero ? colors.accent : colors.border,
    ...(scheme === 'light' && !flat ? { boxShadow: elevation.card } : null),
  };
  const wash: [string, string] | null = tint && /^#[0-9a-f]{6}$/i.test(tint) ? [mix(colors.surface, tint, scheme === 'dark' ? 0.32 : 0.16), colors.surface] : null;
  const inner = hero || wash ? (
    <>
      <LinearGradient colors={wash ?? [colors.heroFrom, colors.heroTo]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
      {children}
    </>
  ) : children;
  if (!onPress) return <View style={[base, style]}>{inner}</View>;
  return (
    <PressableScale accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={[base, style]}>
      {inner}
    </PressableScale>
  );
}

export function SectionHeader({ title, right }: { title: string; right?: ReactNode }) {
  return (
    <View style={styles.sectionHead}>
      <T v="title" accessibilityRole="header" style={{ fontSize: 18 }}>{title}</T>
      {right}
    </View>
  );
}

export function Section({ title, right, children }: { title: string; right?: ReactNode; children: ReactNode }) {
  return (
    <View style={{ marginTop: space.xl + space.sm }}>
      <SectionHeader title={title} right={right} />
      {children}
    </View>
  );
}

export function Chip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <PressableScale accessibilityRole="button" accessibilityState={{ selected: active }} onPress={() => { tick(); onPress(); }}
      style={[styles.chip, { backgroundColor: active ? colors.accentFill : colors.surface, borderColor: active ? colors.accentFill : colors.border }]}>
      <T v="label" color={active ? colors.onAccent : colors.text}>{label}</T>
    </PressableScale>
  );
}

/** Segmented control with a sliding indicator. */
export function Segmented<K extends string>({ options, value, onChange }: {
  options: { key: K; label: string }[]; value: K; onChange: (k: K) => void;
}) {
  const { colors, scheme } = useTheme();
  const reduced = useReducedMotion();
  const [width, setWidth] = useState(0);
  const index = Math.max(0, options.findIndex((o) => o.key === value));
  const cell = width ? (width - 6) / options.length : 0;
  const x = useSharedValue(0);
  useEffect(() => { x.value = reduced ? index * cell : withSpring(index * cell, { damping: 20, stiffness: 240, mass: 0.8 }); }, [index, cell, reduced, x]);
  const indicator = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  return (
    <View style={[styles.segmented, { backgroundColor: colors.surfaceAlt }]} accessibilityRole="tablist" onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {cell > 0 && (
        <Animated.View pointerEvents="none" style={[styles.indicator, { width: cell, backgroundColor: colors.segmentActive, borderColor: colors.border, boxShadow: scheme === 'light' ? elevation.card : undefined }, indicator]} />
      )}
      {options.map((o) => {
        const active = o.key === value;
        return (
          <PressableScale key={o.key} accessibilityRole="tab" accessibilityState={{ selected: active }} scaleTo={0.96}
            onPress={() => { if (!active) { tick(); onChange(o.key); } }} style={styles.segment}>
            <T v="label" color={active ? colors.accent : colors.textMuted}>{o.label}</T>
          </PressableScale>
        );
      })}
    </View>
  );
}

export function TeamLogo({ uri, size = 32 }: { uri: string | null | undefined; size?: number }) {
  const { colors } = useTheme();
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: colors.logoPlate, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border }}>
      {uri ? <Image source={{ uri }} style={{ width: size * 0.78, height: size * 0.78 }} contentFit="contain" transition={150} aria-hidden /> : null}
    </View>
  );
}

export function Avatar({ uri, name, size = 44, ring }: { uri: string | null | undefined; name: string; size?: number; ring?: boolean }) {
  const { colors } = useTheme();
  const initials = name.split(/\s+/).map((p) => p[0]).slice(0, 2).join('').toUpperCase();
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: colors.surfaceAlt, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', borderWidth: ring ? 3 : 0, borderColor: colors.accentFill }}>
      {uri ? <Image source={{ uri }} style={{ width: size, height: size }} contentFit="cover" contentPosition="top" transition={200} accessibilityLabel={name} />
        : <T v="label" muted>{initials}</T>}
    </View>
  );
}

/** Pulsing placeholder; shapes are composed to match the final layout. */
export function Skeleton({ height = 16, width, radiusPx = radius.sm, style }: { height?: number; width?: DimensionValue; radiusPx?: number; style?: StyleProp<ViewStyle> }) {
  const { colors } = useTheme();
  const reduced = useReducedMotion();
  const o = useSharedValue(0.55);
  useEffect(() => {
    if (!reduced) o.value = withRepeat(withSequence(withTiming(1, { duration: 750 }), withTiming(0.55, { duration: 750 })), -1);
    return () => cancelAnimation(o);
  }, [o, reduced]);
  const a = useAnimatedStyle(() => ({ opacity: o.value }));
  return <Animated.View style={[{ height, width, borderRadius: radiusPx, backgroundColor: colors.skeleton }, a, style]} />;
}

export function SkeletonRows({ n = 8, height = 56 }: { n?: number; height?: number }) {
  return (
    <View style={{ gap: space.sm, padding: space.lg }} aria-hidden>
      {Array.from({ length: n }, (_, i) => <Skeleton key={i} height={height} radiusPx={radius.md} />)}
    </View>
  );
}

/** Mirrors the standings layout: carousel of cards, then the table rows. */
export function StandingsSkeleton() {
  return (
    <View style={{ padding: space.lg, gap: space.lg }} aria-hidden>
      <View style={{ flexDirection: 'row', gap: space.md }}>
        <Skeleton height={104} width={176} radiusPx={radius.lg} /><Skeleton height={104} width={176} radiusPx={radius.lg} />
      </View>
      <View style={{ gap: 2 }}>{Array.from({ length: 10 }, (_, i) => <Skeleton key={i} height={52} radiusPx={0} style={{ opacity: 1 - i * 0.07 }} />)}</View>
    </View>
  );
}

function StateIcon({ name }: { name: IconName }) {
  const { colors } = useTheme();
  return (
    <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
      <Icon name={name} size={28} color={colors.accent} />
    </View>
  );
}

export function ErrorState({ onRetry }: { onRetry: () => void }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <View style={styles.center}>
      <StateIcon name="alert" />
      <T v="heading">{t('common.loadError')}</T>
      <T muted style={{ textAlign: 'center' }}>{t('common.loadErrorHint')}</T>
      <PressableScale accessibilityRole="button" onPress={onRetry} style={[styles.button, { backgroundColor: colors.accentFill }]}>
        <T v="label" color={colors.onAccent}>{t('common.retry')}</T>
      </PressableScale>
    </View>
  );
}

export function EmptyState({ text, icon = 'ball' }: { text: string; icon?: IconName }) {
  return (
    <View style={styles.center}>
      <StateIcon name={icon} />
      <T muted style={{ textAlign: 'center' }}>{text}</T>
    </View>
  );
}

/** Silent unless the server is unreachable and a saved copy is shown. */
export function OfflineNotice({ offline }: { offline?: boolean }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  if (!offline) return null;
  return (
    <View style={{ alignSelf: 'center', flexDirection: 'row', gap: 6, alignItems: 'center', backgroundColor: colors.negativeBg, paddingHorizontal: 12, paddingVertical: 6, borderRadius: radius.pill, marginVertical: space.sm }}>
      <Icon name="alert" size={14} color={colors.negative} />
      <T v="caption" color={colors.negative}>{t('common.cachedData')}</T>
    </View>
  );
}

export function openLink(url: string) {
  Linking.openURL(url).catch(() => undefined);
}

export function Badge({ text, color, bg }: { text: string; color: string; bg: string }) {
  return (
    <View style={[styles.badge, { backgroundColor: bg }]}>
      <T v="tiny" color={color}>{text}</T>
    </View>
  );
}

export function Pill({ text, strong }: { text: string; strong?: boolean }) {
  const { colors } = useTheme();
  return (
    <View style={{ backgroundColor: strong ? colors.accentFill : colors.surfaceAlt, paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.pill, alignSelf: 'flex-start' }}>
      <T v="label" num color={strong ? colors.onAccent : colors.text}>{text}</T>
    </View>
  );
}

/** Small understated info chip (height, birth date...). */
export function InfoChip({ text }: { text: string }) {
  const { colors } = useTheme();
  return (
    <View style={{ borderColor: colors.border, borderWidth: 1, paddingHorizontal: 9, paddingVertical: 3, borderRadius: radius.pill }}>
      <T v="caption" muted num>{text}</T>
    </View>
  );
}

/** Large number with a caption, used for stats. `filled` paints it with the accent gradient. */
export function StatTile({ label, value, filled, big }: { label: string; value: string; filled?: boolean; big?: boolean }) {
  const { colors, scheme } = useTheme();
  const fg = filled ? colors.onAccent : colors.text;
  return (
    <View style={{ flex: 1, borderRadius: radius.lg, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth, borderColor: filled ? colors.accentFill : colors.border, backgroundColor: colors.surface }}>
      {filled ? <LinearGradient colors={[colors.accentFill, colors.accentFill]} start={{ x: 0, y: 1 }} end={{ x: 1, y: 0 }} style={StyleSheet.absoluteFill} /> : null}
      <View style={{ paddingVertical: big ? space.lg : space.md, alignItems: 'center', gap: 2 }}>
        <T v="numeral" num color={fg} style={{ fontSize: big ? 58 : 30, lineHeight: big ? 58 : 30 }}>{value}</T>
        <T v={big ? 'label' : 'tiny'} color={filled ? colors.onAccent : colors.textMuted}>{label}</T>
      </View>
    </View>
  );
}

export function IconButton({ name, label, onPress }: { name: IconName; label: string; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <PressableScale accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={6}
      style={{ width: touch, height: touch, borderRadius: touch / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border }}>
      <Icon name={name} size={22} color={colors.text} />
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  sectionHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: space.sm, paddingHorizontal: space.xs, minHeight: 28 },
  chip: { minHeight: touch - 4, paddingHorizontal: space.lg, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', borderWidth: StyleSheet.hairlineWidth },
  segmented: { flexDirection: 'row', borderRadius: radius.md, padding: 3 },
  indicator: { position: 'absolute', top: 3, bottom: 3, left: 3, borderRadius: radius.md - 3, borderWidth: StyleSheet.hairlineWidth },
  segment: { flex: 1, minHeight: touch - 6, alignItems: 'center', justifyContent: 'center', borderRadius: radius.md - 3 },
  center: { alignItems: 'center', justifyContent: 'center', padding: space.xxl, gap: space.md },
  button: { minHeight: touch, paddingHorizontal: space.xl, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  badge: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6, alignSelf: 'flex-start' },
});
