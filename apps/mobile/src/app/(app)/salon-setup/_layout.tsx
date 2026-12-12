import { Stack } from 'expo-router';

import { useStatusBarStyle, useTheme } from '@/hooks/use-theme';
import { SalonSetupProvider } from '@/lib/salon-setup';

/** Adding a salon (D-61): its own stack of one-question screens, sharing what was found. */
export default function SalonSetupLayout() {
  const theme = useTheme();
  const statusBarStyle = useStatusBarStyle();
  return (
    <SalonSetupProvider>
      <Stack
        screenOptions={{
          headerShown: false,
          statusBarStyle,
          contentStyle: { backgroundColor: theme.background },
        }}>
        {/* Once the salon is theirs there's no going back into the claim. */}
        <Stack.Screen name="pictures" options={{ gestureEnabled: false }} />
      </Stack>
    </SalonSetupProvider>
  );
}
