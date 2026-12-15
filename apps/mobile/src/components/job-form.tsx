import {
  AU_STATES,
  type AuState,
  EMPLOYMENT_TYPES,
  type EmploymentType,
  type JobRole,
  jobInputSchema,
  offeredRoles,
  type PayPeriod,
} from '@salonstaff/shared';
import { useRouter } from 'expo-router';
import { Fragment, type ReactNode, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { FIELD_ROW } from '@/components/date-field';
import { FormToolbar } from '@/components/form-toolbar';
import { HeaderTextButton } from '@/components/header-items';
import { Icon } from '@/components/icon';
import { PickerField } from '@/components/picker-field';
import { ProfilePhoto } from '@/components/profile-photo';
import { RadioList } from '@/components/radio-list';
import { RichTextField } from '@/components/rich-text-field';
import { Screen } from '@/components/screen';
import { SegmentedControl } from '@/components/segmented-control';
import { ErrorBanner } from '@/components/state-views';
import { RowDivider } from '@/components/swipe-row';
import { Switch } from '@/components/switch';
import { Text } from '@/components/text';
import { TextField } from '@/components/text-field';
import { Spacing } from '@/constants/theme';
import { useDiscardPrompt } from '@/hooks/use-discard-prompt';
import { useRequest } from '@/hooks/use-request';
import { useTheme } from '@/hooks/use-theme';
import {
  ApiProblem,
  api,
  errorMessage,
  type MySalonDetail,
  type SalonJob,
  type TeamMember,
} from '@/lib/api';
import { useUser } from '@/lib/auth';
import { formatDate } from '@/lib/format';
import { issuesOf, type FieldErrors } from '@/lib/form-errors';

const STATE_OPTIONS = AU_STATES.map((s) => ({ value: s.value, label: s.value }));
const PERIODS: { value: PayPeriod; label: string }[] = [
  { value: 'hour', label: 'Per hour' },
  { value: 'week', label: 'Per week' },
  { value: 'year', label: 'Per year' },
];

/** The form as typed: numbers as text, nothing chosen yet as undefined. */
type Draft = {
  title: string;
  role: JobRole | undefined;
  employmentType: EmploymentType | undefined;
  payMin: string;
  payMax: string;
  payPeriod: PayPeriod;
  hidePay: boolean;
  suburb: string;
  state: AuState | undefined;
  postcode: string;
  description: string;
  requirements: string;
  minYearsExperience: string;
  hideMinYearsExperience: boolean;
  requireQualification: boolean;
  showSalonLink: boolean;
  showOtherJobs: boolean;
  /** Null: everyone on the team, and anyone who joins later. */
  notifyUserIds: string[] | null;
};

const text = (n: number | null | undefined) => (n == null ? '' : String(n));

function draftOf(job: SalonJob | undefined, salon: MySalonDetail | undefined): Draft {
  return {
    title: job?.title ?? '',
    role: job?.role,
    employmentType: job?.employmentType,
    payMin: text(job?.payMin),
    payMax: text(job?.payMax),
    payPeriod: job?.payPeriod ?? 'hour',
    hidePay: job?.hidePay ?? false,
    // A new job starts at its salon's address.
    suburb: job?.suburb ?? salon?.suburb ?? '',
    state: job?.state ?? salon?.state,
    postcode: job?.postcode ?? salon?.postcode ?? '',
    description: job?.description ?? '',
    requirements: job?.requirements ?? '',
    minYearsExperience: text(job?.minYearsExperience),
    hideMinYearsExperience: job?.hideMinYearsExperience ?? false,
    requireQualification: job?.requireQualification ?? false,
    showSalonLink: job?.showSalonLink ?? true,
    showOtherJobs: job?.showOtherJobs ?? true,
    notifyUserIds: job?.notifyUserIds ?? null,
  };
}

const same = (a: Draft, b: Draft) => JSON.stringify(a) === JSON.stringify(b);

/**
 * How the salon can publish right now (D-32, D-76), in a line: its business's free period or
 * listings, or how a job gets paid for. The app takes no payments (D-55): that's the website.
 */
export function entitlementLine(salon: MySalonDetail): string {
  const e = salon.entitlement;
  if (e.via === 'free') return 'Posting jobs is free for now.';
  if (e.via === 'free_period' && salon.freeUntil) {
    return `Free listings until ${formatDate(salon.freeUntil)}.`;
  }
  if (e.via === 'credit') {
    return `${salon.listingCredits} listing${salon.listingCredits === 1 ? '' : 's'} left.`;
  }
  if (e.reason === 'suspended') return 'You can’t publish while the salon is suspended.';
  return salon.role === 'owner' || salon.canPay
    ? 'Each job is paid for as it’s published, on the website. Save it as a draft here, then pay and publish it there.'
    : 'An owner pays for each job. Save it and we’ll ask them to pay.';
}

/**
 * Posting a job, or changing one (D-20, D-54): the same fields as the website's job form, in
 * cards by what they're about. A new job asks which salon first when there are several, starts at
 * that salon's address, and is published or saved as a draft; a job being changed is saved.
 */
export function JobForm({
  salons,
  job,
  onSaved,
}: {
  /** The salons it can be for; one when changing a job (its own). */
  salons: MySalonDetail[];
  job?: SalonJob;
  onSaved: (job: SalonJob) => void;
}) {
  const router = useRouter();
  const editing = !!job;
  // Roles not retired, and the job's own if it's been retired since (D-72).
  const roleChoices = offeredRoles(useUser().jobRoles, job ? [job.role] : []);
  const [salonId, setSalonId] = useState<string | undefined>(
    job?.salon.id ?? (salons.length === 1 ? salons[0]?.id : undefined),
  );
  const salon = salons.find((s) => s.id === salonId);
  const [initial] = useState(() => draftOf(job, salon));
  const [draft, setDraft] = useState(initial);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [problem, setProblem] = useState<string | null>(null);
  const [saving, setSaving] = useState<'publish' | 'draft' | 'save' | 'ask' | null>(null);

  const changed = !same(draft, initial) || (!editing && !!salonId && salons.length > 1);
  const leave = useDiscardPrompt(changed && saving === null);

  const set = <K extends keyof Draft>(key: K) => (value: Draft[K]) =>
    setDraft((d) => ({ ...d, [key]: value }));

  function chooseSalon(id: string) {
    const next = salons.find((s) => s.id === id);
    const before = salons.find((s) => s.id === salonId);
    setSalonId(id);
    // The address follows the salon, unless it's been changed by hand.
    setDraft((d) =>
      next && (!before || (d.suburb === before.suburb && d.postcode === before.postcode))
        ? { ...d, suburb: next.suburb, state: next.state, postcode: next.postcode, notifyUserIds: null }
        : { ...d, notifyUserIds: null },
    );
  }

  /** The draft checked as the API will check it, or null with the errors shown. */
  function checked() {
    setProblem(null);
    const parsed = jobInputSchema.safeParse({
      ...draft,
      role: draft.role ?? '',
      employmentType: draft.employmentType ?? '',
      state: draft.state ?? '',
    });
    const chosen: FieldErrors = {
      ...(draft.role ? {} : { role: 'Choose the role' }),
      ...(draft.employmentType ? {} : { employmentType: 'Choose the job type' }),
      ...(draft.state ? {} : { state: 'Choose the state' }),
    };
    if (!parsed.success || Object.keys(chosen).length) {
      const next = { ...(parsed.success ? {} : issuesOf(parsed.error.issues)), ...chosen };
      setErrors(next);
      setProblem('Check the highlighted fields.');
      return null;
    }
    setErrors({});
    return parsed.data;
  }

  async function submit(kind: 'publish' | 'draft' | 'save' | 'ask') {
    if (!salonId) {
      setProblem('Choose the salon it’s for.');
      return;
    }
    const input = checked();
    if (!input) return;
    setSaving(kind);
    try {
      const saved = job
        ? await api.salon.updateJob(salonId, job.id, {
            ...input,
            // Blank clears these (left out would keep what's there).
            payMin: input.payMin ?? null,
            payMax: input.payMax ?? null,
            minYearsExperience: input.minYearsExperience ?? null,
            requirements: input.requirements ?? null,
            notifyUserIds: draft.notifyUserIds,
          })
        : await api.salon.createJob(salonId, {
            ...input,
            notifyUserIds: draft.notifyUserIds,
            publish: kind === 'publish',
          });
      // Saved as a draft, then the owners are asked to pay for its listing (D-76).
      if (kind === 'ask') await api.salon.askToPay(salonId, saved.id, 'single_listing');
      leave();
      onSaved(saved);
    } catch (err) {
      if (err instanceof ApiProblem && err.errors.length) {
        setErrors(Object.fromEntries(err.errors.map((e) => [e.path.split('.')[0], e.message])));
      }
      setProblem(errorMessage(err));
      setSaving(null);
    }
  }

  const canPublish = !!salon?.entitlement.ok;
  // Someone who can't pay, at a salon whose business needs a listing: they ask an owner (D-76).
  const mustAsk =
    !!salon &&
    !canPublish &&
    salon.entitlement.reason === 'needs_listing' &&
    salon.role !== 'owner' &&
    !salon.canPay;
  return (
    <Screen>
      {editing ? (
        <FormToolbar
          cancel
          ready={changed}
          busy={saving !== null}
          onSave={() => void submit('save')}
        />
      ) : (
        <HeaderTextButton
          placement="left"
          title="Cancel"
          onPress={() => router.back()}
          disabled={saving !== null}
        />
      )}

      {!editing && salons.length > 3 ? (
        <Section label="Which salon is it for?">
          <Card>
            <PickerField
              label="Salon"
              title="Which salon is it for?"
              placeholder="Choose a salon"
              value={salonId}
              options={salons
                .filter((s) => s.status === 'active')
                .map((s) => ({ value: s.id, label: `${s.name}, ${s.suburb}` }))}
              onChange={chooseSalon}
            />
          </Card>
        </Section>
      ) : !editing && salons.length > 1 ? (
        <Section label="Which salon is it for?">
          <RadioList
            options={salons.map((s) => ({
              value: s.id,
              label: s.name,
              description: `${s.suburb} ${s.state}`,
              disabled: s.status !== 'active',
            }))}
            value={salonId}
            onChange={chooseSalon}
          />
        </Section>
      ) : null}

      {salonId ? (
        <>
          <Section label="The job">
            <Card>
              <TextField
                label="Job title"
                value={draft.title}
                onChangeText={set('title')}
                placeholder="e.g. Senior colourist"
                maxLength={120}
                error={errors.title}
              />
              <PickerField
                label="Role"
                options={roleChoices}
                value={draft.role}
                onChange={set('role')}
                error={errors.role}
              />
              <PickerField
                label="Job type"
                options={EMPLOYMENT_TYPES}
                value={draft.employmentType}
                onChange={set('employmentType')}
                error={errors.employmentType}
              />
            </Card>
          </Section>

          <Section label="Pay (optional)">
            <Card>
              <View style={styles.pair}>
                <View style={styles.flex}>
                  <TextField
                    label="From ($)"
                    value={draft.payMin}
                    onChangeText={set('payMin')}
                    keyboardType="decimal-pad"
                    placeholder="38"
                    maxLength={9}
                    error={errors.payMin}
                  />
                </View>
                <View style={styles.flex}>
                  <TextField
                    label="To ($)"
                    value={draft.payMax}
                    onChangeText={set('payMax')}
                    keyboardType="decimal-pad"
                    placeholder="45"
                    maxLength={9}
                    error={errors.payMax}
                  />
                </View>
              </View>
              <SegmentedControl
                segments={PERIODS}
                value={draft.payPeriod}
                onChange={set('payPeriod')}
                accessibilityLabel="Pay per"
              />
              <SwitchRow
                label="Hide the pay on the ad"
                value={draft.hidePay}
                onChange={set('hidePay')}
              />
            </Card>
          </Section>

          <Section label="Where">
            <Card>
              <TextField
                label="Suburb"
                value={draft.suburb}
                onChangeText={set('suburb')}
                autoCapitalize="words"
                maxLength={80}
                error={errors.suburb}
              />
              <View style={styles.pair}>
                <View style={styles.flex}>
                  <PickerField
                    label="State"
                    options={STATE_OPTIONS}
                    value={draft.state}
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
            </Card>
          </Section>

          <Section label="The ad">
            <Card>
              <RichTextField
                label="About the role"
                value={draft.description}
                onChangeText={set('description')}
                placeholder="The job, your team, hours and perks."
                hint="No phone numbers, emails or links: people apply through Salon Staff."
                maxLength={8000}
                error={errors.description}
              />
              <RichTextField
                label="What you need (optional)"
                value={draft.requirements}
                onChangeText={set('requirements')}
                placeholder="Qualifications, skills, experience."
                maxLength={3000}
                error={errors.requirements}
              />
            </Card>
          </Section>

          <Section label="Experience">
            <Card>
              <TextField
                label="Minimum years of experience (optional)"
                value={draft.minYearsExperience}
                onChangeText={set('minYearsExperience')}
                keyboardType="number-pad"
                maxLength={2}
                error={errors.minYearsExperience}
              />
              <SwitchRow
                label="Hide the minimum on the ad"
                value={draft.hideMinYearsExperience}
                onChange={set('hideMinYearsExperience')}
              />
              <SwitchRow
                label="Applicants need a verified qualification"
                value={draft.requireQualification}
                onChange={set('requireQualification')}
              />
            </Card>
          </Section>

          <Section label="On the ad">
            <Card>
              <SwitchRow
                label="Link to your salon’s page"
                value={draft.showSalonLink}
                onChange={set('showSalonLink')}
              />
              <SwitchRow
                label="Show your salon’s other jobs"
                value={draft.showOtherJobs}
                onChange={set('showOtherJobs')}
              />
            </Card>
          </Section>

          <NotifyCard
            salonId={salonId}
            value={draft.notifyUserIds}
            onChange={set('notifyUserIds')}
          />

          <ErrorBanner message={problem} />

          {editing ? (
            <Button
              title="Save changes"
              loading={saving === 'save'}
              disabled={!changed || saving !== null}
              onPress={() => void submit('save')}
            />
          ) : salon ? (
            <View style={styles.actions}>
              <Text variant="small" color="textSecondary">
                {entitlementLine(salon)}
              </Text>
              {mustAsk ? (
                <Button
                  title="Save and ask an owner to pay"
                  loading={saving === 'ask'}
                  disabled={saving !== null}
                  onPress={() => void submit('ask')}
                />
              ) : (
                <Button
                  title="Publish"
                  loading={saving === 'publish'}
                  disabled={!canPublish || saving !== null}
                  onPress={() => void submit('publish')}
                />
              )}
              <Button
                title="Save as draft"
                variant="outline"
                loading={saving === 'draft'}
                disabled={saving !== null}
                onPress={() => void submit('draft')}
              />
            </View>
          ) : null}
        </>
      ) : null}
    </Screen>
  );
}

function Section({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <Text variant="overline" color="textMuted" style={styles.sectionLabel}>
        {label}
      </Text>
      {children}
    </View>
  );
}

function SwitchRow({
  label,
  value,
  onChange,
}: {
  label: string;
  value: boolean;
  onChange: (value: boolean) => void;
}) {
  const theme = useTheme();
  return (
    <View style={[FIELD_ROW, { backgroundColor: theme.surface, borderColor: theme.border }]}>
      <Text style={styles.flex}>{label}</Text>
      <Switch value={value} onValueChange={onChange} accessibilityLabel={label} />
    </View>
  );
}

/**
 * Who on the team hears about new applications for the job (D-11): everyone (and anyone who joins
 * later), or the people ticked. Shown only when there's more than one person to choose from.
 */
function NotifyCard({
  salonId,
  value,
  onChange,
}: {
  salonId: string;
  value: string[] | null;
  onChange: (value: string[] | null) => void;
}) {
  const theme = useTheme();
  const { data, loading } = useRequest(() => api.salon.salonTeam(salonId), { key: salonId });
  const members = data?.members ?? [];
  const you = members.find((m) => m.you);

  if (loading && !data) {
    return (
      <Section label="Email new applications to">
        <ActivityIndicator color={theme.brand} />
      </Section>
    );
  }
  if (members.length < 2) return null;
  const everyone = value === null;
  const toggle = (member: TeamMember) => {
    const ids = value ?? [];
    onChange(
      ids.includes(member.userId) ? ids.filter((id) => id !== member.userId) : [...ids, member.userId],
    );
  };
  return (
    <Section label="Email new applications to">
      <Card>
        <SwitchRow
          label="Everyone on the team"
          value={everyone}
          onChange={(on) => onChange(on ? null : you ? [you.userId] : [])}
        />
        {everyone ? (
          <Text variant="caption" color="textMuted">
            And anyone who joins later.
          </Text>
        ) : (
          <View style={[styles.people, { borderColor: theme.border }]}>
            {members.map((member, i) => {
              const ticked = value?.includes(member.userId) ?? false;
              const name = member.name || member.email || 'Someone';
              return (
                <Fragment key={member.userId}>
                  {i > 0 ? <RowDivider /> : null}
                  <Pressable
                    onPress={() => toggle(member)}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: ticked }}
                    accessibilityLabel={name}
                    style={({ pressed }) => [styles.person, { opacity: pressed ? 0.6 : 1 }]}>
                    <ProfilePhoto photoUrl={member.photoUrl} fallback={name} size={32} />
                    <Text style={styles.flex} numberOfLines={1}>
                      {name}
                      {member.you ? ' (you)' : ''}
                    </Text>
                    <Icon
                      name={ticked ? 'done' : 'circle'}
                      size={22}
                      color={ticked ? theme.brand : theme.textMuted}
                    />
                  </Pressable>
                </Fragment>
              );
            })}
          </View>
        )}
      </Card>
    </Section>
  );
}

/**
 * A new job that went live: say so, as the website's toast does. A draft needs no word: its page
 * opens marked Draft, with Publish beside Edit.
 */
export function announceSaved(job: SalonJob, editing: boolean) {
  if (editing || job.status !== 'published') return;
  Alert.alert('Your job is live', 'Job seekers can find it and apply now.');
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  section: { gap: 0 },
  sectionLabel: { paddingHorizontal: Spacing.one, paddingBottom: Spacing.two + 2 },
  pair: { flexDirection: 'row', gap: Spacing.three },
  actions: { gap: Spacing.three },
  people: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 12, overflow: 'hidden' },
  person: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    minHeight: 52,
    paddingHorizontal: Spacing.three,
  },
});
