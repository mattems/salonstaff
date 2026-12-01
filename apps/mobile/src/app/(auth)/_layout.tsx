import { Stack } from 'expo-router';

import { useTheme } from '@/hooks/use-theme';

export const unstable_settings = { anchor: 'welcome' };

export default function AuthLayout() {
  const theme = useTheme();
  return (
    <Stack
      screenOptions={{
        headerTitle: '',
        headerTintColor: theme.brand,
        // An explicit background keeps the header opaque on iOS 26 (no content under it).
        headerStyle: { backgroundColor: theme.background },
        headerShadowVisible: false,
        contentStyle: { backgroundColor: theme.background },
      }}>
      <Stack.Screen name="welcome" options={{ headerShown: false }} />
      <Stack.Screen name="who" options={{ headerBackTitle: 'Back' }} />
      <Stack.Screen name="for-salons" options={{ headerBackTitle: 'Back' }} />
      <Stack.Screen name="sign-in" options={{ headerBackTitle: 'Back' }} />
      <Stack.Screen name="verify-code" options={{ headerBackTitle: 'Back' }} />
    </Stack>
  );
}
