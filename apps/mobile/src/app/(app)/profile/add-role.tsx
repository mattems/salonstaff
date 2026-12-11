import { experienceSchema, type ExperienceInput } from '@salonstaff/shared';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';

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
import { publishMyProfile, useMyProfile } from '@/hooks/use-my-profile';
import { useTheme } from '@/hooks/use-theme';
import { ApiProblem, api, errorMessage, type MyProfile } from '@/lib/api';
import { issuesOf, type FieldErrors } from '@/lib/form-errors';
import { countHint } from '@/lib/profile-details';

type Role = MyProfile['experience'][number];

export default profileSection(RoleScreen);

/** A sheet for adding a role to Experience, or, given `id`, changing one. */
function RoleScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  return id ? <EditRole id={id} /> : <NewRole />;
}

function NewRole() {
  // The roles they have, to say so before a second "I still work here"; the form doesn't wait for it.
  const { data } = useMyProfile();
  return <RoleForm others={data?.experience ?? []} />;
}

function EditRole({ id }: { id: string }) {
  const { data, error, loading, reload } = useMyProfile();
  if (loading && !data) return <LoadingView />;
  if (error && !data) return <ErrorView message={error} onRetry={reload} />;
  if (!data) return null;
  const role = data.experience.find((e) => e.id === id);
  if (!role) return <ErrorView message="That role isn’t on your profile any more." />;
  return <RoleForm role={role} others={data.experience.filter((e) => e.id !== id)} />;
}

function RoleForm({ role, others }: { role?: Role; others: Role[] }) {
  const theme = useTheme();
  const router = useRouter();
  const [initial] = useState(() => ({
    title: role?.title ?? '',
    salonName: role?.salonName ?? '',
    location: role?.location ?? '',
    description: role?.description ?? '',
  }));
  const [form, setForm] = useState(initial);
  // A month and year each; no day. A new role starts with neither chosen and "I still work here"
  // off, so a role saved without a thought can't read "this month – Present".
  const [start, setStart] = useState<Date | null>(() => dateFromMonth(role?.startMonth));
  const [end, setEnd] = useState<Date | null>(() => dateFromMonth(role?.endMonth));
  const [stillThere, setStillThere] = useState(role ? !role.endMonth : false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [problem, setProblem] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const body = () => ({
    ...form,
    startMonth: start ? monthFromDate(start) : '',
    endMonth: stillThere || !end ? '' : monthFromDate(end),
  });
  const changed = role
    ? (Object.keys(form) as (keyof typeof form)[]).some((k) => form[k] !== initial[k]) ||
      body().startMonth !== role.startMonth ||
      (body().endMonth || null) !== role.endMonth
    : Object.values(form).some((v) => v.trim()) || !!start || !!end || stillThere;
  const leave = useDiscardPrompt(changed);

  const set = (key: keyof typeof form) => (value: string) => setForm((f) => ({ ...f, [key]: value }));

  function save() {
    setProblem(null);
    // The months first, in words: the schema would only say "Use YYYY-MM".
    const months: FieldErrors = {
      ...(start ? {} : { startMonth: 'Choose the month and year you started' }),
      ...(stillThere || end ? {} : { endMonth: 'Choose when you finished, or turn on “I still work here”' }),
    };
    const parsed = experienceSchema.safeParse(body());
    if (Object.keys(months).length || !parsed.success) {
      const next = { ...(parsed.success ? {} : issuesOf(parsed.error.issues)), ...months };
      setErrors(next);
      setProblem(next.startMonth ?? next.endMonth ?? 'Check the highlighted fields.');
      return;
    }
    setErrors({});
    // Two current roles can be right (two part-time jobs), but it's more often a role left unfinished.
    const current = stillThere ? others.find((o) => !o.endMonth) : undefined;
    if (current && (!role || role.endMonth)) {
      Alert.alert(
        'Two current roles?',
        `Your profile already says you still work at ${current.salonName}. If you’ve left, edit that role to say when you finished.`,
        [
          { text: 'Cancel', style: 'cancel' },
          { text: role ? 'Save anyway' : 'Add anyway', onPress: () => void persist(parsed.data) },
        ],
      );
      return;
    }
    void persist(parsed.data);
  }

  async function persist(input: ExperienceInput) {
    setSaving(true);
    try {
      publishMyProfile(
        role ? await api.updateExperience(role.id, input) : await api.addExperience(input),
      );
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
        <TextField
          label="Job title"
          value={form.title}
          onChangeText={set('title')}
          placeholder="e.g. Senior stylist"
          maxLength={120}
          error={errors.title}
        />
        <TextField
          label="Salon"
          value={form.salonName}
          onChangeText={set('salonName')}
          placeholder="The salon’s name"
          maxLength={120}
          error={errors.salonName}
        />
        <TextField
          label="Where (optional)"
          value={form.location}
          onChangeText={set('location')}
          placeholder="e.g. Fitzroy, VIC"
          maxLength={120}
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
            accessibilityLabel="I still work here"
          />
        </View>
        {stillThere ? null : (
          <MonthField
            label="Finished"
            value={end}
            onChange={setEnd}
            minimumDate={start ?? undefined}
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
          placeholder="e.g. Colour and cutting for a full column, and training the apprentices."
          maxLength={1000}
          hint={countHint(form.description, 1000)}
          error={errors.description}
        />
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
});
