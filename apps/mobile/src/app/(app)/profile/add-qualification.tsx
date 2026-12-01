import { educationSchema } from '@salonstaff/shared';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Card } from '@/components/card';
import { FormToolbar } from '@/components/form-toolbar';
import { profileSection } from '@/components/needs-profile';
import { Screen } from '@/components/screen';
import { ErrorBanner } from '@/components/state-views';
import { TextField } from '@/components/text-field';
import { Spacing } from '@/constants/theme';
import { useDiscardPrompt } from '@/hooks/use-discard-prompt';
import { ApiProblem, api, errorMessage } from '@/lib/api';
import { issuesOf, type FieldErrors } from '@/lib/form-errors';

export default profileSection(AddQualificationScreen);

/** A sheet for adding a qualification. */
function AddQualificationScreen() {
  const router = useRouter();
  const [form, setForm] = useState({ qualification: '', institution: '', year: '' });
  const [errors, setErrors] = useState<FieldErrors>({});
  const [problem, setProblem] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const leave = useDiscardPrompt(Object.values(form).some((v) => v.trim()));

  const set = (key: keyof typeof form) => (value: string) => setForm((f) => ({ ...f, [key]: value }));

  async function add() {
    setProblem(null);
    const parsed = educationSchema.safeParse(form);
    if (!parsed.success) {
      setErrors(issuesOf(parsed.error.issues));
      return;
    }
    setErrors({});
    setSaving(true);
    try {
      await api.addEducation(parsed.data);
      leave();
      router.back();
    } catch (err) {
      if (err instanceof ApiProblem) setErrors(Object.fromEntries(err.errors.map((e) => [e.path, e.message])));
      setProblem(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Screen>
      <FormToolbar title="Add" cancel ready={!!form.qualification.trim()} busy={saving} onSave={add} />
      <ErrorBanner message={problem} />
      <Card>
        <TextField
          label="Qualification or course"
          value={form.qualification}
          onChangeText={set('qualification')}
          placeholder="e.g. Cert III in Hairdressing"
          error={errors.qualification}
        />
        <View style={styles.row}>
          <View style={styles.grow2}>
            <TextField
              label="Where (optional)"
              value={form.institution}
              onChangeText={set('institution')}
              placeholder="TAFE NSW"
              error={errors.institution}
            />
          </View>
          <View style={styles.flex}>
            <TextField
              label="Year"
              value={form.year}
              onChangeText={(v) => set('year')(v.replace(/\D/g, ''))}
              keyboardType="number-pad"
              maxLength={4}
              error={errors.year}
            />
          </View>
        </View>
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  grow2: { flex: 2 },
  row: { flexDirection: 'row', gap: Spacing.three },
});
