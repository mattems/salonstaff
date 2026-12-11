import { CONTACT_LIMITS, endorsementRequestSchema } from '@salonstaff/shared';
import { useRouter } from 'expo-router';
import { useState } from 'react';

import { Card } from '@/components/card';
import { FormToolbar } from '@/components/form-toolbar';
import { profileSection } from '@/components/needs-profile';
import { Screen } from '@/components/screen';
import { ErrorBanner } from '@/components/state-views';
import { Text } from '@/components/text';
import { TextField } from '@/components/text-field';
import { useDiscardPrompt } from '@/hooks/use-discard-prompt';
import { addMyEndorsement } from '@/hooks/use-my-endorsements';
import { ApiProblem, api, errorMessage } from '@/lib/api';
import { issuesOf, type FieldErrors } from '@/lib/form-errors';
import { countHint } from '@/lib/profile-details';

export default profileSection(AskEndorsementScreen);

/** A sheet for asking someone you've worked with to endorse you. */
function AskEndorsementScreen() {
  const router = useRouter();
  const [form, setForm] = useState({ refereeName: '', refereeEmail: '', note: '' });
  const [errors, setErrors] = useState<FieldErrors>({});
  const [problem, setProblem] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const leave = useDiscardPrompt(Object.values(form).some((v) => v.trim()));

  const set = (key: keyof typeof form) => (value: string) => setForm((f) => ({ ...f, [key]: value }));

  async function send() {
    setProblem(null);
    const parsed = endorsementRequestSchema.safeParse(form);
    if (!parsed.success) {
      setErrors(issuesOf(parsed.error.issues));
      return;
    }
    setErrors({});
    setSending(true);
    try {
      addMyEndorsement(await api.askForEndorsement(parsed.data));
      leave();
      router.back();
    } catch (err) {
      if (err instanceof ApiProblem && err.errors.length) {
        setErrors(Object.fromEntries(err.errors.map((e) => [e.path, e.message])));
      }
      setProblem(errorMessage(err));
    } finally {
      setSending(false);
    }
  }

  return (
    <Screen>
      <FormToolbar
        title="Send"
        cancel
        ready={!!form.refereeName.trim() && !!form.refereeEmail.trim()}
        busy={sending}
        onSave={send}
      />
      <Text variant="small" color="textSecondary">
        We’ll email them a link to write a few words about you.
      </Text>
      <ErrorBanner message={problem} />
      <Card>
        <TextField
          label="Their name"
          value={form.refereeName}
          onChangeText={set('refereeName')}
          maxLength={80}
          error={errors.refereeName}
        />
        <TextField
          label="Their email"
          value={form.refereeEmail}
          onChangeText={set('refereeEmail')}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="email-address"
          maxLength={254}
          error={errors.refereeEmail}
        />
        <TextField
          label="A note to them (optional)"
          value={form.note}
          onChangeText={set('note')}
          multiline
          maxLength={300}
          placeholder="Would you mind writing a few words about our time at…"
          hint={countHint(form.note, 300, true)}
          error={errors.note}
        />
      </Card>
      <Text variant="caption" color="textMuted">
        {`Use their own email, not yours. Up to ${CONTACT_LIMITS.endorsementRequestsPerDay} a day.`}
      </Text>
    </Screen>
  );
}
