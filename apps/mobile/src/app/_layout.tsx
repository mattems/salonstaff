import { InstrumentSerif_400Regular } from '@expo-google-fonts/instrument-serif/400Regular';
import { InstrumentSerif_400Regular_Italic } from '@expo-google-fonts/instrument-serif/400Regular_Italic';
import { loadAsync } from 'expo-font';
import { DarkTheme, DefaultTheme, SplashScreen, Stack, ThemeProvider, type Theme } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { Button } from '@/components/button';
import { drawToolbarIcons } from '@/components/header-items';
import { Icon } from '@/components/icon';
import { Text } from '@/components/text';
import { Colors, Spacing } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useStatusBarStyle, useTheme } from '@/hooks/use-theme';
import { restoreAppearance } from '@/lib/appearance';
import { AuthProvider, useAuth } from '@/lib/auth';
import { BiometricLockProvider } from '@/lib/biometric-lock';
import { ModeProvider, useMode } from '@/lib/mode';

SplashScreen.preventAutoHideAsync();
// Light or dark as chosen in Settings, while the splash screen is still up.
void restoreAppearance();
// Header button icons, drawn as images on Android before any screen shows, and the display serif
// (D-43) so names and numbers never flash in the system font.
const toolbarIcons = Promise.all([
  drawToolbarIcons(),
  loadAsync({ InstrumentSerif_400Regular, InstrumentSerif_400Regular_Italic }).catch(() => {}),
]);

function navigationTheme(dark: boolean): Theme {
  const base = dark ? DarkTheme : DefaultTheme;
  const c = Colors[dark ? 'dark' : 'light'];
  return {
    ...base,
    colors: {
      ...base.colors,
      primary: c.brand,
      background: c.background,
      card: c.surface,
      text: c.text,
      border: c.border,
      notification: c.brand,
    },
  };
}

export default function RootLayout() {
  const scheme = useColorScheme();
  const dark = scheme === 'dark';
  return (
    // Gestures (swipe actions on list rows) need one root view around the whole app.
    <GestureHandlerRootView style={styles.root}>
      <ThemeProvider value={navigationTheme(dark)}>
        <AuthProvider>
          <BiometricLockProvider>
            <ModeProvider>
              <StatusBar style={dark ? 'light' : 'dark'} />
              <RootNavigator />
            </ModeProvider>
          </BiometricLockProvider>
        </AuthProvider>
      </ThemeProvider>
    </GestureHandlerRootView>
  );
}

function RootNavigator() {
  const { status } = useAuth();
  const { mode } = useMode();
  const statusBarStyle = useStatusBarStyle();
  const [iconsDrawn, setIconsDrawn] = useState(false);

  useEffect(() => {
    void toolbarIcons.then(() => setIconsDrawn(true));
  }, []);

  const loading = status === 'loading' || !iconsDrawn;
  useEffect(() => {
    if (!loading) SplashScreen.hide();
  }, [loading]);

  if (loading) return null; // splash stays up

  if (status === 'unreachable') return <UnreachableScreen />;

  const signedIn = status === 'signedIn';
  return (
    <Stack screenOptions={{ headerShown: false, statusBarStyle }}>
      <Stack.Protected guard={signedIn} redirectTo="/welcome">
        <Stack.Screen name="(app)" />
      </Stack.Protected>
      {/* Signed in: the first tab of the side you're on (the job seeker's would be hidden, D-20). */}
      <Stack.Protected guard={!signedIn} redirectTo={mode === 'salon' ? '/hiring' : '/'}>
        <Stack.Screen name="(auth)" />
      </Stack.Protected>
    </Stack>
  );
}

function UnreachableScreen() {
  const { unreachableMessage, retry, signOut } = useAuth();
  const theme = useTheme();
  const [retrying, setRetrying] = useState(false);

  async function tryAgain() {
    setRetrying(true);
    try {
      await retry();
    } finally {
      setRetrying(false);
    }
  }

  function confirmSignOut() {
    Alert.alert('Sign out?', 'You’ll need a new code to sign back in.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Sign out', style: 'destructive', onPress: () => void signOut() },
    ]);
  }

  return (
    <View style={[styles.unreachable, { backgroundColor: theme.background }]}>
      <Icon name="error" size={36} color={theme.brand} />
      <Text variant="heading" style={styles.center}>
        Can’t load your account
      </Text>
      <Text color="textSecondary" style={styles.center}>
        {unreachableMessage}
      </Text>
      <Button title="Try again" onPress={tryAgain} loading={retrying} style={styles.button} />
      <Button title="Sign out" variant="ghost" disabled={retrying} onPress={confirmSignOut} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  unreachable: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.six,
    gap: Spacing.three,
  },
  center: { textAlign: 'center' },
  button: { alignSelf: 'stretch', marginTop: Spacing.four },
});
