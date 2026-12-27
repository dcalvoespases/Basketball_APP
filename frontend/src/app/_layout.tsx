import '@/i18n';

import AsyncStorage from '@react-native-async-storage/async-storage';
import { focusManager, QueryClient } from '@tanstack/react-query';
import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister';
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
// one import per weight: the package index would bundle all 18-20 weights of each family
import { Archivo_400Regular } from '@expo-google-fonts/archivo/400Regular';
import { Archivo_500Medium } from '@expo-google-fonts/archivo/500Medium';
import { Archivo_600SemiBold } from '@expo-google-fonts/archivo/600SemiBold';
import { Archivo_700Bold } from '@expo-google-fonts/archivo/700Bold';
import { MartianMono_400Regular } from '@expo-google-fonts/martian-mono/400Regular';
import { MartianMono_500Medium } from '@expo-google-fonts/martian-mono/500Medium';
import { MartianMono_600SemiBold } from '@expo-google-fonts/martian-mono/600SemiBold';
import { Unbounded_700Bold } from '@expo-google-fonts/unbounded/700Bold';
import { Unbounded_800ExtraBold } from '@expo-google-fonts/unbounded/800ExtraBold';
import { useFonts } from 'expo-font';
import { DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { AppState, Platform, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { useLiveFeed } from '@/api/hooks';
import { installNotificationHandler } from '@/lib/push';
import { PrefsProvider } from '@/state/prefs';
import { registerWidgetRefresh, useWidgetSync } from '@/widgets/sync';
import { useTheme } from '@/theme';
import { Backdrop } from '@/components/Backdrop';
import { ChangeVeil } from '@/components/ChangeVeil';
import { UpdateBanner } from '@/components/UpdateBanner';
import { FACES } from '@/theme/tokens';

// A tap on the widget can start the app straight at a match: keep the tabs underneath so Back leads into the app.
export const unstable_settings = { anchor: '(tabs)' };

SplashScreen.preventAutoHideAsync();
installNotificationHandler();

const navTheme = { ...DefaultTheme, colors: { ...DefaultTheme.colors, background: 'transparent', card: 'transparent' } }; // lets the Backdrop show through every screen
const DAY = 24 * 60 * 60 * 1000;
const queryClient = new QueryClient({
  defaultOptions: { queries: { gcTime: DAY, retry: 1, staleTime: 60_000 } },
});
// On a phone, polling (live scores, events, news) stops while the app is in the background and stale data
// refreshes on return; the browser already does this through page visibility.
if (Platform.OS !== 'web') {
  focusManager.setEventListener((setFocused) => {
    const sub = AppState.addEventListener('change', (s) => setFocused(s === 'active'));
    return () => sub.remove();
  });
}
const persister = createAsyncStoragePersister({ storage: AsyncStorage, throttleTime: 2000, key: 'rq-cache.v1' });

function Shell() {
  useLiveFeed();
  useWidgetSync();
  useEffect(() => { registerWidgetRefresh().catch(() => undefined); }, []);
  const { colors, scheme } = useTheme();
  const { t } = useTranslation();
  const [fontsReady, fontError] = useFonts({
    Unbounded_700Bold, Unbounded_800ExtraBold,
    Archivo_400Regular, Archivo_500Medium, Archivo_600SemiBold, Archivo_700Bold,
    MartianMono_400Regular, MartianMono_500Medium, MartianMono_600SemiBold,
  });
  const solid = { headerStyle: { backgroundColor: colors.bgTop }, contentStyle: { backgroundColor: colors.bgTop } };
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
        animation: 'ios_from_right', fullScreenGestureEnabled: true,
        ...(Platform.OS === 'android' ? { orientation: 'portrait_up' } : null), // turns the phone back when the landscape view closes
      }}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        {/* opened over the tabs: solid (the screen paints its own court), so nothing shows through while it slides in */}
        <Stack.Screen name="team/[id]" options={{ title: '', ...solid }} />
        <Stack.Screen name="player/[id]" options={{ title: '', ...solid }} />
        <Stack.Screen name="match/[id]" options={{ title: '', ...solid }} />
        <Stack.Screen name="landscape/[id]" options={{ headerShown: false, animation: 'fade', ...solid, ...(Platform.OS === 'android' ? { orientation: 'landscape' } : null) }} />
        <Stack.Screen name="calendar-alerts" options={{ title: t('gcal.customize'), ...solid }} />
        <Stack.Screen name="oauth2redirect" options={{ headerShown: false, animation: 'none' }} />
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
          // Saved between launches: the quiet data. Left out: player pages (every shot) and live scores (stale in seconds), which
          // would only make every save and every start slower.
          dehydrateOptions: { shouldDehydrateQuery: (q) => q.state.status === 'success' && q.queryKey[0] !== 'player' && !(q.queryKey[0] === 'matches' && q.queryKey[1] === 'live') },
        }}>
          <Shell />
        </PersistQueryClientProvider>
      </PrefsProvider>
    </SafeAreaProvider>
  );
}
