import { useColorScheme } from 'react-native';

import { usePrefs } from '@/state/prefs';

import { dark, light, type ThemeColors } from './tokens';

export function useTheme(): { colors: ThemeColors; scheme: 'light' | 'dark' } {
  const system = useColorScheme();
  const { prefs } = usePrefs();
  const scheme = prefs.theme === 'system' ? (system === 'dark' ? 'dark' : 'light') : prefs.theme;
  return { colors: scheme === 'dark' ? dark : light, scheme };
}
