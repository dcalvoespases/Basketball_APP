import '@/i18n';

import AsyncStorage from '@react-native-async-storage/async-storage';
import { focusManager, QueryClient } from '@tanstack/react-query';
import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister';
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
// one import per weight: the package index would bundle all 18-20 weights of each family
import { Archivo_500Medium } from '@expo-google-fonts/archivo/500Medium';
import { Archivo_600SemiBold } from '@expo-google-fonts/archivo/600SemiBold';
import { Unbounded_500Medium } from '@expo-google-fonts/unbounded/500Medium';
import { useFonts } from 'expo-font';
import { DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { AppState, Platform, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { useLiveFeed } from '@/api/hooks';
import { PageWatch } from '@/lib/open';
import { installNotificationHandler } from '@/lib/push';
import { PrefsProvider } from '@/state/prefs';
import { registerWidgetRefresh, useWidgetSync } from '@/widgets/sync';
import { useTheme } from '@/theme';
import { ChangeVeil } from '@/components/ChangeVeil';
import { UpdateBanner } from '@/components/UpdateBanner';

// A tap on the widget can start the app straight at a match: keep the tabs underneath so Back leads into the app.
export const unstable_settings = { anchor: '(tabs)' };

SplashScreen.preventAutoHideAsync();
installNotificationHandler();

const navTheme = { ...DefaultTheme, colors: { ...DefaultTheme.colors, background: 'transparent', card: 'transparent' } }; // the screens paint their own flat colour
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
  const [fontsReady, fontError] = useFonts({ Unbounded_500Medium, Archivo_500Medium, Archivo_600SemiBold });
    const ready = fontsReady || !!fontError; // on a font error the system font is used instead of blocking the app
  useEffect(() => { if (ready) SplashScreen.hideAsync(); }, [ready]);
  if (!ready) return null;
  return (
    <ThemeProvider value={navTheme}>
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      <Stack screenOptions={{
        headerShown: false, contentStyle: { backgroundColor: colors.bg },
        // the system's own change of screen: on Android a short slide that fades and settles in 0.45 s ('ios_from_right' pushed a solid page
        // across the whole screen in 0.2 s, which felt like a block)
        animation: 'default', fullScreenGestureEnabled: true,
        ...(Platform.OS === 'android' ? { orientation: 'portrait_up' } : null), // turns the phone back when the landscape view closes
      }}>
        <Stack.Screen name="(tabs)" />
        {/* opened over the tabs: solid (the screen paints its own court), so nothing shows through while it slides in */}
        <Stack.Screen name="team/[id]" />
        <Stack.Screen name="player/[id]" />
        <Stack.Screen name="match/[id]" />
        <Stack.Screen name="landscape/[id]" options={{ animation: 'fade', ...(Platform.OS === 'android' ? { orientation: 'landscape' } : null) }} />
        <Stack.Screen name="calendar-alerts" />
        <Stack.Screen name="oauth2redirect" options={{ animation: 'none' }} />
      </Stack>
      <PageWatch />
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
