import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { z } from 'zod';

import { Card } from '@/components/card';
import { FormToolbar } from '@/components/form-toolbar';
import { RadioList } from '@/components/radio-list';
import { Screen } from '@/components/screen';
import { ErrorBanner } from '@/components/state-views';
import { Text } from '@/components/text';
import { TextField } from '@/components/text-field';
import { Spacing } from '@/constants/theme';
import { useDiscardPrompt } from '@/hooks/use-discard-prompt';
import { ApiProblem, api, errorMessage, type SalonRole } from '@/lib/api';
import { useSalons } from '@/lib/salons';

const ROLES = [
  {
    value: 'manager' as const,
    label: 'Manager',
    description: 'Posts and changes jobs, looks after applicants and messages.',
  },
  {
    value: 'owner' as const,
    label: 'Owner',
    description: 'All of that, and the salon’s details, billing and team.',
  },
];

const email = z.string().trim().pipe(z.email('Enter an email address'));

/** Invite someone to a salon's team (owners only): they get an email with a link for 7 days. */
export default function InviteScreen() {
  const { salonId } = useLocalSearchParams<{ salonId: string }>();
  const router = useRouter();
  const { salons } = useSalons();
  const salon = salons.find((s) => s.id === salonId);
  const [address, setAddress] = useState('');
  const [role, setRole] = useState<SalonRole>('manager');
  const [error, setError] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const leave = useDiscardPrompt(!!address.trim() && !sending);

  async function send() {
    setProblem(null);
    const parsed = email.safeParse(address);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Enter an email address');
      return;
    }
    setError(null);
    setSending(true);
    try {
      await api.salon.invite(salonId, { email: parsed.data, role });
      leave();
      router.back();
      Alert.alert('Invite sent', `We’ve emailed ${parsed.data} a link to join.`);
    } catch (err) {
      if (err instanceof ApiProblem && err.errors.some((e) => e.path === 'email')) {
        setError(err.errors.find((e) => e.path === 'email')?.message ?? null);
      }
      setProblem(errorMessage(err));
      setSending(false);
    }
  }

  return (
    <Screen>
      <FormToolbar
        title="Send"
        cancel
        ready={!!address.trim()}
        busy={sending}
        onSave={() => void send()}
      />
      <Text variant="small" color="textSecondary">
        {salon
          ? `They get an email with a link to join ${salon.name}. It works for 7 days.`
          : 'They get an email with a link to join. It works for 7 days.'}
      </Text>
      <ErrorBanner message={problem} />
      <Card>
        <TextField
          label="Email"
          value={address}
          onChangeText={setAddress}
          keyboardType="email-address"
          autoComplete="email"
          autoCapitalize="none"
          autoCorrect={false}
          autoFocus
          returnKeyType="send"
          onSubmitEditing={() => void send()}
          error={error}
        />
      </Card>
      <View>
        <Text variant="overline" color="textMuted" style={styles.label}>
          Role
        </Text>
        <RadioList options={ROLES} value={role} onChange={setRole} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  label: { paddingHorizontal: Spacing.one, paddingBottom: Spacing.two + 2 },
});
