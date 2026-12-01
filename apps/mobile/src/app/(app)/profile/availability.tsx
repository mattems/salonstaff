import { EMPLOYMENT_TYPES, PAY_PERIODS, type EmploymentType } from '@salonstaff/shared';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Card } from '@/components/card';
import { Chip } from '@/components/chip';
import { DateField, dateFromIso, isoFromDate } from '@/components/date-field';
import { profileSection } from '@/components/needs-profile';
import { Screen } from '@/components/screen';
import { SegmentedControl } from '@/components/segmented-control';
import { ErrorBanner, ErrorView, LoadingView } from '@/components/state-views';
import { Text } from '@/components/text';
import { TextField } from '@/components/text-field';
import { WeekStrip } from '@/components/week-strip';
import { Spacing } from '@/constants/theme';
import { FormToolbar } from '@/components/form-toolbar';
import { useDiscardPrompt } from '@/hooks/use-discard-prompt';
import { useMyProfile } from '@/hooks/use-my-profile';
import { ApiProblem, api, errorMessage, type DetailsInput, type SeekerProfile } from '@/lib/api';
import { currentDetails } from '@/lib/profile-details';

type Field = 'availableFrom' | 'travelKm' | 'payMin';

export default profileSection(AvailabilityScreen);

function AvailabilityScreen() {
  const { data, error, loading, reload } = useMyProfile();
  if (loading && !data) return <LoadingView />;
  if (error && !data) return <ErrorView message={error} onRetry={reload} />;
  if (!data) return null;
  return <AvailabilityForm profile={data.profile} />;
}

function AvailabilityForm({ profile }: { profile: SeekerProfile }) {
  const router = useRouter();
  const [days, setDays] = useState<string[]>(profile.availableDays);
  const [types, setTypes] = useState<EmploymentType[]>(profile.employmentTypes);
  // When they can start: today unless they've said (D-24).
  const [from, setFrom] = useState(() => dateFromIso(profile.availableFrom) ?? new Date());
  const [travel, setTravel] = useState(profile.travelKm?.toString() ?? '');
  const [pay, setPay] = useState(profile.payMin?.toString() ?? '');
  const [period, setPeriod] = useState(profile.payPeriod);
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const [problem, setProblem] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [initial] = useState(() => snapshot(days, types, from, travel, pay, period));
  const changed = snapshot(days, types, from, travel, pay, period) !== initial;
  const leave = useDiscardPrompt(changed);

  const toggle = <T,>(list: T[], item: T) =>
    list.includes(item) ? list.filter((x) => x !== item) : [...list, item];

  async function save() {
    setProblem(null);
    const next: Partial<Record<Field, string>> = {};
    const travelKm = travel.trim() ? Number(travel) : null;
    if (travelKm !== null && (!Number.isInteger(travelKm) || travelKm < 0 || travelKm > 500))
      next.travelKm = 'A whole number of km, up to 500';
    const payMin = pay.trim() ? Number(pay) : null;
    if (payMin !== null && (!Number.isFinite(payMin) || payMin < 1 || payMin > 500000))
      next.payMin = 'Enter an amount';
    setErrors(next);
    if (Object.keys(next).length) return;

    setSaving(true);
    try {
      await api.saveDetails({
        ...currentDetails(profile),
        availableDays: days as DetailsInput['availableDays'],
        employmentTypes: types,
        availableFrom: isoFromDate(from),
        travelKm,
        payMin,
        payPeriod: period,
      });
      leave();
      router.back();
    } catch (err) {
      if (err instanceof ApiProblem) {
        setErrors({
          availableFrom: err.field('availableFrom'),
          travelKm: err.field('travelKm'),
          payMin: err.field('payMin'),
        });
      }
      setProblem(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Screen>
      <FormToolbar ready={changed} busy={saving} onSave={save} />
      <ErrorBanner message={problem} />
      <View style={styles.section}>
        <Text variant="overline" color="textMuted">
          Days you can work
        </Text>
        <Card>
          <WeekStrip days={days} onToggle={(day) => setDays((list) => toggle(list, day))} />
        </Card>
      </View>
      <View style={styles.section}>
        <Text variant="overline" color="textMuted">
          Work you’re after
        </Text>
        <Card>
          <View style={styles.wrap}>
            {EMPLOYMENT_TYPES.map((t) => (
              <Chip
                key={t.value}
                label={t.label}
                selected={types.includes(t.value)}
                onPress={() => setTypes((list) => toggle(list, t.value))}
              />
            ))}
          </View>
        </Card>
      </View>
      <View style={styles.section}>
        <Text variant="overline" color="textMuted">
          Start and travel
        </Text>
        <Card>
          <DateField
            label="Can start from"
            value={from}
            onChange={setFrom}
            error={errors.availableFrom}
          />
          <TextField
            label="Will travel (km)"
            value={travel}
            onChangeText={(v) => setTravel(v.replace(/\D/g, ''))}
            keyboardType="number-pad"
            maxLength={3}
            error={errors.travelKm}
          />
        </Card>
      </View>
      <View style={styles.section}>
        <Text variant="overline" color="textMuted">
          Minimum pay
        </Text>
        <Card>
          <TextField
            label="Amount ($)"
            value={pay}
            onChangeText={(v) => setPay(v.replace(/[^\d.]/g, ''))}
            keyboardType="decimal-pad"
            placeholder="35"
            error={errors.payMin}
          />
          <SegmentedControl
            segments={PAY_PERIODS}
            value={period}
            onChange={setPeriod}
            accessibilityLabel="Pay period"
          />
        </Card>
        <Text variant="caption" color="textMuted">
          Optional. Salons never see this; it’s only for matching you to jobs.
        </Text>
      </View>
    </Screen>
  );
}

/** Everything on the form, to tell whether it's changed. */
function snapshot(...values: unknown[]): string {
  return JSON.stringify(values.map((v) => (v instanceof Date ? isoFromDate(v) : v)));
}

const styles = StyleSheet.create({
  section: { gap: Spacing.two },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
});
