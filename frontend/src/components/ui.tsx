import { Image, type ImageProps } from 'expo-image';
import { useTranslation } from 'react-i18next';
import { PixelRatio, StyleSheet, Text, View, type DimensionValue, type StyleProp, type TextProps, type TextStyle, type ViewStyle } from 'react-native';

import { TODO_MARKER } from '@/api/types';
import { keepScores } from '@/lib/format';
import { usePrefs } from '@/state/prefs';
import { useTheme } from '@/theme';
import { FACES, radius, SIDE, space, tabular, touch, type } from '@/theme/tokens';

import { Icon, type IconName } from './Icon';
import { PressableScale } from './motion';

type Variant = keyof typeof type;

/** Themed text. `num` turns on tabular figures, so numbers line up down a column. A score in it never breaks over two lines. */
export function T({ v = 'body', muted, color, num, style, children, ...rest }: TextProps & {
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
  return <Text maxFontSizeMultiplier={1.3} {...rest} style={[flat, { fontFamily: table[String(pick)], fontWeight: undefined, color: color ?? (muted ? colors.textMuted : colors.text) }, num && tabular]}>{typeof children === 'string' ? keepScores(children) : children}</Text>;
}

/** Renders backend text, or the "TO DO: SEARCH INFORMATION" marker muted and italic. */
export function Backend({ value, v = 'body', style }: { value: string | number | null | undefined; v?: Variant; style?: StyleProp<TextStyle> }) {
  if (value === TODO_MARKER) return <T v={v} muted style={[{ fontStyle: 'italic' }, style]}>{TODO_MARKER}</T>;
  return <T v={v} style={style}>{value == null ? '–' : String(value)}</T>;
}

/** A small round picture's image, without jagged edges. Android shrinks a PNG by keeping one pixel out of every several, so the image
 * is asked for at twice its size and halved on the screen, where each pixel is the average of four. */
function Picture({ uri, size, ...rest }: { uri: string; size: number } & Omit<ImageProps, 'source' | 'style'>) {
  const px = PixelRatio.roundToNearestPixel(size);
  return (
    <View style={{ width: px, height: px }}>
      <Image source={{ uri }} recyclingKey={uri} {...rest} style={{ position: 'absolute', left: 0, top: 0, width: px * 2, height: px * 2, transformOrigin: 'top left', transform: [{ scale: 0.5 }] }} />
    </View>
  );
}

export function TeamLogo({ uri, size = 32 }: { uri: string | null | undefined; size?: number }) {
  const { colors } = useTheme();
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: colors.logoPlate, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
      {uri ? <Picture uri={uri} size={size * 0.74} contentFit="contain" transition={150} aria-hidden /> : null}
    </View>
  );
}

export function Avatar({ uri, name, size = 44, ring }: { uri: string | null | undefined; name: string; size?: number; ring?: boolean }) {
  const { colors } = useTheme();
  const initials = name.split(/\s+/).map((p) => p[0]).slice(0, 2).join('').toUpperCase();
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: colors.soft, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', borderWidth: ring ? 2 : StyleSheet.hairlineWidth, borderColor: ring ? colors.accentFill : colors.line }}>
      {uri ? <Picture uri={uri} size={size} contentFit="cover" contentPosition="top" transition={200} accessibilityLabel={name} />
        : <T v="label" muted>{initials}</T>}
    </View>
  );
}

/** A placeholder block: a still soft shape, nothing pulses. */
export function Skeleton({ height = 16, width, radiusPx = radius.md, style }: { height?: number; width?: DimensionValue; radiusPx?: number; style?: StyleProp<ViewStyle> }) {
  const { colors } = useTheme();
  return <View style={[{ height, width, borderRadius: radiusPx, backgroundColor: colors.skeleton }, style]} />;
}

/** Rows still to come: a round mark and a bar on each, in the rhythm of the real list. */
export function SkeletonRows({ n = 8, height = 48 }: { n?: number; height?: number }) {
  return (
    <View style={{ paddingHorizontal: SIDE }} aria-hidden>
      {Array.from({ length: n }, (_, i) => (
        <View key={i} style={{ height, flexDirection: 'row', alignItems: 'center', gap: space.md, opacity: 1 - i * 0.08 }}>
          <Skeleton height={28} width={28} radiusPx={14} />
          <Skeleton height={14} width={`${48 + ((i * 17) % 30)}%`} />
        </View>
      ))}
    </View>
  );
}

export function ErrorState({ onRetry }: { onRetry: () => void }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <View style={styles.center}>
      <T v="title" style={{ textAlign: 'center' }}>{t('common.loadError')}</T>
      <T muted style={{ textAlign: 'center' }}>{t('common.loadErrorHint')}</T>
      <PressableScale accessibilityRole="button" onPress={onRetry} style={[styles.button, { backgroundColor: colors.soft }]}>
        <T v="label">{t('common.retry')}</T>
      </PressableScale>
    </View>
  );
}

export function EmptyState({ text }: { text: string; icon?: IconName }) {
  return (
    <View style={styles.center}>
      <T muted style={{ textAlign: 'center' }}>{text}</T>
    </View>
  );
}

/** Silent unless the server is unreachable and a saved copy is shown. */
export function OfflineNotice({ offline }: { offline?: boolean }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  if (!offline) return null;
  return <T v="caption" color={colors.loss} style={{ textAlign: 'center', paddingVertical: space.md }}>{t('common.cachedData')}</T>;
}

/** A team's name with a star after it when it is the favourite team; the same everywhere a team is named. */
export function TeamName({ team, v = 'label', lines = 1, center, muted, style }: {
  team: { id: number; name: string; short_name?: string | null } | null | undefined;
  v?: Variant; lines?: number; center?: boolean; muted?: boolean; style?: StyleProp<TextStyle>;
}) {
  const { prefs } = usePrefs();
  const { colors } = useTheme();
  const fav = !!team && team.id === prefs.favoriteTeamId;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, flexShrink: 1, justifyContent: center ? 'center' : undefined }}>
      <T v={v} numberOfLines={lines} muted={muted} style={[{ flexShrink: 1 }, center && { textAlign: 'center' }, style]}>{team?.short_name || team?.name || '–'}</T>
      {fav ? <Icon name="star" size={13} color={colors.accentFill} filled /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center', paddingVertical: space.xxl, paddingHorizontal: SIDE, gap: space.md },
  button: { minHeight: touch, paddingHorizontal: space.xl, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
});
