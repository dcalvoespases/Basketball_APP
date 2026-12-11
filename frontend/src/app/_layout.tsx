import '@/i18n';

import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient } from '@tanstack/react-query';
import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister';
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import {
  BigShouldersDisplay_500Medium, BigShouldersDisplay_600SemiBold, BigShouldersDisplay_700Bold, BigShouldersDisplay_800ExtraBold,
} from '@expo-google-fonts/big-shoulders-display';
import { InstrumentSans_400Regular, InstrumentSans_500Medium, InstrumentSans_600SemiBold, InstrumentSans_700Bold } from '@expo-google-fonts/instrument-sans';
import { useFonts } from 'expo-font';
import { DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { installNotificationHandler } from '@/lib/push';
import { SettingsButton } from '@/components/SettingsButton';
import { PrefsProvider } from '@/state/prefs';
import { useTheme } from '@/theme';
import { Backdrop } from '@/components/Backdrop';
import { FACES } from '@/theme/tokens';

SplashScreen.preventAutoHideAsync();
installNotificationHandler();

const navTheme = { ...DefaultTheme, colors: { ...DefaultTheme.colors, background: 'transparent', card: 'transparent' } }; // lets the Backdrop show through every screen
const DAY = 24 * 60 * 60 * 1000;
const queryClient = new QueryClient({
  defaultOptions: { queries: { gcTime: DAY, retry: 1, staleTime: 60_000 } },
});
const persister = createAsyncStoragePersister({ storage: AsyncStorage, throttleTime: 2000, key: 'rq-cache.v1' });

function Shell() {
  const { colors, scheme } = useTheme();
  const { t } = useTranslation();
  const [fontsReady, fontError] = useFonts({
    BigShouldersDisplay_500Medium, BigShouldersDisplay_600SemiBold, BigShouldersDisplay_700Bold, BigShouldersDisplay_800ExtraBold,
    InstrumentSans_400Regular, InstrumentSans_500Medium, InstrumentSans_600SemiBold, InstrumentSans_700Bold,
  });
  const ready = fontsReady || !!fontError; // on a font error the system font is used instead of blocking the app
  useEffect(() => { if (ready) SplashScreen.hideAsync(); }, [ready]);
  if (!ready) return null;
  return (
    <ThemeProvider value={navTheme}>
    <View style={{ flex: 1 }}>
      <Backdrop />
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      <Stack screenOptions={{
        headerStyle: { backgroundColor: 'transparent' }, headerTransparent: false, headerTintColor: colors.text, headerTitleStyle: { fontFamily: FACES.display['700'], fontSize: 22 },
        headerShadowVisible: false, contentStyle: { backgroundColor: 'transparent' }, headerBackTitle: t('common.close'),
        animation: 'slide_from_right', headerRight: () => <SettingsButton />,
      }}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="team/[id]" options={{ title: '' }} />
        <Stack.Screen name="player/[id]" options={{ title: '' }} />
        <Stack.Screen name="settings" options={{ title: t('settings.title'), presentation: 'modal', headerRight: () => null }} />
      </Stack>
    </View>
    </ThemeProvider>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <PrefsProvider>
        <PersistQueryClientProvider client={queryClient} persistOptions={{
          persister, maxAge: DAY,
          // Player pages carry every shot; keep them out of the (small) web storage quota.
          dehydrateOptions: { shouldDehydrateQuery: (q) => q.state.status === 'success' && q.queryKey[0] !== 'player' },
        }}>
          <Shell />
        </PersistQueryClientProvider>
      </PrefsProvider>
    </SafeAreaProvider>
  );
}
