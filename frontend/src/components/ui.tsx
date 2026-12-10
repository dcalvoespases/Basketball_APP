import { Image } from 'expo-image';
import { useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Animated, Linking, Platform, Pressable, StyleSheet, Text, View, type StyleProp, type TextProps, type TextStyle, type ViewStyle,
} from 'react-native';

import { TODO_MARKER } from '@/api/types';
import { useTheme } from '@/theme';
import { radius, space, tabular, touch, type } from '@/theme/tokens';

type Variant = keyof typeof type;

export function T({ v = 'body', muted, color, num, style, ...rest }: TextProps & {
  v?: Variant; muted?: boolean; color?: string; num?: boolean;
}) {
  const { colors } = useTheme();
  return <Text {...rest} style={[type[v] as TextStyle, { color: color ?? (muted ? colors.textMuted : colors.text) }, num && tabular, style]} />;
}

/** Renders backend text, or the "TO DO: SEARCH INFORMATION" marker muted and italic. */
export function Backend({ value, v = 'body', style }: { value: string | number | null | undefined; v?: Variant; style?: StyleProp<TextStyle> }) {
  if (value === TODO_MARKER) return <T v={v} muted style={[{ fontStyle: 'italic' }, style]}>{TODO_MARKER}</T>;
  return <T v={v} style={style}>{value == null ? '—' : String(value)}</T>;
}

export function Card({ children, style, onPress, label }: {
  children: ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void; label?: string;
}) {
  const { colors } = useTheme();
  const base = [styles.card, { backgroundColor: colors.surface, borderColor: colors.border }, style];
  if (!onPress) return <View style={base}>{children}</View>;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress}
      style={({ pressed }) => [...base, pressed && { opacity: 0.75 }]}>
      {children}
    </Pressable>
  );
}

export function Section({ title, right, children }: { title: string; right?: ReactNode; children: ReactNode }) {
  return (
    <View style={{ marginTop: space.lg }}>
      <View style={styles.sectionHead}>
        <T v="heading" accessibilityRole="header">{title}</T>
        {right}
      </View>
      {children}
    </View>
  );
}

export function Chip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected: active }} onPress={onPress}
      style={[styles.chip, { backgroundColor: active ? colors.accent : colors.surfaceAlt }]}>
      <T v="label" color={active ? colors.onAccent : colors.text}>{label}</T>
    </Pressable>
  );
}

export function Segmented<K extends string>({ options, value, onChange }: {
  options: { key: K; label: string }[]; value: K; onChange: (k: K) => void;
}) {
  const { colors } = useTheme();
  return (
    <View style={[styles.segmented, { backgroundColor: colors.surfaceAlt }]} accessibilityRole="tablist">
      {options.map((o) => {
        const active = o.key === value;
        return (
          <Pressable key={o.key} accessibilityRole="tab" accessibilityState={{ selected: active }} onPress={() => onChange(o.key)}
            style={[styles.segment, active && { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: StyleSheet.hairlineWidth }]}>
            <T v="label" color={active ? colors.accent : colors.textMuted}>{o.label}</T>
          </Pressable>
        );
      })}
    </View>
  );
}

export function TeamLogo({ uri, size = 32 }: { uri: string | null | undefined; size?: number }) {
  const { colors } = useTheme();
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: colors.logoPlate, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
      {uri ? <Image source={{ uri }} style={{ width: size * 0.78, height: size * 0.78 }} contentFit="contain" transition={150} aria-hidden /> : null}
    </View>
  );
}

export function Avatar({ uri, name, size = 44 }: { uri: string | null | undefined; name: string; size?: number }) {
  const { colors } = useTheme();
  const initials = name.split(/\s+/).map((p) => p[0]).slice(0, 2).join('').toUpperCase();
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: colors.surfaceAlt, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
      {uri ? <Image source={{ uri }} style={{ width: size, height: size }} contentFit="cover" contentPosition="top" transition={150} accessibilityLabel={name} />
        : <T v="label" muted>{initials}</T>}
    </View>
  );
}

export function Skeleton({ height = 16, width, style }: { height?: number; width?: number | `${number}%`; style?: StyleProp<ViewStyle> }) {
  const { colors } = useTheme();
  const [opacity] = useState(() => new Animated.Value(0.5));
  useEffect(() => {
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(opacity, { toValue: 1, duration: 700, useNativeDriver: Platform.OS !== 'web' }),
      Animated.timing(opacity, { toValue: 0.5, duration: 700, useNativeDriver: Platform.OS !== 'web' }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [opacity]);
  return <Animated.View style={[{ height, width, borderRadius: radius.sm, backgroundColor: colors.skeleton, opacity }, style]} />;
}

export function SkeletonRows({ n = 8, height = 56 }: { n?: number; height?: number }) {
  return (
    <View style={{ gap: space.sm, padding: space.lg }} aria-hidden>
      {Array.from({ length: n }, (_, i) => <Skeleton key={i} height={height} />)}
    </View>
  );
}

export function ErrorState({ onRetry }: { onRetry: () => void }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <View style={styles.center}>
      <T v="heading">{t('common.loadError')}</T>
      <T muted style={{ textAlign: 'center' }}>{t('common.loadErrorHint')}</T>
      <Pressable accessibilityRole="button" onPress={onRetry} style={[styles.button, { backgroundColor: colors.accent }]}>
        <T v="label" color={colors.onAccent}>{t('common.retry')}</T>
      </Pressable>
    </View>
  );
}

export function EmptyState({ text }: { text: string }) {
  return <View style={styles.center}><T muted style={{ textAlign: 'center' }}>{text}</T></View>;
}

/** Silent unless the server is unreachable and a saved copy is shown. */
export function OfflineNotice({ offline }: { offline?: boolean }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  if (!offline) return null;
  return <T v="caption" color={colors.negative} style={{ textAlign: 'center', paddingVertical: space.sm }}>{t('common.cachedData')}</T>;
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

export function Pill({ text, tone, strong }: { text: string; tone?: string; strong?: boolean }) {
  const { colors } = useTheme();
  return (
    <View style={{ backgroundColor: strong ? colors.accent : colors.surfaceAlt, paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.pill, alignSelf: 'flex-start' }}>
      <T v="label" num color={tone ?? (strong ? colors.onAccent : colors.text)}>{text}</T>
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

const styles = StyleSheet.create({
  card: { borderRadius: radius.md, borderWidth: StyleSheet.hairlineWidth, padding: space.md },
  sectionHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: space.sm, paddingHorizontal: space.xs },
  chip: { minHeight: touch - 4, paddingHorizontal: space.lg, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  segmented: { flexDirection: 'row', borderRadius: radius.md, padding: 3 },
  segment: { flex: 1, minHeight: touch - 6, alignItems: 'center', justifyContent: 'center', borderRadius: radius.md - 3 },
  center: { alignItems: 'center', justifyContent: 'center', padding: space.xxl, gap: space.md },
  button: { minHeight: touch, paddingHorizontal: space.xl, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  badge: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6, alignSelf: 'flex-start' },
});
