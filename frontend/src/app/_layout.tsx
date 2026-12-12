import '@/i18n';

import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient } from '@tanstack/react-query';
import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister';
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import { Archivo_400Regular, Archivo_500Medium, Archivo_600SemiBold, Archivo_700Bold } from '@expo-google-fonts/archivo';
import { MartianMono_400Regular, MartianMono_500Medium, MartianMono_600SemiBold } from '@expo-google-fonts/martian-mono';
import { Unbounded_500Medium, Unbounded_600SemiBold, Unbounded_700Bold, Unbounded_800ExtraBold } from '@expo-google-fonts/unbounded';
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
import { ChangeVeil } from '@/components/ChangeVeil';
import { UpdateBanner } from '@/components/UpdateBanner';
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
    Unbounded_500Medium, Unbounded_600SemiBold, Unbounded_700Bold, Unbounded_800ExtraBold,
    Archivo_400Regular, Archivo_500Medium, Archivo_600SemiBold, Archivo_700Bold,
    MartianMono_400Regular, MartianMono_500Medium, MartianMono_600SemiBold,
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
        headerStyle: { backgroundColor: 'transparent' }, headerTransparent: false, headerTintColor: colors.text, headerTitleStyle: { fontFamily: FACES.display['700'], fontSize: 16 },
        headerShadowVisible: false, contentStyle: { backgroundColor: 'transparent' }, headerBackTitle: t('common.close'),
        animation: 'ios_from_right', fullScreenGestureEnabled: true, headerRight: () => <SettingsButton />,
      }}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="team/[id]" options={{ title: '' }} />
        <Stack.Screen name="player/[id]" options={{ title: '' }} />
        <Stack.Screen name="match/[id]" options={{ title: '' }} />
        <Stack.Screen name="google" options={{ headerShown: false, animation: 'none' }} />
        <Stack.Screen name="settings" options={{ title: t('settings.title'), presentation: 'modal', headerRight: () => null }} />
      </Stack>
      <ChangeVeil />
      <UpdateBanner />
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
