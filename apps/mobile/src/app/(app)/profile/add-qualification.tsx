import { educationSchema } from '@salonstaff/shared';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Card } from '@/components/card';
import { FormToolbar } from '@/components/form-toolbar';
import { profileSection } from '@/components/needs-profile';
import { Screen } from '@/components/screen';
import { ErrorBanner, ErrorView, LoadingView } from '@/components/state-views';
import { TextField } from '@/components/text-field';
import { Spacing } from '@/constants/theme';
import { useDiscardPrompt } from '@/hooks/use-discard-prompt';
import { publishMyProfile, useMyProfile } from '@/hooks/use-my-profile';
import { ApiProblem, api, errorWithHint, type Education } from '@/lib/api';
import { issuesOf, type FieldErrors } from '@/lib/form-errors';

export default profileSection(QualificationScreen);

/** A sheet for adding a qualification, or, given `id`, changing one. */
function QualificationScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  return id ? <EditQualification id={id} /> : <QualificationForm />;
}

function EditQualification({ id }: { id: string }) {
  const { data, error, loading, reload } = useMyProfile();
  if (loading && !data) return <LoadingView />;
  if (error && !data) return <ErrorView message={error} onRetry={reload} />;
  if (!data) return null;
  const entry = data.education.find((e) => e.id === id);
  if (!entry) return <ErrorView message="That qualification isn’t on your profile any more." />;
  return <QualificationForm entry={entry} />;
}

function QualificationForm({ entry }: { entry?: Education }) {
  const router = useRouter();
  const [initial] = useState(() => ({
    qualification: entry?.qualification ?? '',
    institution: entry?.institution ?? '',
    year: entry?.year ? String(entry.year) : '',
  }));
  const [form, setForm] = useState(initial);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [problem, setProblem] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const changed = entry
    ? (Object.keys(form) as (keyof typeof form)[]).some((k) => form[k].trim() !== initial[k])
    : Object.values(form).some((v) => v.trim());
  const leave = useDiscardPrompt(changed);

  const set = (key: keyof typeof form) => (value: string) => setForm((f) => ({ ...f, [key]: value }));

  async function save() {
    setProblem(null);
    const parsed = educationSchema.safeParse(form);
    if (!parsed.success) {
      const next = issuesOf(parsed.error.issues);
      // The schema's own words for a year out of range are "Too small…".
      if (next.year) next.year = 'A year, like 2019';
      setErrors(next);
      return;
    }
    setErrors({});
    setSaving(true);
    try {
      publishMyProfile(
        entry
          ? await api.updateEducation(entry.id, parsed.data)
          : await api.addEducation(parsed.data),
      );
      leave();
      router.back();
    } catch (err) {
      if (err instanceof ApiProblem) setErrors(Object.fromEntries(err.errors.map((e) => [e.path, e.message])));
      // With the API's hint: why a verified one, or one being checked, can't be changed.
      setProblem(errorWithHint(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Screen>
      {entry ? <Stack.Screen options={{ title: 'Edit qualification' }} /> : null}
      <FormToolbar
        title={entry ? 'Save' : 'Add'}
        cancel
        ready={!!form.qualification.trim() && (!entry || changed)}
        busy={saving}
        onSave={save}
      />
      <ErrorBanner message={problem} />
      <Card>
        <TextField
          label="Qualification or course"
          value={form.qualification}
          onChangeText={set('qualification')}
          placeholder="e.g. Cert III in Hairdressing"
          maxLength={120}
          error={errors.qualification}
        />
        <View style={styles.row}>
          <View style={styles.grow2}>
            <TextField
              label="Where (optional)"
              value={form.institution}
              onChangeText={set('institution')}
              placeholder="e.g. TAFE NSW"
              maxLength={120}
              error={errors.institution}
            />
          </View>
          <View style={styles.flex}>
            <TextField
              label="Year (optional)"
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
