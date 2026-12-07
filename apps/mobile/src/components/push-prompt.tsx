import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { Icon } from '@/components/icon';
import { Text } from '@/components/text';
import { Spacing } from '@/constants/theme';
import { usePushStatus } from '@/hooks/use-push-status';
import { useTheme } from '@/hooks/use-theme';
import { PHONE_SETTINGS, turnPushOn } from '@/lib/push-notifications';
import { tokenStore } from '@/lib/token-store';

/** When they last closed the prompt (milliseconds). */
const DISMISSED_KEY = 'salonstaff.push-prompt-dismissed';
/** Closed, it stays away this long, then asks again: pushes are how salons reach people fastest. */
const AWAY_MS = 30 * 86_400_000;

/**
 * On the profile while this phone gets no pushes (switched off in Settings, never asked, or turned
 * off in the phone's settings): what they'd miss, and a button to turn them on. Closing it hides
 * it for 30 days.
 */
export function PushPrompt() {
  const theme = useTheme();
  const { status, check } = usePushStatus();
  const [hidden, setHidden] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    tokenStore
      .get(DISMISSED_KEY)
      .then((at) => setHidden(!!at && Date.now() - Number(at) < AWAY_MS))
      .catch(() => setHidden(false));
  }, []);

  if (hidden !== false || !status || status === 'on' || status === 'unavailable') return null;

  async function turnOn() {
    setBusy(true);
    try {
      await turnPushOn();
    } finally {
      setBusy(false);
      check();
    }
  }

  function dismiss() {
    setHidden(true);
    void tokenStore.set(DISMISSED_KEY, String(Date.now())).catch(() => {});
  }

  return (
    <Card style={{ backgroundColor: theme.brandSoft, borderColor: theme.brandSoft }}>
      <View style={styles.head}>
        <Icon name="bell" size={18} color={theme.brand} />
        <Text variant="bodyStrong" style={styles.flex}>
          Turn on notifications
        </Text>
        <Pressable
          onPress={dismiss}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel="Not now">
          <Icon name="close" size={16} color={theme.textMuted} />
        </Pressable>
      </View>
      <Text variant="small" color="textSecondary">
        Hear the moment a salon writes to you or moves your application along.
        {status === 'blocked' ? ` They’re turned off in ${PHONE_SETTINGS}.` : ''}
      </Text>
      <Button
        title={status === 'blocked' ? `Open ${PHONE_SETTINGS}` : 'Turn on notifications'}
        icon="bell"
        size="sm"
        loading={busy}
        onPress={turnOn}
      />
    </Card>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  flex: { flex: 1 },
});
