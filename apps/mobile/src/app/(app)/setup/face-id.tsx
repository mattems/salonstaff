import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { Icon } from '@/components/icon';
import { SetupScreen } from '@/components/setup-screen';
import { ErrorBanner } from '@/components/state-views';
import { useTheme } from '@/hooks/use-theme';
import { useBiometricLock } from '@/lib/biometric-lock';
import { useSetup } from '@/lib/setup';

/**
 * Step 7, the last: the Face ID offer (D-21), here instead of the pop-up after signing in. Only on
 * phones with Face ID, Touch ID or a fingerprint set up.
 */
export default function SetupFaceIdScreen() {
  const theme = useTheme();
  const { next } = useSetup();
  const { kind, setEnabled } = useBiometricLock();
  const [asking, setAsking] = useState(false);
  const [failed, setFailed] = useState(false);
  const label = kind ?? 'Face ID';

  async function turnOn() {
    if (asking) return;
    setAsking(true);
    setFailed(false);
    // Only move on when it really is on: a cancelled or failed check stays here.
    const on = await setEnabled(true).catch(() => false);
    setAsking(false);
    if (on) next('face-id');
    else setFailed(true);
  }

  return (
    <SetupScreen
      step="face-id"
      title={`Use ${label} to open Salon Staff?`}
      subtitle="Keeps your messages private."
      footer={
        <>
          <Button title={`Use ${label}`} loading={asking} onPress={turnOn} />
          <Button title="Not now" variant="ghost" disabled={asking} onPress={() => next('face-id')} />
        </>
      }>
      <View style={[styles.badge, { backgroundColor: theme.brandSoft }]}>
        <Icon name="lock" size={18} color={theme.brand} />
      </View>
      <ErrorBanner
        message={failed ? `${label} wasn’t confirmed, so it’s still off. Try again, or choose Not now.` : null}
      />
    </SetupScreen>
  );
}

const styles = StyleSheet.create({
  // The same as the badges on the notifications step.
  badge: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
});
