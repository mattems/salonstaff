import { useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { SetupFrame } from '@/components/setup-screen';
import { ErrorBanner } from '@/components/state-views';
import { TextField } from '@/components/text-field';
import { Spacing } from '@/constants/theme';
import { ApiProblem, api, errorMessage } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { givenName } from '@/lib/format';
import { useSalonSetup } from '@/lib/salon-setup';

import FindSalonScreen from './find';

/** The first step: their name when the account has none (an email code gives none), else finding the salon. */
export default function SalonSetupStart() {
  const { askName } = useSalonSetup();
  return askName ? <NameStep /> : <FindSalonScreen />;
}

/**
 * Their name, as their team and the businesses they claim see it, and a phone if they like: never
 * a way in, but told to a business when they claim its listing (D-36).
 */
function NameStep() {
  const router = useRouter();
  const { user, refresh } = useAuth();
  const { progress } = useSalonSetup();
  // Back here after saving it: what was saved.
  const [name, setName] = useState(() => givenName(user?.name));
  const [phone, setPhone] = useState(user?.contactPhone ?? '');
  const [errors, setErrors] = useState<{ name?: string; contactPhone?: string }>({});
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function save() {
    if (busy) return;
    setProblem(null);
    if (!name.trim()) {
      setErrors({ name: 'Enter your name' });
      return;
    }
    setErrors({});
    setBusy(true);
    try {
      await api.updateAccount({
        name: name.trim(),
        ...(phone.trim() ? { contactPhone: phone.trim() } : {}),
      });
      await refresh();
      router.push('/salon-setup/find');
    } catch (err) {
      if (err instanceof ApiProblem) {
        setErrors({ name: err.field('name'), contactPhone: err.field('contactPhone') });
      }
      setProblem(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <SetupFrame
      progress={progress('name')}
      title="What’s your name?"
      subtitle="Your team sees it, and a business is told it was you when you claim its listing."
      exit
      footer={
        <Button title="Continue" disabled={!name.trim()} loading={busy} onPress={save} />
      }>
      <View style={styles.fields}>
        <TextField
          label="Your name"
          value={name}
          onChangeText={(v) => {
            setName(v);
            if (errors.name) setErrors({});
          }}
          autoFocus
          autoComplete="name"
          textContentType="name"
          returnKeyType="next"
          maxLength={120}
          error={errors.name}
        />
        <TextField
          label="Your phone (optional)"
          value={phone}
          onChangeText={setPhone}
          keyboardType="phone-pad"
          autoComplete="tel"
          textContentType="telephoneNumber"
          maxLength={20}
          hint="For Salon Staff to reach you, and told to a business when you claim its listing. Never a way to sign in."
          error={errors.contactPhone}
        />
      </View>
      <ErrorBanner message={problem} />
    </SetupFrame>
  );
}

const styles = StyleSheet.create({
  fields: { gap: Spacing.four },
});
