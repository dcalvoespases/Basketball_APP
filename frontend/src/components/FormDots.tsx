import { View } from 'react-native';

import { useTheme } from '@/theme';

export function FormDots({ form, size = 8 }: { form: ('W' | 'L')[]; size?: number }) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: 'row', gap: 3 }} accessibilityLabel={form.join(' ')}>
      {form.map((r, i) => (
        <View key={i} style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: r === 'W' ? colors.positive : colors.negative }} />
      ))}
    </View>
  );
}
