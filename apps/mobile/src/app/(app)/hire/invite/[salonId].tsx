import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { z } from 'zod';

import { Card } from '@/components/card';
import { FormToolbar } from '@/components/form-toolbar';
import { MenuGroup, MenuRow } from '@/components/menu';
import { RadioList } from '@/components/radio-list';
import { Screen } from '@/components/screen';
import { ErrorBanner } from '@/components/state-views';
import { Switch } from '@/components/switch';
import { Text } from '@/components/text';
import { TextField } from '@/components/text-field';
import { Spacing } from '@/constants/theme';
import { useDiscardPrompt } from '@/hooks/use-discard-prompt';
import { ApiProblem, api, errorMessage, type SalonRole } from '@/lib/api';
import { businessOf, useSalons } from '@/lib/salons';

const ROLES = [
  {
    value: 'manager' as const,
    label: 'Manager',
    description: 'Posts and changes jobs, looks after applicants and messages.',
  },
  {
    value: 'owner' as const,
    label: 'Owner',
    description: 'All of that at every salon, and the salons’ details, the team and billing.',
  },
];

const email = z.string().trim().pipe(z.email('Enter an email address'));

/**
 * Invite someone to the business's team (owners only, D-76): they get an email with a link for 7
 * days. A manager reaches every salon or only the one this was opened from, and pays only if
 * allowed to.
 */
export default function InviteScreen() {
  const { salonId } = useLocalSearchParams<{ salonId: string }>();
  const router = useRouter();
  const { allSalons } = useSalons();
  const salon = allSalons.find((s) => s.id === salonId);
  // The salons of its business (D-76): "only this salon" matters when there are others.
  const salons = allSalons.filter((s) => s.business && s.business.id === salon?.business?.id);
  const [address, setAddress] = useState('');
  const [role, setRole] = useState<SalonRole>('manager');
  const [onlyHere, setOnlyHere] = useState(false);
  const [canPay, setCanPay] = useState(false);
  const several = salons.length > 1;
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
      const manager = role === 'manager';
      await api.salon.invite(await businessOf(salonId, allSalons), {
        email: parsed.data,
        role,
        salonIds: manager && several && onlyHere ? [salonId] : null,
        canPay: manager && canPay,
      });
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
        They get an email with a link to join your business. It works for 7 days.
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
      {role === 'manager' ? (
        <MenuGroup label="What they can do">
          {several ? (
            <MenuRow
              title={`Only ${salon?.name ?? 'this salon'}`}
              subtitle={onlyHere ? null : 'Off: every salon, including ones added later'}
              right={
                <Switch
                  value={onlyHere}
                  onValueChange={setOnlyHere}
                  accessibilityLabel={`Only ${salon?.name ?? 'this salon'}`}
                />
              }
            />
          ) : null}
          <MenuRow
            title="Can pay for jobs"
            subtitle="With your business’s card, on the website"
            right={
              <Switch
                value={canPay}
                onValueChange={setCanPay}
                accessibilityLabel="Can pay for jobs"
              />
            }
          />
        </MenuGroup>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  label: { paddingHorizontal: Spacing.one, paddingBottom: Spacing.two + 2 },
});
