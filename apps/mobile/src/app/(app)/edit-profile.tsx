import {
  BRAND,
  labelFor,
  nameChangeExpiresIdentity,
  offeredRoles,
  RIGHT_TO_WORK,
  seekerProfileSchema,
  type SeekerProfileInput,
  type AboutStyle,
  type AuState,
  type JobRole,
  type RightToWork,
} from '@salonstaff/shared';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, StyleSheet, View } from 'react-native';

import { AiButton } from '@/components/ai-button';
import { AiWriteSheet, draftTime } from '@/components/ai-write-sheet';
import { Button } from '@/components/button';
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
import { publishMyProfile, useMyProfile } from '@/hooks/use-my-profile';
import { useRequest } from '@/hooks/use-request';
import { useTheme } from '@/hooks/use-theme';
import { ApiProblem, api, errorMessage, type SeekerProfile } from '@/lib/api';
import { useAuth, useUser } from '@/lib/auth';
import { allowAiWriting } from '@/lib/ai-permission';
import { countHint, handleFrom, isHandle } from '@/lib/profile-details';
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
    // A new profile starts at 0, which the stepper shows as "Under a year": it can be saved as is.
    yearsExperience: String(p?.yearsExperience ?? 0),
    instagram: p?.instagram ?? '',
    tiktok: p?.tiktok ?? '',
    rightToWork: p?.rightToWork,
    openToWork: p?.openToWork ?? true,
  };
}

type Place = { suburb: string; state: AuState };

/** What each field is called on the form, to name the ones that need fixing. */
const FIELD_NAMES: Record<keyof Form, string> = {
  firstName: 'First name',
  lastName: 'Last name',
  headline: 'Headline',
  about: 'About',
  suburb: 'Suburb',
  state: 'Suburb',
  postcode: 'Postcode',
  roles: 'Roles',
  yearsExperience: 'Years of experience',
  instagram: 'Instagram',
  tiktok: 'TikTok',
  rightToWork: 'Right to work',
  openToWork: 'Open to work',
};

const NOT_A_HANDLE = 'Just your handle: letters, numbers, full stops and underscores';

/** "Check First name and Postcode." The message sits by Save, away from the fields, so it names them. */
function checkMessage(errors: FieldErrors): string {
  const names = [...new Set((Object.keys(errors) as (keyof Form)[]).map((k) => FIELD_NAMES[k]))];
  if (!names.length) return 'Check the highlighted fields.';
  const last = names.pop();
  return `Check ${names.length ? `${names.join(', ')} and ${last}` : last}.`;
}

/** Friendlier messages for zod's generic enum/number errors. */
const FALLBACK_MESSAGES: Partial<Record<keyof Form, string>> = {
  state: 'Enter your postcode to find your suburb',
  suburb: 'Enter your postcode to find your suburb',
  rightToWork: 'Choose your work rights',
  yearsExperience: 'Enter a whole number of years (0–60)',
  roles: `Pick between 1 and ${MAX_ROLES} roles`,
};

