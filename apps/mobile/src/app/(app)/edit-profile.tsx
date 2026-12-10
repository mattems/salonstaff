import {
  AU_STATES,
  JOB_ROLES,
  nameChangeExpiresIdentity,
  RIGHT_TO_WORK,
  seekerProfileSchema,
  type SeekerProfileInput,
  type AboutStyle,
  type AuState,
  type JobRole,
  type RightToWork,
} from '@salonstaff/shared';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';

import { AiButton } from '@/components/ai-button';
import { AiWriteSheet, draftTime } from '@/components/ai-write-sheet';
import { Card } from '@/components/card';
import { Chip } from '@/components/chip';
import { Icon } from '@/components/icon';
import { RadioList } from '@/components/radio-list';
import { Screen } from '@/components/screen';
import { ErrorBanner } from '@/components/state-views';
import { Switch } from '@/components/switch';
import { Text } from '@/components/text';
import { TextField } from '@/components/text-field';
import { YearsStepper } from '@/components/years-stepper';
import { Spacing } from '@/constants/theme';
import { FormToolbar } from '@/components/form-toolbar';
import { useDiscardPrompt } from '@/hooks/use-discard-prompt';
import { useMyProfile } from '@/hooks/use-my-profile';
import { useRequest } from '@/hooks/use-request';
import { useTheme } from '@/hooks/use-theme';
import { ApiProblem, api, errorMessage, type SeekerProfile } from '@/lib/api';
import { useAuth, useUser } from '@/lib/auth';
import { aboutDraftOfMyProfile } from '@/lib/profile-strength';

const MAX_ROLES = 6;

type Form = {
  firstName: string;
  lastName: string;
  headline: string;
  about: string;
  suburb: string;
  state: AuState | undefined;
  postcode: string;
  roles: JobRole[];
  yearsExperience: string;
  instagram: string;
  tiktok: string;
  rightToWork: RightToWork | undefined;
  openToWork: boolean;
};

type FieldErrors = Partial<Record<keyof Form, string>>;

function initialForm(p: SeekerProfile | null): Form {
  return {
    firstName: p?.firstName ?? '',
    lastName: p?.lastName ?? '',
    headline: p?.headline ?? '',
    about: p?.about ?? '',
    suburb: p?.suburb ?? '',
    state: p?.state,
    postcode: p?.postcode ?? '',
    roles: p?.roles ?? [],
    yearsExperience: p ? String(p.yearsExperience) : '',
    instagram: p?.instagram ?? '',
    tiktok: p?.tiktok ?? '',
    rightToWork: p?.rightToWork,
    openToWork: p?.openToWork ?? true,
  };
}

/** Friendlier messages for zod's generic enum/number errors. */
const FALLBACK_MESSAGES: Partial<Record<keyof Form, string>> = {
  state: 'Choose your state',
  rightToWork: 'Choose your work rights',
  yearsExperience: 'Enter a whole number of years (0–60)',
  roles: `Pick between 1 and ${MAX_ROLES} roles`,
};

