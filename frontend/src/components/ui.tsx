import { Image } from 'expo-image';
import { useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, ScrollView, StyleSheet, Text, View, type DimensionValue, type StyleProp, type TextProps, type TextStyle, type ViewStyle } from 'react-native';
import Animated, { cancelAnimation, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withSequence, withTiming, Easing } from 'react-native-reanimated';

import { TODO_MARKER } from '@/api/types';
import { shortName } from '@/lib/format';
import { tick } from '@/lib/haptics';
import { usePrefs } from '@/state/prefs';
import { useTheme } from '@/theme';
import { FACES, radius, space, tabular, touch, type } from '@/theme/tokens';

import { Icon, type IconName } from './Icon';
import { PressableScale } from './motion';

type Variant = keyof typeof type;

/** Themed text. `num` sets figures in the mono face (tabular) unless the variant is a display one. */
export function T({ v = 'body', muted, color, num, style, ...rest }: TextProps & {
  v?: Variant; muted?: boolean; color?: string; num?: boolean;
}) {
  const { colors } = useTheme();
  const { face: baseFace, ...base } = type[v];
  const face = num && baseFace === 'sans' ? 'mono' : baseFace;
  const flat = StyleSheet.flatten([base, num && baseFace === 'sans' ? { fontSize: base.fontSize - 1, letterSpacing: -0.2 } : null, style]) as TextStyle;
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

/** Surface card with a hairline border. `hero` outlines it in orange; pass onPress to make it tappable. */
export function Card({ children, style, onPress, label, hero }: {
  children: ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void; label?: string; hero?: boolean; flat?: boolean;
}) {
  const { colors } = useTheme();
  const base: ViewStyle = {
    borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, padding: space.lg, overflow: 'hidden',
    backgroundColor: colors.surface, borderColor: hero ? colors.accentFill : colors.border,
  };
  if (!onPress) return <View style={[base, style]}>{children}</View>;
  return (
    <PressableScale accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={[base, style]}>
      {children}
    </PressableScale>
  );
}

/** Small header above a card: title on the left, optional subtitle and a control on the right. */
export function SectionHeader({ title, hint, right }: { title: string; hint?: string; right?: ReactNode }) {
  return (
    <View style={styles.sectionHead}>
      <View style={{ flex: 1, gap: 2 }}>
        <T v="title" accessibilityRole="header">{title}</T>
        {hint ? <T v="caption" muted>{hint}</T> : null}
      </View>
      {right}
    </View>
  );
}

/** A titled block. `first` drops the top gap when it opens the screen right under the header. */
export function Section({ title, hint, right, children, first }: { title: string; hint?: string; right?: ReactNode; children: ReactNode; first?: boolean }) {
  return (
    <View style={{ marginTop: first ? 0 : space.xl + space.xs }}>
      <SectionHeader title={title} hint={hint} right={right} />
      {children}
    </View>
  );
}

export function Chip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <PressableScale accessibilityRole="button" accessibilityState={{ selected: active }} hitSlop={{ top: 5, bottom: 5 }} onPress={() => { tick(); onPress(); }}
      style={[styles.chip, { backgroundColor: active ? colors.text : 'transparent', borderColor: active ? colors.text : colors.border }]}>
      <T v="caption" color={active ? colors.bg : colors.text}>{label}</T>
    </PressableScale>
  );
}

/** Quiet text tabs (the news feed filters): lower-case words, the active one in full colour with an orange dot. */
export function TextTabs<K extends string>({ options, value, onChange }: { options: { key: K; label: string }[]; value: K; onChange: (k: K) => void }) {
  const { colors } = useTheme();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} accessibilityRole="tablist" contentContainerStyle={{ gap: space.xs, paddingVertical: space.xs }}>
      {options.map((o) => {
        const active = o.key === value;
        return (
          <PressableScale key={o.key} accessibilityRole="tab" accessibilityState={{ selected: active }} scaleTo={0.95} hitSlop={{ top: 4, bottom: 4 }}
            onPress={() => { if (!active) { tick(); onChange(o.key); } }}
            style={{ minHeight: touch - 8, paddingHorizontal: space.sm, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            {active ? <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: colors.accentFill }} /> : null}
            <T v="label" color={active ? colors.text : colors.textMuted} style={{ textTransform: 'lowercase' }}>{o.label}</T>
          </PressableScale>
        );
      })}
    </ScrollView>
  );
}

