import { Image } from 'expo-image';
import { Stack } from 'expo-router';
import { StyleSheet } from 'react-native';

import { useIsDark, useStatusBarStyle, useTheme } from '@/hooks/use-theme';

export const unstable_settings = { anchor: 'welcome' };

const LOGO = require('@/assets/images/splash-icon.png');
const LOGO_DARK = require('@/assets/images/splash-icon-dark.png');

/** The S in the middle of the header, as on the Profile tab. */
function Logo() {
  const dark = useIsDark();
  return (
    <Image
      source={dark ? LOGO_DARK : LOGO}
      style={styles.logo}
      contentFit="contain"
      accessibilityLabel="Salon Staff"
    />
  );
}

export default function AuthLayout() {
  const theme = useTheme();
  const statusBarStyle = useStatusBarStyle();
  return (
    <Stack
      screenOptions={{
        statusBarStyle,
        headerTitle: () => <Logo />,
        headerTitleAlign: 'center',
        headerTintColor: theme.text,
        headerBackButtonDisplayMode: 'minimal',
        // An explicit background keeps the header opaque on iOS 26 (no content under it).
        headerStyle: { backgroundColor: theme.background },
        headerShadowVisible: false,
        contentStyle: { backgroundColor: theme.background },
      }}>
      {/* Light text over the welcome video. */}
      <Stack.Screen name="welcome" options={{ headerShown: false, statusBarStyle: 'light' }} />
      <Stack.Screen name="who" />
      <Stack.Screen name="for-salons" />
      <Stack.Screen name="sign-in" />
      <Stack.Screen name="verify-code" />
      <Stack.Screen name="lost-number" />
    </Stack>
  );
}

const styles = StyleSheet.create({
  logo: { width: 19, height: 30 },
});
