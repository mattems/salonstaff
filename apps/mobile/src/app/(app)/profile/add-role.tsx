import { experienceSchema } from '@salonstaff/shared';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Platform, StyleSheet, Switch, View } from 'react-native';

import { Card } from '@/components/card';
import { DateField, FIELD_ROW, monthFromDate } from '@/components/date-field';
import { FormToolbar } from '@/components/form-toolbar';
import { profileSection } from '@/components/needs-profile';
import { Screen } from '@/components/screen';
import { ErrorBanner } from '@/components/state-views';
import { Text } from '@/components/text';
import { TextField } from '@/components/text-field';
import { useDiscardPrompt } from '@/hooks/use-discard-prompt';
import { useTheme } from '@/hooks/use-theme';
import { ApiProblem, api, errorMessage } from '@/lib/api';
import { issuesOf, type FieldErrors } from '@/lib/form-errors';

export default profileSection(AddRoleScreen);

/** A sheet for adding a role to Experience. */
function AddRoleScreen() {
  const theme = useTheme();
  const router = useRouter();
  const [form, setForm] = useState({ title: '', salonName: '', location: '', description: '' });
  // Picked with the phone's date picker; only the month is kept.
  const [start, setStart] = useState(() => new Date());
  const [end, setEnd] = useState(() => new Date());
  const [stillThere, setStillThere] = useState(true);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [problem, setProblem] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const leave = useDiscardPrompt(Object.values(form).some((v) => v.trim()));

  const set = (key: keyof typeof form) => (value: string) => setForm((f) => ({ ...f, [key]: value }));

  async function add() {
    setProblem(null);
    const parsed = experienceSchema.safeParse({
      ...form,
      startMonth: monthFromDate(start),
      endMonth: stillThere ? '' : monthFromDate(end),
    });
    if (!parsed.success) {
      setErrors(issuesOf(parsed.error.issues));
      return;
    }
    setErrors({});
    setSaving(true);
    try {
      await api.addExperience(parsed.data);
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
      <FormToolbar
        title="Add"
        cancel
        ready={!!form.title.trim() && !!form.salonName.trim()}
        busy={saving}
        onSave={add}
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
        <DateField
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
            trackColor={{ true: theme.brand, false: theme.border }}
            thumbColor={Platform.OS === 'android' ? theme.surface : undefined}
          />
        </View>
        {stillThere ? null : (
          <DateField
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