export default function EditProfileScreen() {
  const router = useRouter();
  const user = useUser();
  const { refresh } = useAuth();

  const [initial] = useState<Form>(() => initialForm(user.profile));
  const [form, setForm] = useState<Form>(initial);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  // The whole profile, for whether AI can write the headline and about from it (D-26).
  const full = useMyProfile().data;
  const draftable = full ? aboutDraftOfMyProfile(full) : null;
  const [aiSheet, setAiSheet] = useState(false);
  const [aiStyle, setAiStyle] = useState<AboutStyle>('neutral');
  // When AI can next write them (D-26): the API's answer, or the time the draft just written
  // gave. Undefined while checking, null if now (or if checking failed: writing says why).
  const aiStatus = useRequest(api.aboutDraftStatus);
  const [aiDraftedNext, setAiDraftedNext] = useState<string | null>(null);
  const aiAvailableAt =
    aiDraftedNext ?? (aiStatus.error ? null : aiStatus.data && aiStatus.data.availableAt);
  const [writing, setWriting] = useState(false);
  const [draftError, setDraftError] = useState<string | null>(null);
  const changed = JSON.stringify(form) !== JSON.stringify(initial);
  const leave = useDiscardPrompt(changed);

  function set<K extends keyof Form>(key: K, value: Form[K]) {
    setForm((f) => ({ ...f, [key]: value }));
    if (errors[key]) setErrors((e) => ({ ...e, [key]: undefined }));
  }

  function toggleRole(role: JobRole) {
    const has = form.roles.includes(role);
    if (!has && form.roles.length >= MAX_ROLES) return;
    set('roles', has ? form.roles.filter((r) => r !== role) : [...form.roles, role]);
  }

  function writeWithAi() {
    setDraftError(null);
    setAiSheet(true);
    void aiStatus.reload();
  }

  async function writeDraft() {
    setWriting(true);
    setDraftError(null);
    try {
      const draft = await api.writeAboutDraft(aiStyle);
      set('headline', draft.headline);
      set('about', draft.about);
      setAiDraftedNext(draft.availableAt);
      setAiSheet(false);
    } catch (err) {
      setDraftError(
        err instanceof ApiProblem && err.hint ? `${errorMessage(err)}. ${err.hint}` : errorMessage(err),
      );
    } finally {
      setWriting(false);
    }
  }

  async function save() {
    setFormError(null);
    const raw = {
      ...form,
      instagram: form.instagram.trim().replace(/^@+/, ''),
      tiktok: form.tiktok.trim().replace(/^@+/, ''),
      yearsExperience: form.yearsExperience.trim() === '' ? undefined : form.yearsExperience.trim(),
    };
    const parsed = seekerProfileSchema.safeParse(raw);
    if (!parsed.success) {
      const next: FieldErrors = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as keyof Form | undefined;
        if (!key || next[key]) continue;
        const generic = issue.code === 'invalid_value' || issue.code === 'invalid_type';
        next[key] = (generic && FALLBACK_MESSAGES[key]) || issue.message;
      }
      setErrors(next);
      setFormError('Check the highlighted fields.');
      return;
    }

    const before = user.profile;
    const expiresId =
      user.verification.identity === 'verified' &&
      !!before &&
      nameChangeExpiresIdentity(before, parsed.data);
    if (expiresId) {
      Alert.alert(
        'Verify your ID again?',
        `Your ID matches ${before.firstName} ${before.lastName}. Salons won’t see you as verified until you verify again.`,
        [
          { text: 'Keep my name', style: 'cancel' },
          { text: 'Change it', style: 'destructive', onPress: () => void persist(parsed.data, true) },
        ],
      );
      return;
    }
    await persist(parsed.data, false);
  }

  async function persist(input: SeekerProfileInput, expiresId: boolean) {
    setSaving(true);
    try {
      await api.saveProfile(input);
      await refresh();
      leave();
      if (expiresId) router.replace('/verification');
      else router.back();
    } catch (err) {
      if (err instanceof ApiProblem && err.errors.length) {
        const next: FieldErrors = {};
        for (const { path, message } of err.errors) {
          const key = path.split('.')[0] as keyof Form;
          next[key] ??= message;
        }
        setErrors(next);
      }
      setFormError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    // One view round the form and its sheet, as on Jobs: with the sheet beside the form at the top,
    // iOS no longer fitted the form under the header and above the home bar.
    <View style={styles.flex}>
      <Screen>
        <FormToolbar ready={changed} busy={saving} onSave={save} />
        <ErrorBanner message={formError} />

        <Section title="About you">
          <View style={styles.row}>
            <View style={styles.flex}>
              <TextField
                label="First name"
                value={form.firstName}
                onChangeText={(v) => set('firstName', v)}
                autoComplete="given-name"
                textContentType="givenName"
                error={errors.firstName}
              />
            </View>
            <View style={styles.flex}>
              <TextField
                label="Last name"
                value={form.lastName}
                onChangeText={(v) => set('lastName', v)}
                autoComplete="family-name"
                textContentType="familyName"
                error={errors.lastName}
              />
            </View>
          </View>
          <TextField
            label="Headline"
            value={form.headline}
            onChangeText={(v) => set('headline', v)}
            placeholder="e.g. Senior colourist"
            maxLength={120}
            error={errors.headline}
          />
          <TextField
            label="About"
            value={form.about}
            onChangeText={(v) => set('about', v)}
            placeholder="Your experience, specialties and what you’re looking for."
            multiline
            maxLength={2000}
            error={errors.about}
          />
          {draftable ? (
            <View style={styles.draft}>
              <AiButton
                title="Write with AI"
                onPress={writeWithAi}
                // Used in the last 24 hours (the API gives a time only while it's still to come).
                // Not before the profile's ready, so the sheet can say what's still to add.
                disabled={draftable.ready && !!aiAvailableAt}
              />
              {draftable.ready && aiAvailableAt ? (
                <Text variant="caption" color="textMuted">
                  You can use it again {draftTime(aiAvailableAt)}.
                </Text>
              ) : null}
            </View>
          ) : null}
          <TextField
            label="Instagram (optional)"
            value={form.instagram}
            onChangeText={(v) => set('instagram', v)}
            placeholder="@yourhandle"
            autoCapitalize="none"
            autoCorrect={false}
            maxLength={60}
            error={errors.instagram}
          />
          <TextField
            label="TikTok (optional)"
            value={form.tiktok}
            onChangeText={(v) => set('tiktok', v)}
            placeholder="@yourhandle"
            autoCapitalize="none"
            autoCorrect={false}
            maxLength={60}
            error={errors.tiktok}
          />
        </Section>

        <Section title="Location">
          <View style={styles.row}>
            <View style={styles.grow2}>
              <TextField
                label="Suburb"
                value={form.suburb}
                onChangeText={(v) => set('suburb', v)}
                autoComplete="postal-address-locality"
                error={errors.suburb}
              />
            </View>
            <View style={styles.flex}>
              <TextField
                label="Postcode"
                value={form.postcode}
                onChangeText={(v) => set('postcode', v.replace(/\D/g, ''))}
                keyboardType="number-pad"
                maxLength={4}
                autoComplete="postal-code"
                error={errors.postcode}
              />
            </View>
          </View>
          <FieldLabel label="State" error={errors.state} />
          <View style={styles.wrap}>
            {AU_STATES.map((s) => (
              <Chip
                key={s.value}
                label={s.value}
                selected={form.state === s.value}
                onPress={() => set('state', s.value)}
              />
            ))}
          </View>
        </Section>

        <Section title="Work">
          <FieldLabel
            label={`Roles you’re after (${form.roles.length}/${MAX_ROLES})`}
            error={errors.roles}
          />
          <View style={styles.wrap}>
            {JOB_ROLES.map((r) => {
              const selected = form.roles.includes(r.value);
              return (
                <Chip
                  key={r.value}
                  label={r.label}
                  selected={selected}
                  disabled={!selected && form.roles.length >= MAX_ROLES}
                  onPress={() => toggleRole(r.value)}
                />
              );
            })}
          </View>
          <YearsStepper
            years={Number(form.yearsExperience) || 0}
            onChange={(years) => set('yearsExperience', String(years))}
          />
        </Section>

        <Section title="Right to work in Australia">
          {errors.rightToWork ? (
            <Text variant="caption" color="danger">
              {errors.rightToWork}
            </Text>
          ) : null}
          <RadioList
            options={RIGHT_TO_WORK}
            value={form.rightToWork}
            onChange={(v) => set('rightToWork', v)}
          />
        </Section>

        <Card style={styles.switchRow}>
          <View style={styles.flex}>
            <Text variant="bodyStrong">Open to work</Text>
          </View>
          <Switch
            value={form.openToWork}
            onValueChange={(v) => set('openToWork', v)}
          />
        </Card>
      </Screen>
      <AiWriteSheet
        visible={aiSheet}
        todo={draftable?.todo ?? []}
        onTodo={(item) => {
          setAiSheet(false);
          router.push(item.href);
        }}
        style={aiStyle}
        onStyle={setAiStyle}
        replaces={!!(form.headline.trim() || form.about.trim())}
        availableAt={aiAvailableAt}
        writing={writing}
        error={draftError}
        onWrite={() => void writeDraft()}
        onClose={() => setAiSheet(false)}
      />
    </View>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <Text variant="overline" color="textMuted">
        {title}
      </Text>
      {children}
    </View>
  );
}

function FieldLabel({ label, error }: { label: string; error?: string }) {
  const theme = useTheme();
  return (
    <View style={styles.fieldLabel}>
      <Text variant="smallStrong" color="textSecondary">
        {label}
      </Text>
      {error ? (
        <View style={styles.inlineError}>
          <Icon name="error" size={12} color={theme.danger} />
          <Text variant="caption" color="danger">
            {error}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  grow2: { flex: 2 },
  section: { gap: Spacing.three },
  row: { flexDirection: 'row', gap: Spacing.three },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  fieldLabel: { gap: 2 },
  inlineError: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  switchRow: { flexDirection: 'row', alignItems: 'center' },
  draft: { gap: Spacing.two },
});
