import { experienceSchema } from '@salonstaff/shared';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Card } from '@/components/card';
import { dateFromMonth, FIELD_ROW, monthFromDate } from '@/components/date-field';
import { FormToolbar } from '@/components/form-toolbar';
import { MonthField } from '@/components/month-field';
import { profileSection } from '@/components/needs-profile';
import { Screen } from '@/components/screen';
import { ErrorBanner, ErrorView, LoadingView } from '@/components/state-views';
import { Switch } from '@/components/switch';
import { Text } from '@/components/text';
import { TextField } from '@/components/text-field';
import { useDiscardPrompt } from '@/hooks/use-discard-prompt';
import { useMyProfile } from '@/hooks/use-my-profile';
import { useTheme } from '@/hooks/use-theme';
import { ApiProblem, api, errorMessage, type MyProfile } from '@/lib/api';
import { issuesOf, type FieldErrors } from '@/lib/form-errors';

type Role = MyProfile['experience'][number];

export default profileSection(RoleScreen);

/** A sheet for adding a role to Experience, or, given `id`, changing one. */
function RoleScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  return id ? <EditRole id={id} /> : <RoleForm />;
}

function EditRole({ id }: { id: string }) {
  const { data, error, loading, reload } = useMyProfile();
  if (loading && !data) return <LoadingView />;
  if (error && !data) return <ErrorView message={error} onRetry={reload} />;
  if (!data) return null;
  const role = data.experience.find((e) => e.id === id);
  if (!role) return <ErrorView message="That role isn’t on your profile any more." />;
  return <RoleForm role={role} />;
}

function RoleForm({ role }: { role?: Role }) {
  const theme = useTheme();
  const router = useRouter();
  const [initial] = useState(() => ({
    title: role?.title ?? '',
    salonName: role?.salonName ?? '',
    location: role?.location ?? '',
    description: role?.description ?? '',
  }));
  const [form, setForm] = useState(initial);
  // A month and year each; no day.
  const [start, setStart] = useState(() => dateFromMonth(role?.startMonth) ?? new Date());
  const [end, setEnd] = useState(() => dateFromMonth(role?.endMonth) ?? new Date());
  const [stillThere, setStillThere] = useState(role ? !role.endMonth : true);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [problem, setProblem] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const body = () => ({
    ...form,
    startMonth: monthFromDate(start),
    endMonth: stillThere ? '' : monthFromDate(end),
  });
  const changed = role
    ? (Object.keys(form) as (keyof typeof form)[]).some((k) => form[k] !== initial[k]) ||
      body().startMonth !== role.startMonth ||
      (body().endMonth || null) !== role.endMonth
    : Object.values(form).some((v) => v.trim());
  const leave = useDiscardPrompt(changed);

  const set = (key: keyof typeof form) => (value: string) => setForm((f) => ({ ...f, [key]: value }));

  async function save() {
    setProblem(null);
    const parsed = experienceSchema.safeParse(body());
    if (!parsed.success) {
      setErrors(issuesOf(parsed.error.issues));
      return;
    }
    setErrors({});
    setSaving(true);
    try {
      if (role) await api.updateExperience(role.id, parsed.data);
      else await api.addExperience(parsed.data);
      leave();
      router.back();
    } catch (err) {
      if (err instanceof ApiProblem) setErrors(Object.fromEntries(err.errors.map((e) => [e.path, e.message])));
      setProblem(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  const filled = !!form.title.trim() && !!form.salonName.trim();
  return (
    <Screen>
      {role ? <Stack.Screen options={{ title: 'Edit role' }} /> : null}
      <FormToolbar
        title={role ? 'Save' : 'Add'}
        cancel
        ready={filled && (!role || changed)}
        busy={saving}
        onSave={save}
      />
      <ErrorBanner message={problem} />
      <Card>
        <TextField label="Job title" value={form.title} onChangeText={set('title')} error={errors.title} />
        <TextField label="Salon" value={form.salonName} onChangeText={set('salonName')} error={errors.salonName} />
        <TextField
          label="Where (optional)"
          value={form.location}
          onChangeText={set('location')}
          error={errors.location}
        />
      </Card>
      <Card>
        <MonthField
          label="Started"
          value={start}
          onChange={setStart}
          maximumDate={new Date()}
          error={errors.startMonth}
        />
        <View style={[FIELD_ROW, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <Text style={styles.flex}>I still work here</Text>
          <Switch
            value={stillThere}
            onValueChange={setStillThere}
          />
        </View>
        {stillThere ? null : (
          <MonthField
            label="Finished"
            value={end}
            onChange={setEnd}
            minimumDate={start}
            maximumDate={new Date()}
            error={errors.endMonth}
          />
        )}
      </Card>
      <Card>
        <TextField
          label="What you did (optional)"
          value={form.description}
          onChangeText={set('description')}
          multiline
          maxLength={1000}
          error={errors.description}
        />
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
});