export default function EditProfileScreen() {
  const router = useRouter();
  const theme = useTheme();
  const user = useUser();
  const { refresh } = useAuth();

  const [initial] = useState<Form>(() => initialForm(user.profile));
  // Roles not retired, and any retired one their profile already has (D-72).
  const roleChoices = offeredRoles(user.jobRoles, user.profile?.roles);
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
  // Once we've checked their right to work, it isn't theirs to change here: the check is of that answer.
  const workRightsVerified = user.verification.rightToWork === 'verified' && !!user.profile;

  // Their postcode gives the suburb and state, as in setup: nothing to type but the postcode.
  const [found, setFound] = useState<{ postcode: string; places?: Place[]; problem?: string; missing?: boolean }>();
  const [lookups, setLookups] = useState(0);
  const postcodeComplete = /^\d{4}$/.test(form.postcode);
  const lookup = postcodeComplete && found?.postcode === form.postcode ? found : undefined;
  const looking = postcodeComplete && !lookup;
  const places = lookup?.places ?? [];
  const savedPostcode = initial.postcode;

  useEffect(() => {
    if (!postcodeComplete) return;
    const postcode = form.postcode;
    let alive = true;
    api
      .suburbsIn(postcode)
      .then(({ suburbs }) => {
        if (!alive) return;
        setFound({ postcode, places: suburbs });
        setForm((f) => {
          if (f.postcode !== postcode) return f;
          // The suburb they have stays (their saved one, or one already picked); else the only one is chosen.
          if (f.suburb && (postcode === savedPostcode || suburbs.some((s) => s.suburb === f.suburb)))
            return f;
          const only = suburbs.length === 1 ? suburbs[0] : undefined;
          return only ? { ...f, suburb: only.suburb, state: only.state } : f;
        });
      })
      .catch((err: unknown) => {
        if (!alive) return;
        const missing = err instanceof ApiProblem && err.status === 404;
        setFound({ postcode, missing, problem: missing ? 'We can’t find that postcode.' : errorMessage(err) });
      });
    return () => {
      alive = false;
    };
  }, [postcodeComplete, form.postcode, savedPostcode, lookups]);

  function setPostcode(text: string) {
    const postcode = text.replace(/\D/g, '').slice(0, 4);
    if (postcode === form.postcode) return;
    // A different postcode: its suburb has to be found again (their saved one comes back with its postcode).
    const back = postcode === initial.postcode;
    setForm((f) => ({
      ...f,
      postcode,
      suburb: back ? initial.suburb : '',
      state: back ? initial.state : undefined,
    }));
    setErrors((e) => ({ ...e, postcode: undefined, suburb: undefined, state: undefined }));
  }

  function choosePlace(place: Place) {
    setForm((f) => ({ ...f, suburb: place.suburb, state: place.state }));
    setErrors((e) => ({ ...e, suburb: undefined, state: undefined }));
  }

  /** A link to the profile, an @ or a space, typed or pasted, comes down to the handle. */
  function setHandle(key: 'instagram' | 'tiktok', text: string) {
    const handle = handleFrom(text);
    setForm((f) => ({ ...f, [key]: handle }));
    setErrors((e) => ({ ...e, [key]: isHandle(handle) ? undefined : NOT_A_HANDLE }));
  }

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
    setDraftError(null);
    // The first time, they agree to what's sent to Anthropic.
    if (!(await allowAiWriting(user.id))) return;
    setWriting(true);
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
      instagram: handleFrom(form.instagram),
      tiktok: handleFrom(form.tiktok),
      yearsExperience: form.yearsExperience.trim() === '' ? undefined : form.yearsExperience.trim(),
    };
    const parsed = seekerProfileSchema.safeParse(raw);
    const handles: FieldErrors = {
      ...(isHandle(raw.instagram) ? {} : { instagram: NOT_A_HANDLE }),
      ...(isHandle(raw.tiktok) ? {} : { tiktok: NOT_A_HANDLE }),
    };
    if (!parsed.success || Object.keys(handles).length) {
      const next: FieldErrors = { ...handles };
      for (const issue of parsed.success ? [] : parsed.error.issues) {
        const key = issue.path[0] as keyof Form | undefined;
        if (!key || next[key]) continue;
        const generic = issue.code === 'invalid_value' || issue.code === 'invalid_type';
        next[key] = ((generic || key === 'suburb') && FALLBACK_MESSAGES[key]) || issue.message;
      }
      setErrors(next);
      setFormError(checkMessage(next));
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
      publishMyProfile(await api.saveProfile(input));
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
        setFormError(`${errorMessage(err)}. ${checkMessage(next)}`);
      } else {
        setFormError(errorMessage(err));
      }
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
                maxLength={60}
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
                maxLength={60}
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
            hint={countHint(form.headline, 120)}
            error={errors.headline}
          />
          <TextField
            label="About"
            value={form.about}
            onChangeText={(v) => set('about', v)}
            placeholder="Your experience, specialties and what you’re looking for."
            multiline
            maxLength={2000}
            hint={countHint(form.about, 2000, true)}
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
            onChangeText={(v) => setHandle('instagram', v)}
            placeholder="yourhandle"
            autoCapitalize="none"
            autoCorrect={false}
            maxLength={60}
            error={errors.instagram}
          />
          <TextField
            label="TikTok (optional)"
            value={form.tiktok}
            onChangeText={(v) => setHandle('tiktok', v)}
            placeholder="yourhandle"
            autoCapitalize="none"
            autoCorrect={false}
            maxLength={60}
            error={errors.tiktok}
          />
        </Section>

        <Section title="Location">
          <TextField
            label="Postcode"
            value={form.postcode}
            onChangeText={setPostcode}
            keyboardType="number-pad"
            maxLength={4}
            autoComplete="postal-code"
            textContentType="postalCode"
            placeholder="3065"
            hint="Your suburb comes from it. Salons only see your suburb."
            error={errors.postcode ?? lookup?.problem}
            style={styles.postcode}
          />
          {looking ? <ActivityIndicator color={theme.brand} style={styles.start} /> : null}
          {lookup?.problem && !lookup.missing ? (
            <Button
              title="Try again"
              variant="ghost"
              size="sm"
              style={styles.start}
              onPress={() => {
                setFound(undefined);
                setLookups((n) => n + 1);
              }}
            />
          ) : null}
          {form.suburb && form.state ? (
            <View style={styles.place}>
              <Icon name="location" size={18} color={theme.brand} />
              <Text variant="bodyStrong">
                {form.suburb}, {form.state}
              </Text>
            </View>
          ) : !looking && (errors.suburb || errors.state) ? (
            <Text variant="caption" color="danger">
              {errors.suburb ?? errors.state}
            </Text>
          ) : null}
          {places.length > 1 ? (
            <>
              <FieldLabel label="Which suburb?" />
              <View style={styles.wrap}>
                {places.map((place) => (
                  <Chip
                    key={`${place.suburb}-${place.state}`}
                    label={
                      places.some((o) => o.state !== place.state)
                        ? `${place.suburb}, ${place.state}`
                        : place.suburb
                    }
                    selected={form.suburb === place.suburb && form.state === place.state}
                    onPress={() => choosePlace(place)}
                  />
                ))}
              </View>
            </>
          ) : null}
        </Section>

        <Section title="Work">
          <FieldLabel
            label={`Roles you’re after (${form.roles.length}/${MAX_ROLES})`}
            error={errors.roles}
          />
          <View style={styles.wrap}>
            {roleChoices.map((r) => {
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
          {workRightsVerified && form.rightToWork ? (
            <Card>
              <View style={styles.place}>
                <Icon name="verified" size={18} color={theme.success} />
                <Text variant="bodyStrong" style={styles.flex}>
                  {labelFor(RIGHT_TO_WORK, form.rightToWork)}
                </Text>
              </View>
              <Text variant="small" color="textSecondary">
                {`We’ve verified this, so it can’t be changed here. If your work rights have changed, email ${BRAND.supportEmail}.`}
              </Text>
            </Card>
          ) : (
            <RadioList
              options={RIGHT_TO_WORK}
              value={form.rightToWork}
              onChange={(v) => set('rightToWork', v)}
            />
          )}
        </Section>

        <Card style={styles.switchRow}>
          <View style={styles.flex}>
            <Text variant="bodyStrong">Open to work</Text>
          </View>
          <Switch
            value={form.openToWork}
            onValueChange={(v) => set('openToWork', v)}
            accessibilityLabel="Open to work"
          />
        </Card>

        {/* Save again down here, where a long form ends, with what's wrong beside it. */}
        <ErrorBanner message={formError} />
        <Button title="Save" disabled={!changed} loading={saving} onPress={() => void save()} />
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
  section: { gap: Spacing.three },
  row: { flexDirection: 'row', gap: Spacing.three },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  fieldLabel: { gap: 2 },
  inlineError: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  switchRow: { flexDirection: 'row', alignItems: 'center' },
  draft: { gap: Spacing.two },
  postcode: { alignSelf: 'flex-start', minWidth: 120 },
  start: { alignSelf: 'flex-start' },
  place: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
});
