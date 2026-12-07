import { Stack } from 'expo-router';

import { useStatusBarStyle, useTheme } from '@/hooks/use-theme';
import { SetupProvider } from '@/lib/setup';

/** Setting up a new job seeker (D-24): its own stack of one-question screens, sharing a draft. */
export default function SetupLayout() {
  const theme = useTheme();
  const statusBarStyle = useStatusBarStyle();
  return (
    <SetupProvider>
      <Stack
        screenOptions={{
          headerShown: false,
          statusBarStyle,
          contentStyle: { backgroundColor: theme.background },
        }}
      />
    </SetupProvider>
  );
}