/** Segmented control with a sliding indicator. */
export function Segmented<K extends string>({ options, value, onChange }: {
  options: { key: K; label: string }[]; value: K; onChange: (k: K) => void;
}) {
  const { colors } = useTheme();
  const reduced = useReducedMotion();
  const [width, setWidth] = useState(0);
  const index = Math.max(0, options.findIndex((o) => o.key === value));
  const cell = width ? (width - 6) / options.length : 0;
  const x = useSharedValue(0);
  useEffect(() => { x.value = reduced ? index * cell : withTiming(index * cell, { duration: 260, easing: Easing.out(Easing.exp) }); }, [index, cell, reduced, x]);
  const indicator = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  return (
    <View style={[styles.segmented, { backgroundColor: colors.surfaceAlt }]} accessibilityRole="tablist" onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {cell > 0 && (
        <Animated.View pointerEvents="none" style={[styles.indicator, { width: cell, backgroundColor: colors.segmentActive, borderColor: colors.border }, indicator]} />
      )}
      {options.map((o) => {
        const active = o.key === value;
        return (
          <PressableScale key={o.key} accessibilityRole="tab" accessibilityState={{ selected: active }} scaleTo={0.96}
            onPress={() => { if (!active) { tick(); onChange(o.key); } }} style={styles.segment}>
            <T v="label" color={active ? colors.text : colors.textMuted}>{o.label}</T>
          </PressableScale>
        );
      })}
    </View>
  );
}

export function TeamLogo({ uri, size = 32 }: { uri: string | null | undefined; size?: number }) {
  const { colors } = useTheme();
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: colors.logoPlate, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
      {uri ? <Image source={{ uri }} style={{ width: size * 0.74, height: size * 0.74 }} contentFit="contain" transition={150} aria-hidden /> : null}
    </View>
  );
}

export function Avatar({ uri, name, size = 44, ring }: { uri: string | null | undefined; name: string; size?: number; ring?: boolean }) {
  const { colors } = useTheme();
  const initials = name.split(/\s+/).map((p) => p[0]).slice(0, 2).join('').toUpperCase();
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: colors.surfaceAlt, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', borderWidth: ring ? 2 : 0, borderColor: colors.accentFill }}>
      {uri ? <Image source={{ uri }} style={{ width: size, height: size }} contentFit="cover" contentPosition="top" transition={200} accessibilityLabel={name} />
        : <T v="label" muted>{initials}</T>}
    </View>
  );
}

/** How a player is named in any list: photo, shirt number and name, on one line. */
export function PlayerTag({ name, number, photo, size = 26, bold, muted, full }: {
  name: string | null | undefined; number: string | null | undefined; photo: string | null | undefined;
  size?: number; bold?: boolean; muted?: boolean; full?: boolean;
}) {
  const shown = name ? (full ? name : shortName(name)) : '—';
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1 }}>
      <Avatar uri={photo} name={name ?? '?'} size={size} />
      {number ? <T v="tiny" num muted>{number}</T> : null}
      <T v="caption" numberOfLines={1} muted={muted} style={{ flexShrink: 1, fontSize: 12, fontWeight: bold ? '700' : '500' }}>{shown}</T>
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

/** Mirrors the standings layout: the gauge card, then the table rows. */
export function StandingsSkeleton() {
  return (
    <View style={{ padding: space.lg, gap: space.lg }} aria-hidden>
      <Skeleton height={44} radiusPx={radius.md} />
      <View style={{ gap: 2 }}>{Array.from({ length: 10 }, (_, i) => <Skeleton key={i} height={52} radiusPx={radius.sm} style={{ opacity: 1 - i * 0.07 }} />)}</View>
    </View>
  );
}

