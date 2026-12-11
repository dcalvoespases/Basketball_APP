import { Tabs } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { Icon } from '@/components/Icon';
import { useTheme } from '@/theme';

export default function TabsLayout() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <Tabs screenOptions={{
      headerShown: false,
      tabBarActiveTintColor: colors.accent,
      tabBarInactiveTintColor: colors.textMuted,
      tabBarStyle: { backgroundColor: colors.surface, borderTopWidth: 0, minHeight: 60, boxShadow: '0px -6px 24px rgba(40,28,10,0.06)' },
      tabBarLabelStyle: { fontWeight: '600', fontSize: 11 },
      sceneStyle: { backgroundColor: colors.bg },
    }}>
      <Tabs.Screen name="index" options={{ title: t('tabs.standings'), tabBarIcon: ({ color }) => <Icon name="list" color={color} /> }} />
      <Tabs.Screen name="news" options={{ title: t('tabs.news'), tabBarIcon: ({ color }) => <Icon name="news" color={color} /> }} />
      <Tabs.Screen name="info" options={{ title: t('tabs.info'), tabBarIcon: ({ color }) => <Icon name="ball" color={color} /> }} />
    </Tabs>
  );
}
