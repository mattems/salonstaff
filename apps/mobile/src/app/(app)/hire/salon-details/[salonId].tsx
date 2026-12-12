import { AU_STATES, type AuState, salonSchema } from '@salonstaff/shared';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { type ReactNode, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Card } from '@/components/card';
import { FormToolbar } from '@/components/form-toolbar';
import { PickerField } from '@/components/picker-field';
import { Screen } from '@/components/screen';
import { ErrorBanner, ErrorView, LoadingView } from '@/components/state-views';
import { Text } from '@/components/text';
import { TextField } from '@/components/text-field';
import { Spacing } from '@/constants/theme';
import { useDiscardPrompt } from '@/hooks/use-discard-prompt';
import { useRequest } from '@/hooks/use-request';
import { ApiProblem, api, errorMessage, type MySalonDetail } from '@/lib/api';
import { type FieldErrors, issuesOf } from '@/lib/form-errors';
import { useSalons } from '@/lib/salons';

const STATE_OPTIONS = AU_STATES.map((s) => ({ value: s.value, label: s.value }));

type Draft = {
  name: string;
  abn: string;
  contactName: string;
  phone: string;
  suburb: string;
  state: AuState;
  postcode: string;
  website: string;
  instagram: string;
  tiktok: string;
  about: string;
};

function draftOf(salon: MySalonDetail): Draft {
  return {
    name: salon.name,
    abn: salon.abn ?? '',
    contactName: salon.contactName ?? '',
    phone: salon.phone ?? '',
    suburb: salon.suburb,
    state: salon.state,
    postcode: salon.postcode,
    website: salon.website ?? '',
    instagram: salon.instagram ?? '',
    tiktok: salon.tiktok ?? '',
    about: salon.about ?? '',
  };
}

/** A salon's details, as on the website's salon area (owners only). */
export default function SalonDetailsScreen() {
  const { salonId } = useLocalSearchParams<{ salonId: string }>();
  const { data: salon, error, loading, reload } = useRequest(() => api.salon.salon(salonId), {
    key: salonId,
  });
  if (loading && !salon) return <LoadingView />;
  if (error && !salon) return <ErrorView message={error} onRetry={reload} />;
  if (!salon) return null;
  return <DetailsForm salon={salon} />;
}

function DetailsForm({ salon }: { salon: MySalonDetail }) {
  const router = useRouter();
  const { refreshSalons } = useSalons();
  const [initial] = useState(() => draftOf(salon));
  const [draft, setDraft] = useState(initial);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [problem, setProblem] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const changed = (Object.keys(draft) as (keyof Draft)[]).some((k) => draft[k] !== initial[k]);
  const leave = useDiscardPrompt(changed && !saving);

  const set = (key: keyof Draft) => (value: string) => setDraft((d) => ({ ...d, [key]: value }));

  async function save() {
    setProblem(null);
    const parsed = salonSchema.safeParse(draft);
    if (!parsed.success) {
      setErrors(issuesOf(parsed.error.issues));
      setProblem('Check the highlighted fields.');
      return;
    }
    setErrors({});
    setSaving(true);
    try {
      await api.salon.updateSalon(salon.id, {
        ...parsed.data,
        // A blank optional field clears it (left out would keep what's there).
        website: parsed.data.website ?? null,
        instagram: parsed.data.instagram ?? null,
        tiktok: parsed.data.tiktok ?? null,
        about: parsed.data.about ?? null,
      });
      void refreshSalons();
      leave();
      router.back();
    } catch (err) {
      if (err instanceof ApiProblem && err.errors.length) {
        setErrors(Object.fromEntries(err.errors.map((e) => [e.path.split('.')[0], e.message])));
      }
      setProblem(errorMessage(err));
      setSaving(false);
    }
  }

  return (
    <Screen>
      <FormToolbar cancel ready={changed} busy={saving} onSave={() => void save()} />
      <ErrorBanner message={problem} />

      <Section label="The salon">
        <TextField
          label="Salon name"
          value={draft.name}
          onChangeText={set('name')}
          maxLength={120}
          error={errors.name}
        />
        <TextField
          label="ABN"
          value={draft.abn}
          onChangeText={set('abn')}
          keyboardType="number-pad"
          maxLength={14}
          hint="11 digits. We check it on the Australian Business Register."
          error={errors.abn}
        />
      </Section>

      <Section label="Contact">
        <TextField
          label="Contact name"
          value={draft.contactName}
          onChangeText={set('contactName')}
          autoComplete="name"
          maxLength={120}
          error={errors.contactName}
        />
        <TextField
          label="Phone"
          value={draft.phone}
          onChangeText={set('phone')}
          keyboardType="phone-pad"
          autoComplete="tel"
          maxLength={20}
          error={errors.phone}
        />
      </Section>

      <Section label="Where">
        <TextField
          label="Suburb"
          value={draft.suburb}
          onChangeText={set('suburb')}
          maxLength={80}
          error={errors.suburb}
        />
        <View style={styles.pair}>
          <View style={styles.flex}>
            <PickerField
              label="State"
              value={draft.state}
              options={STATE_OPTIONS}
              onChange={set('state')}
              error={errors.state}
            />
          </View>
          <View style={styles.flex}>
            <TextField
              label="Postcode"
              value={draft.postcode}
              onChangeText={set('postcode')}
              keyboardType="number-pad"
              maxLength={4}
              error={errors.postcode}
            />
          </View>
        </View>
      </Section>

      <Section label="Online (optional)">
        <TextField
          label="Website"
          value={draft.website}
          onChangeText={set('website')}
          placeholder="https://"
          keyboardType="url"
          autoCapitalize="none"
          autoCorrect={false}
          maxLength={200}
          error={errors.website}
        />
        <TextField
          label="Instagram"
          value={draft.instagram}
          onChangeText={set('instagram')}
          placeholder="yoursalon"
          autoCapitalize="none"
          autoCorrect={false}
          maxLength={60}
          error={errors.instagram}
        />
        <TextField
          label="TikTok"
          value={draft.tiktok}
          onChangeText={set('tiktok')}
          placeholder="yoursalon"
          autoCapitalize="none"
          autoCorrect={false}
          maxLength={60}
          error={errors.tiktok}
        />
      </Section>

      <Section label="About (optional)">
        <TextField
          label="About the salon"
          value={draft.about}
          onChangeText={set('about')}
          multiline
          maxLength={2000}
          hint="On your salon’s page."
          error={errors.about}
        />
      </Section>
    </Screen>
  );
}

function Section({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View>
      <Text variant="overline" color="textMuted" style={styles.label}>
        {label}
      </Text>
      <Card>{children}</Card>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  pair: { flexDirection: 'row', gap: Spacing.three },
  label: { paddingHorizontal: Spacing.one, paddingBottom: Spacing.two + 2 },
});
