import { Tabs } from 'expo-router';
import type { BottomTabBarProps } from 'expo-router/tabs';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, type IconName } from '@/components/Icon';
import { PressableScale } from '@/components/motion';
import { T } from '@/components/ui';
import { tick } from '@/lib/haptics';
import { useTheme } from '@/theme';
import { elevation, radius, touch } from '@/theme/tokens';

const ICONS: Record<string, IconName> = { index: 'bars', today: 'pulse', calendar: 'calendar', news: 'news' };

/** Floating black pill (in both themes) with the active tab lit in orange, like a scoreboard. */
function TabBar({ state, descriptors, emitter, navigateToTab }: BottomTabBarProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const dim = '#8A8A85'; // inactive labels on the always-dark bar
  return (
    <View pointerEvents="box-none" style={[styles.wrap, { bottom: Math.max(insets.bottom, 10) + 4 }]}>
      <View style={[styles.bar, { backgroundColor: colors.surfaceRaised, boxShadow: elevation.raised, borderColor: 'rgba(255,255,255,0.1)' }]} accessibilityRole="tablist">
        {state.routes.map((route, i) => {
          const focused = state.index === i;
          const label = descriptors[route.key].options.title ?? route.name;
          return (
            <PressableScale key={route.key} accessibilityRole="tab" accessibilityState={{ selected: focused }} accessibilityLabel={label} scaleTo={0.92}
              onPress={() => {
                const e = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
                if (!focused && !e.defaultPrevented) { tick(); navigateToTab(route.key); }
              }}
              style={[styles.tab, focused && { backgroundColor: 'rgba(255,255,255,0.14)' }]}>
              <Icon name={ICONS[route.name] ?? 'ball'} size={20} color={focused ? colors.accentFill : dim} />
              <T v="tiny" color={focused ? '#F5F5F2' : dim} numberOfLines={1}>{label}</T>
            </PressableScale>
          );
        })}
      </View>
    </View>
  );
}

export default function TabsLayout() {
  const { t } = useTranslation();
  return (
    <Tabs tabBar={(p) => <TabBar {...p} />} screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: 'transparent' } }}>
      <Tabs.Screen name="index" options={{ title: t('tabs.standings') }} />
      <Tabs.Screen name="today" options={{ title: t('tabs.today') }} />
      <Tabs.Screen name="calendar" options={{ title: t('tabs.calendar') }} />
      <Tabs.Screen name="news" options={{ title: t('tabs.news') }} />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  bar: { flexDirection: 'row', width: '92%', maxWidth: 480, padding: 6, gap: 4, borderRadius: radius.pill, borderWidth: StyleSheet.hairlineWidth },
  tab: { flex: 1, minHeight: touch + 8, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', gap: 3 },
});
