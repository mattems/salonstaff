import { useRouter } from 'expo-router';
import { useState } from 'react';

import { Card } from '@/components/card';
import { FormToolbar } from '@/components/form-toolbar';
import { Screen } from '@/components/screen';
import { ErrorBanner } from '@/components/state-views';
import { Text } from '@/components/text';
import { TextField } from '@/components/text-field';
import { useDiscardPrompt } from '@/hooks/use-discard-prompt';
import { ApiProblem, api, errorMessage } from '@/lib/api';
import { useAuth, useUser } from '@/lib/auth';

/**
 * A salon account's name and phone (D-61): the name its teams and the people it invites see, and an
 * optional phone, never a way in, that a business is told when you claim its listing (D-36).
 */
export default function AccountDetailsScreen() {
  const router = useRouter();
  const user = useUser();
  const { refresh } = useAuth();
  const [initial] = useState(() => ({ name: user.name, phone: user.contactPhone ?? '' }));
  const [name, setName] = useState(initial.name);
  const [phone, setPhone] = useState(initial.phone);
  const [errors, setErrors] = useState<{ name?: string; contactPhone?: string }>({});
  const [problem, setProblem] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const changed = name.trim() !== initial.name.trim() || phone.trim() !== initial.phone.trim();
  const leave = useDiscardPrompt(changed && !saving);

  async function save() {
    setProblem(null);
    if (!name.trim()) {
      setErrors({ name: 'Enter your name' });
      return;
    }
    setErrors({});
    setSaving(true);
    try {
      // A blank phone clears it.
      await api.updateAccount({ name: name.trim(), contactPhone: phone.trim() || null });
      await refresh();
      leave();
      router.back();
    } catch (err) {
      if (err instanceof ApiProblem) {
        setErrors({ name: err.field('name'), contactPhone: err.field('contactPhone') });
      }
      setProblem(errorMessage(err));
      setSaving(false);
    }
  }

  return (
    <Screen>
      <FormToolbar ready={changed} busy={saving} onSave={() => void save()} />
      <ErrorBanner message={problem} />
      <Card>
        <TextField
          label="Your name"
          value={name}
          onChangeText={setName}
          autoComplete="name"
          textContentType="name"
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
          error={errors.contactPhone}
        />
      </Card>
      <Text variant="caption" color="textMuted">
        Your teams see your name. When you claim a salon’s listing, the business is told who asked,
        with this phone. It’s never a way to sign in.
      </Text>
    </Screen>
  );
}
