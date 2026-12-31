import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { keepScores } from '@/lib/format';
import { tick } from '@/lib/haptics';
import { useTheme } from '@/theme';
import { GAME_ROW, ROW, SIDE, space, touch } from '@/theme/tokens';

import { Rise } from './motion';
import { T } from './ui';

/** The ball: the one orange mark of a page (your team, a live game, a day your team plays). */
export function Ball({ size = 9 }: { size?: number }) {
  const { colors } = useTheme();
  return <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: colors.accentFill }} />;
}

/** The last games as dots: a filled one for a win, a ring for a loss. */
export function FormDots({ form }: { form: ('W' | 'L')[] }) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  return (
    <View accessible accessibilityLabel={form.map((r) => t(r === 'W' ? 'common.win' : 'common.loss')).join(', ')} style={{ flexDirection: 'row', gap: 5, alignItems: 'center' }}>
      {form.map((r, i) => r === 'W'
        ? <View key={i} style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: colors.win }} />
        : <View key={i} style={{ width: 9, height: 9, borderRadius: 5, borderWidth: 2, borderColor: colors.loss }} />)}
    </View>
  );
}

/** A heading above a list: the same distance above and below on every page. */
export function Heading({ children }: { children: string }) {
  return <T v="title" accessibilityRole="header" style={{ paddingHorizontal: SIDE, marginTop: space.xl, marginBottom: space.sm }}>{children}</T>;
}

/** A result: only the letter is green or red, the score stays ink. */
export function ResultScore({ result, score, streak }: { result: 'W' | 'L'; score?: string; streak?: boolean }) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  return <T v="label" num>{<T v="label" color={result === 'W' ? colors.win : colors.loss}>{t(result === 'W' ? 'common.win' : 'common.loss')}</T>}{streak ? '' : ' '}{score && keepScores(score)}</T>;
}

export type RowProps = {
  left?: ReactNode; leftWidth?: number; badge?: ReactNode; name: string; small?: ReactNode; smallColor?: string;
  value?: ReactNode; valueKey?: string | number; mine?: boolean; tall?: boolean; i?: number; onPress?: () => void; label?: string;
};

/** One line of a list on the plain page: what it is at the left, who, and one number at the right (48 px; 52 for a game). The
 * first nine rows rise into place when the page opens (`i`); `valueKey` makes the number rise again when another one is chosen. */
export function Row({ left, leftWidth = 20, badge, name, small, smallColor, value, valueKey, mine, tall, i, onPress, label }: RowProps) {
  const body = (
    <>
      {left != null ? <View style={{ width: leftWidth, alignItems: 'flex-end' }}>{typeof left === 'string' || typeof left === 'number'
        ? <T v={mine ? 'label' : 'body'} num muted={!mine} style={{ textAlign: 'right' }}>{left}</T> : left}</View> : null}
      {badge}
      <View style={{ flex: 1, minWidth: 0, paddingVertical: 4 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <T v={mine ? 'label' : 'body'} numberOfLines={2} style={{ flexShrink: 1 }}>{name}</T>
          {mine ? <Ball /> : null}
        </View>
        {small ? (typeof small === 'string' ? <T v="caption" muted={!smallColor} color={smallColor}>{small}</T> : small) : null}
      </View>
      {value != null ? (() => {
        const v = typeof value === 'string' || typeof value === 'number' ? <T v="label" num style={{ textAlign: 'right' }}>{value}</T> : value;
        return valueKey == null ? v : <Rise id={valueKey} y={8} ms={240} at={0} step={12} i={i ?? 0}>{v}</Rise>;
      })() : null}
    </>
  );
  const style = { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: tall ? GAME_ROW : ROW, paddingHorizontal: SIDE } as const;
  const row = onPress
    ? <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => [style, { opacity: pressed ? 0.55 : 1 }]}>{body}</Pressable>
    : <View accessible accessibilityLabel={label} style={style}>{body}</View>;
  return i != null && i < 9 ? <Rise i={i}>{row}</Rise> : row;
}

/** A label and its answer on one line, in the same row rhythm (36 px inside a fold, 44 on its own). */
export function Pair({ label, value, color, small, dense }: { label: string; value: ReactNode; color?: string; small?: string; dense?: boolean }) {
  return (
    <View accessible style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: dense ? 36 : 44, paddingVertical: 4 }}>
      <T muted={dense} style={{ flexShrink: 1 }}>{label}</T>
      <View style={{ alignItems: 'flex-end', flexShrink: 1 }}>
        {typeof value === 'string' || typeof value === 'number' ? <T v="label" num color={color} style={{ textAlign: 'right' }}>{value}</T> : value}
        {small ? <T v="caption" muted>{small}</T> : null}
      </View>
    </View>
  );
}

/** One choice among several (a language, a theme): the chosen one carries the ball. */
export function Choice({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="radio" accessibilityState={{ selected }} onPress={() => { tick(); onPress(); }}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: touch, opacity: pressed ? 0.55 : 1 })}>
      <View style={{ width: 9 }}>{selected ? <Ball /> : null}</View>
      <T v={selected ? 'label' : 'body'}>{label}</T>
    </Pressable>
  );
}