function StateIcon({ name }: { name: IconName }) {
  const { colors } = useTheme();
  return (
    <View style={{ width: 56, height: 56, borderRadius: 28, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' }}>
      <Icon name={name} size={24} color={colors.accent} />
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

/** "H"/"A" (localized) in the home or away colour, used wherever a game is marked as home or away. */
/** A team's name with a filled star after it when it is the favourite team; the same everywhere a team is named. */
export function TeamName({ team, v = 'label', lines = 1, center, muted, style }: {
  team: { id: number; name: string; short_name?: string | null } | null | undefined;
  v?: Variant; lines?: number; center?: boolean; muted?: boolean; style?: StyleProp<TextStyle>;
}) {
  const { prefs } = usePrefs();
  const { colors } = useTheme();
  const fav = !!team && team.id === prefs.favoriteTeamId;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, flexShrink: 1, justifyContent: center ? 'center' : undefined }}>
      <T v={v} numberOfLines={lines} muted={muted} style={[{ flexShrink: 1 }, center && { textAlign: 'center' }, style]}>{team?.short_name || team?.name || '—'}</T>
      {fav ? <Icon name="star" size={v === 'heading' ? 15 : 12} color={colors.accentFill} filled /> : null}
    </View>
  );
}

export function HomeAway({ home, label }: { home: boolean; label?: boolean }) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  // `label`: the whole word (Home / Away) where there is room, the single letter in tight rows
  return <Badge text={t(label ? (home ? 'common.home' : 'common.away') : (home ? 'common.homeShort' : 'common.awayShort'))} color={home ? colors.home : colors.away} bg={home ? colors.homeBg : colors.awayBg} />;
}

/** "W"/"L" (localized) in a rounded square: solid green for a win, a soft red tint for a loss. */
export function ResultBadge({ result, size = 26 }: { result: 'W' | 'L'; size?: number }) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const win = result === 'W';
  return (
    <View style={{ width: size, height: size, borderRadius: 8, backgroundColor: win ? colors.win : colors.lossBg, alignItems: 'center', justifyContent: 'center' }}>
      <T v="label" color={win ? colors.onWin : colors.loss}>{t(win ? 'common.win' : 'common.loss')}</T>
    </View>
  );
}

export function Badge({ text, color, bg }: { text: string; color: string; bg: string }) {
  return (
    <View style={[styles.badge, { backgroundColor: bg }]}>
      <T v="tiny" color={color}>{text}</T>
    </View>
  );
}

/** Pulsing orange dot plus "LIVE" (static when the system asks for reduced motion). */
export function LiveDot({ label }: { label?: string }) {
  const { colors } = useTheme();
  const reduced = useReducedMotion();
  const o = useSharedValue(1);
  useEffect(() => {
    if (!reduced) o.value = withRepeat(withSequence(withTiming(0.25, { duration: 700 }), withTiming(1, { duration: 700 })), -1);
    return () => cancelAnimation(o);
  }, [o, reduced]);
  const a = useAnimatedStyle(() => ({ opacity: o.value }));
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
      <Animated.View style={[{ width: 7, height: 7, borderRadius: 4, backgroundColor: colors.live }, a]} />
      {label ? <T v="tiny" color={colors.live}>{label}</T> : null}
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

/** Number with a caption in a small tile, like the stat tiles under each chart. */
export function StatTile({ label, value, accent, color }: { label: string; value: string; accent?: boolean; color?: string }) {
  const { colors } = useTheme();
  return (
    <View style={{ flex: 1, minWidth: 88, borderRadius: radius.md, backgroundColor: colors.surfaceAlt, paddingVertical: space.sm + 2, paddingHorizontal: space.md, gap: 2 }}>
      <T v="tiny" muted>{label}</T>
      <T v="heading" num color={color ?? (accent ? colors.accent : colors.text)}>{value}</T>
    </View>
  );
}

export function IconButton({ name, label, onPress }: { name: IconName; label: string; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <PressableScale accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={6}
      style={{ width: touch, height: touch, borderRadius: touch / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border }}>
      <Icon name={name} size={20} color={colors.text} />
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  sectionHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: space.md, paddingHorizontal: space.xs, minHeight: 28, gap: space.md },
  chip: { minHeight: 34, paddingHorizontal: space.md, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', borderWidth: StyleSheet.hairlineWidth },
  segmented: { flexDirection: 'row', borderRadius: radius.pill, padding: 3 },
  indicator: { position: 'absolute', top: 3, bottom: 3, left: 3, borderRadius: radius.pill, borderWidth: StyleSheet.hairlineWidth },
  segment: { flex: 1, minHeight: touch - 6, alignItems: 'center', justifyContent: 'center', borderRadius: radius.pill },
  center: { alignItems: 'center', justifyContent: 'center', padding: space.xxl, gap: space.md },
  button: { minHeight: touch, paddingHorizontal: space.xl, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  badge: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6 }, // centred by its row or column
});
