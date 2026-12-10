import { useCallback, useState, type ReactNode } from 'react';
import { RefreshControl, ScrollView, View, type RefreshControlProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '@/theme';
import { maxContentWidth, space } from '@/theme/tokens';

import { SettingsButton } from './SettingsButton';
import { T } from './ui';

/** Pull-to-refresh control that shows the spinner only for user-triggered refreshes. */
export function useRefresh(refetchers: (() => Promise<unknown>)[]): RefreshControlProps {
  const { colors } = useTheme();
  const [refreshing, setRefreshing] = useState(false);
  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try { await Promise.allSettled(refetchers.map((r) => r())); } finally { setRefreshing(false); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refetchers.length]);
  return { refreshing, onRefresh, tintColor: colors.accent, colors: [colors.accent] };
}

/** Title bar used by the three tab screens (they have no native header). */
export function TabHeader({ title }: { title: string }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={{ paddingTop: insets.top + space.sm, paddingBottom: space.xs }}>
      <View style={{ width: '100%', maxWidth: maxContentWidth, alignSelf: 'center', paddingLeft: space.lg, paddingRight: space.sm, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <T v="display" accessibilityRole="header">{title}</T>
        <SettingsButton />
      </View>
    </View>
  );
}

export function Page({ children, refresh }: { children: ReactNode; refresh?: RefreshControlProps }) {
  const { colors } = useTheme();
  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.bg }} refreshControl={refresh ? <RefreshControl {...refresh} /> : undefined}
      contentContainerStyle={{ padding: space.lg, paddingBottom: space.xxl * 2, width: '100%', maxWidth: maxContentWidth, alignSelf: 'center' }} keyboardShouldPersistTaps="handled">
      {children}
    </ScrollView>
  );
}
