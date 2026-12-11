import { Tabs } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { Icon } from '@/components/Icon';
import { useTheme } from '@/theme';
import { elevation, FACES, radius } from '@/theme/tokens';

export default function TabsLayout() {
  const { t } = useTranslation();
  const { colors, scheme } = useTheme();
  return (
    <Tabs screenOptions={{
      headerShown: false, tabBarLabelPosition: 'below-icon',
      tabBarActiveTintColor: colors.accent,
      tabBarInactiveTintColor: colors.textMuted,
      tabBarStyle: { position: 'absolute', left: 0, right: 0, marginHorizontal: 'auto', width: '90%', bottom: 14, height: 64, borderRadius: radius.pill, backgroundColor: colors.surface, borderTopWidth: 0, paddingBottom: 0, paddingTop: 0, maxWidth: 520, boxShadow: elevation.raised, borderWidth: scheme === 'dark' ? 1 : 0, borderColor: colors.border },
      tabBarLabelStyle: { fontFamily: FACES.sans['600'], fontSize: 11, marginBottom: 8 }, tabBarIconStyle: { marginTop: 8 },
      sceneStyle: { backgroundColor: 'transparent' },
    }}>
      <Tabs.Screen name="index" options={{ title: t('tabs.standings'), tabBarIcon: ({ color }) => <Icon name="list" color={color} /> }} />
      <Tabs.Screen name="news" options={{ title: t('tabs.news'), tabBarIcon: ({ color }) => <Icon name="news" color={color} /> }} />
      <Tabs.Screen name="info" options={{ title: t('tabs.info'), tabBarIcon: ({ color }) => <Icon name="ball" color={color} /> }} />
    </Tabs>
  );
}
