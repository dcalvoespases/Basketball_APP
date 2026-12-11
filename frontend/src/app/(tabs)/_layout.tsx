import { Tabs } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { Icon } from '@/components/Icon';
import { useTheme } from '@/theme';
import { elevation, radius } from '@/theme/tokens';

export default function TabsLayout() {
  const { t } = useTranslation();
  const { colors, scheme } = useTheme();
  return (
    <Tabs screenOptions={{
      headerShown: false,
      tabBarActiveTintColor: colors.accent,
      tabBarInactiveTintColor: colors.textMuted,
      tabBarStyle: { position: 'absolute', left: 20, right: 20, bottom: 14, height: 64, borderRadius: radius.pill, backgroundColor: colors.surface, borderTopWidth: 0, paddingBottom: 0, paddingTop: 0, maxWidth: 560, alignSelf: 'center', boxShadow: elevation.raised, borderWidth: scheme === 'dark' ? 1 : 0, borderColor: colors.border },
      tabBarLabelStyle: { fontWeight: '600', fontSize: 10, letterSpacing: 0.3, marginBottom: 8 }, tabBarIconStyle: { marginTop: 8 },
      sceneStyle: { backgroundColor: colors.bg },
    }}>
      <Tabs.Screen name="index" options={{ title: t('tabs.standings'), tabBarIcon: ({ color }) => <Icon name="list" color={color} /> }} />
      <Tabs.Screen name="news" options={{ title: t('tabs.news'), tabBarIcon: ({ color }) => <Icon name="news" color={color} /> }} />
      <Tabs.Screen name="info" options={{ title: t('tabs.info'), tabBarIcon: ({ color }) => <Icon name="ball" color={color} /> }} />
    </Tabs>
  );
}
