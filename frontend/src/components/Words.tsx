import { Pressable, ScrollView } from 'react-native';

import { tick } from '@/lib/haptics';
import { useTheme } from '@/theme';
import { SIDE, touch } from '@/theme/tokens';

import { T } from './ui';

/** Words that change what is shown below them, in a row that scrolls sideways: the chosen one in full ink and a heavier weight, the
 * others quiet. `big` is for the words that are the page's title. The first word starts at the page's side
 * margin: inside something that already has that margin, take it back with `marginHorizontal: -SIDE`. `say` is what a screen reader
 * reads for a short label (PTS: Points). */
export function Words<K extends string | number>({ options, value, onChange, big }: {
  options: { key: K; label: string; say?: string }[]; value: K; onChange: (k: K) => void; big?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} accessibilityRole="tablist" style={{ flexGrow: 0 }}
      contentContainerStyle={{ paddingHorizontal: SIDE - 8 }} keyboardShouldPersistTaps="handled">
      {options.map((o) => {
        const on = o.key === value;
        return (
          <Pressable key={String(o.key)} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={o.say}
            onPress={() => { if (!on) { tick(); onChange(o.key); } }}
            style={({ pressed }) => ({ minHeight: touch, minWidth: touch, paddingHorizontal: 8, justifyContent: 'center', opacity: pressed ? 0.55 : 1 })}>
            <T v={big ? 'words' : on ? 'label' : 'body'} numberOfLines={1} color={on ? colors.text : colors.textMuted}>{o.label}</T>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}
