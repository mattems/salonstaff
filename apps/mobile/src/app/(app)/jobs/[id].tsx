import { EMPLOYMENT_TYPES, labelFor } from '@salonstaff/shared';
import { Stack, useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { useToolbarIcon } from '@/components/header-items';
import { Icon, type IconName } from '@/components/icon';
import { JobCard } from '@/components/job-card';
import { CoverScrollView, SalonCover } from '@/components/salon-cover';
import { EmptyView, ErrorView, LoadingView, StaleBanner } from '@/components/state-views';
import { RichText } from '@/components/rich-text';
import { Text } from '@/components/text';
import { Spacing } from '@/constants/theme';
import { useRequest } from '@/hooks/use-request';
import { useTheme } from '@/hooks/use-theme';
import { ApiProblem, api, errorMessage, type JobAd, type JobViewer } from '@/lib/api';
import { useUser } from '@/lib/auth';
import { formatDate, timeAgo } from '@/lib/format';
import { noteJob, useJobMark } from '@/lib/job-marks';

/** The ad, or null when there's nothing at its address any more (taken down, or its salon left). */
async function jobAdOrGone(path: string): Promise<JobAd | null> {
  try {
    return await api.jobAd(path);
  } catch (err) {
    if (err instanceof ApiProblem && err.status === 404) return null;
    throw err;
  }
}

export default function JobDetailScreen() {
  const { path } = useLocalSearchParams<{ id: string; path: string }>();
  // Refetch on focus so `viewer` is fresh after applying or verifying.
  const router = useRouter();
  const seeker = useUser().kind === 'seeker';
  const { data: ad, error, loading, reload, setData } = useRequest(() => jobAdOrGone(path), {
    refetchOnFocus: true,
  });

  if (loading && ad === undefined) return <LoadingView />;
  if (error && ad === undefined) return <ErrorView message={error} onRetry={reload} />;
  if (ad === undefined) return null;
  // Gone (opened from an old application, say): said plainly, with nothing to try again.
  if (ad === null) {
    return (
      <EmptyView
        icon="jobs"
        title="This job is no longer listed"
        body="The salon has taken it down."
        actionLabel={seeker ? 'Find jobs' : undefined}
        onAction={seeker ? () => router.navigate('/') : undefined}
      />
    );
  }

  return (
    <JobDetailView
      ad={ad}
      stale={error}
      onRetry={reload}
      onSavedChange={(saved) =>
        setData((prev) => (prev ? { ...prev, viewer: { ...viewerOf(prev), saved } } : prev))
      }
    />
  );
}

/** Signed in, so the API always sends `viewer`; this only guards the type. */
function viewerOf(ad: JobAd): JobViewer {
  return (
    ad.viewer ?? {
      applied: false,
      applicationId: null,
      saved: false,
      canApply: false,
      blocker: 'login',
      reason: null,
    }
  );
}

type Cta = { label: string; href: Href; icon: IconName };

/** What the seeker needs to do before they can apply, from the API's `blocker`. */
function blockerCta(viewer: JobViewer): Cta | null {
  switch (viewer.blocker) {
    case 'profile':
      return { label: 'Complete profile', href: '/edit-profile', icon: 'edit' };
    case 'mobile':
      return { label: 'Add your mobile', href: '/add-mobile', icon: 'phone' };
    case 'qualification':
      return { label: 'Verify a qualification', href: '/verification', icon: 'qualification' };
    default:
      return null;
  }
}

function JobDetailView({
  ad,
  stale,
  onRetry,
  onSavedChange,
}: {
  ad: JobAd;
  /** The last refresh failed: what's shown is from before. */
  stale: string | null;
  onRetry: () => Promise<void>;
  onSavedChange: (saved: boolean) => void;
}) {
  const theme = useTheme();
  const user = useUser();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const savedIcon = useToolbarIcon('saved');
  const savedFillIcon = useToolbarIcon('savedFill');
  const moreIcon = useToolbarIcon('more');
  const reportIcon = useToolbarIcon('report');
  const job = ad.job;
  const viewer = viewerOf(ad);
  const [saving, setSaving] = useState(false);
  const pay = job.pay;
  // Their application, once sent, is known here before the ad is next loaded, so "Apply now" goes
  // at once.
  const mark = useJobMark({ id: job.id, applied: viewer.applied, saved: viewer.saved });
  const applied = mark.applied;
  const applicationId = mark.applicationId ?? (viewer.applied ? viewer.applicationId : null);
  const cta = !applied && !viewer.canApply ? blockerCta(viewer) : null;
  const closed = viewer.blocker === 'closed';
  // A salon's account reads ads but never applies or saves (D-61): no Save, no apply panel.
  const salonAccount = user.kind === 'salon' || viewer.blocker === 'salon_account';
  const posted = [
    job.publishedAt ? timeAgo(job.publishedAt) : null,
    !ad.closed && job.expiresAt ? `closes ${formatDate(job.expiresAt)}` : null,
  ]
    .filter(Boolean)
    .join(' · ');
  const years = user.profile?.yearsExperience;
  const short =
    job.minYearsExperience && years !== undefined && years < job.minYearsExperience;

  // The cards elsewhere follow what this page knows (applied, saved).
  const userId = user.id;
  const serverApplied = viewer.applied ? (viewer.applicationId ?? true) : false;
  useEffect(() => {
    noteJob(userId, job.id, { applied: serverApplied });
  }, [userId, job.id, serverApplied]);
  useEffect(() => {
    noteJob(userId, job.id, { saved: viewer.saved });
  }, [userId, job.id, viewer.saved]);

  async function toggleSave() {
    const next = !viewer.saved;
    onSavedChange(next);
    setSaving(true);
    try {
      const res = next ? await api.saveJob(job.id) : await api.unsaveJob(job.id);
      onSavedChange(res.saved);
    } catch (err) {
      onSavedChange(!next);
      Alert.alert('Couldn’t update saved jobs', errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <View style={styles.flex}>
      <Stack.Toolbar placement="right">
        {salonAccount ? null : (
          <Stack.Toolbar.Button
            icon={viewer.saved ? savedFillIcon : savedIcon}
            accessibilityLabel={viewer.saved ? 'Unsave' : 'Save'}
            disabled={saving}
            onPress={toggleSave}
          />
        )}
        <Stack.Toolbar.Menu icon={moreIcon} accessibilityLabel="More">
          <Stack.Toolbar.MenuAction
            icon={reportIcon}
            onPress={() =>
              router.push({
                pathname: '/inbox/report',
                params: { about: 'job', id: job.id, name: job.salon.name },
              })
            }>
            Report this job ad
          </Stack.Toolbar.MenuAction>
        </Stack.Toolbar.Menu>
      </Stack.Toolbar>
      <CoverScrollView cover={job.salon.heroUrl} statusBar contentContainerStyle={styles.scroll}>
        <SalonCover
          cover={job.salon.heroUrl}
          logo={job.salon.logoUrl}
          name={job.salon.name}
          verified={job.salon.verified}
          place={`${job.salon.suburb}, ${job.salon.state}`}
          // The salon's page, when it chose to link it from this ad (D-34).
          onPress={
            job.showSalonLink
              ? () =>
                  router.push({
                    pathname: '/salons/[id]',
                    params: { id: job.salon.id, path: job.salon.path },
                  })
              : undefined
          }
        />
        <View style={styles.content}>
          <StaleBanner message={stale} onRetry={onRetry} />
          <Text variant="name" accessibilityRole="header">
            {job.title}
          </Text>

          <Card style={styles.facts}>
            {pay ? (
              <Fact
                icon="pay"
                // A chair to rent costs them money: not shown as pay.
                label={job.employmentType === 'chair_rental' ? 'Rent you pay' : 'Pay'}
                value={pay}
              />
            ) : null}
            <Fact icon="location" label="Location" value={`${job.suburb}, ${job.state}`} />
            <Fact
              icon="jobs"
              label="Job type"
              value={labelFor(EMPLOYMENT_TYPES, job.employmentType)}
            />
            {/* A closed ad says so once, on the button below. */}
            {posted ? <Fact icon="time" label="Posted" value={posted} /> : null}
            {job.minYearsExperience ? (
              <Fact
                icon="badge"
                label="Experience"
                value={`${job.minYearsExperience}+ ${job.minYearsExperience === 1 ? 'year' : 'years'}`}
                // A heads-up, not a rule: they can still apply.
                note={
                  short && !applied && !ad.closed
                    ? `Your profile says ${years === 0 ? 'under a year' : years === 1 ? '1 year' : `${years} years`}. You can still apply: say why you’re a good fit in your note.`
                    : undefined
                }
              />
            ) : null}
            {job.requireQualification ? (
              <Fact icon="qualification" label="Qualification" value="Required" />
            ) : null}
          </Card>

          <Section title="About the role">
            <RichText source={job.description} style={styles.prose} />
          </Section>

          {job.requirements ? (
            <Section title="Requirements">
              <RichText source={job.requirements} style={styles.prose} />
            </Section>
          ) : null}

          {ad.otherJobs.length ? (
            <Section title={`More jobs at ${job.salon.name}`}>
              {ad.otherJobs.map((other) => (
                <JobCard key={other.id} job={other} showSalon={false} />
              ))}
            </Section>
          ) : null}

          {ad.closed && ad.similar.length ? (
            <Section title="Similar jobs">
              {ad.similar.map((similar) => (
                <JobCard key={similar.id} job={similar} />
              ))}
            </Section>
          ) : null}
        </View>
      </CoverScrollView>

      {salonAccount ? null : (
        <View
          style={[
            styles.bar,
            {
              backgroundColor: theme.surface,
              borderTopColor: theme.border,
              paddingBottom: insets.bottom + Spacing.three,
            },
          ]}>
          {!applied && !viewer.canApply && !closed ? (
            <View style={styles.blocker}>
              <Icon name="shield" size={18} color={theme.warning} />
              <Text variant="small" color="textSecondary" style={styles.flex}>
                {viewer.reason ?? 'You can’t apply for this job yet.'}
              </Text>
            </View>
          ) : null}
          {applied ? (
            <Button
              title="Applied · view application"
              icon="done"
              variant="secondary"
              onPress={() =>
                applicationId
                  ? router.push({ pathname: '/applications/[id]', params: { id: applicationId } })
                  : router.navigate('/applications')
              }
            />
          ) : viewer.canApply ? (
            <Button
              title="Apply now"
              onPress={() =>
                router.push({
                  pathname: '/apply/[id]',
                  params: {
                    id: job.id,
                    title: job.title,
                    salon: job.salon.name,
                    cover: job.salon.heroUrl ?? undefined,
                    logo: job.salon.logoUrl ?? undefined,
                  },
                })
              }
            />
          ) : cta ? (
            <Button title={cta.label} icon={cta.icon} onPress={() => router.push(cta.href)} />
          ) : (
            <Button title={closed ? 'Closed' : 'Apply now'} disabled />
          )}
        </View>
      )}
    </View>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      {/* A small label, as the Profile tab labels its groups (D-44), so the ad's words lead. */}
      <Text variant="overline" color="textMuted">
        {title}
      </Text>
      {children}
    </View>
  );
}

function Fact({
  icon,
  label,
  value,
  note,
}: {
  icon: IconName;
  label: string;
  value: string;
  note?: string;
}) {
  const theme = useTheme();
  return (
    <View style={styles.fact}>
      <Icon name={icon} size={18} color={theme.brand} />
      <View style={styles.flex}>
        <Text variant="caption" color="textMuted">
          {label}
        </Text>
        <Text variant="smallStrong">{value}</Text>
        {note ? (
          <Text variant="caption" color="textSecondary">
            {note}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  scroll: { paddingBottom: Spacing.seven },
  content: { paddingHorizontal: Spacing.five, paddingVertical: Spacing.four, gap: Spacing.four },
  facts: { gap: Spacing.four },
  fact: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  section: { gap: Spacing.two, marginTop: Spacing.two },
  prose: { fontSize: 15, lineHeight: 22 },
  bar: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: Spacing.five,
    paddingTop: Spacing.three,
    gap: Spacing.three,
  },
  blocker: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.two },
});
