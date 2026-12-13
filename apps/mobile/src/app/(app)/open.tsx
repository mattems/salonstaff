import { type Href, useLocalSearchParams, useRouter } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useRef } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth';
import { destinationOfUrl } from '@/lib/push-notifications';

/**
 * A link to the website opened in the app (D-67): an email's Reply, a shared job. It goes on to the
 * link's screen, as a tapped push does (`+native-intent.tsx` sends it here). A screen for the
 * other kind of account goes home instead; a page the app doesn't have opens in the in-app
 * browser, over home.
 */
export default function OpenLink() {
  const { url } = useLocalSearchParams<{ url?: string }>();
  const { user } = useAuth();
  const router = useRouter();
  const theme = useTheme();
  const opened = useRef(false);

  useEffect(() => {
    if (!user || opened.current) return;
    opened.current = true;
    const destination = typeof url === 'string' ? destinationOfUrl(url) : null;
    if (destination && 'screen' in destination) {
      if (!destination.kind || destination.kind === user.kind) {
        router.replace(destination.screen);
        return;
      }
    }
    const home: Href = user.kind === 'salon' ? '/hiring' : '/';
    router.replace(home);
    if (destination && 'web' in destination) void WebBrowser.openBrowserAsync(destination.web);
  }, [user, url, router]);

  return (
    <View style={[styles.page, { backgroundColor: theme.background }]}>
      <ActivityIndicator color={theme.textMuted} />
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
