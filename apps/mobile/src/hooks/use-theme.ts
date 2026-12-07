import { Colors, type ThemeColors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';

export function useTheme(): ThemeColors {
  const scheme = useColorScheme();
  return Colors[scheme === 'dark' ? 'dark' : 'light'];
}

export function useIsDark(): boolean {
  return useColorScheme() === 'dark';
}

/**
 * The status bar's text for the app's own light or dark, which can differ from the phone's (Settings
 * → Appearance). Every stack sets it: left to "auto", iOS used the phone's and showed white text on
 * the app's light screens.
 */
export function useStatusBarStyle(): 'light' | 'dark' {
  return useIsDark() ? 'light' : 'dark';
}
