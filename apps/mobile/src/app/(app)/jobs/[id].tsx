import { EMPLOYMENT_TYPES, labelFor } from '@salonstaff/shared';
import { Stack, useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { useToolbarIcon } from '@/components/header-items';
import { Icon, type IconName } from '@/components/icon';
import { JobCard } from '@/components/job-card';
import { CoverScrollView, SalonCover } from '@/components/salon-cover';
import { ErrorView, LoadingView } from '@/components/state-views';
import { Text } from '@/components/text';
import { Spacing } from '@/constants/theme';
import { useRequest } from '@/hooks/use-request';
import { useTheme } from '@/hooks/use-theme';
import { api, errorMessage, type JobAd, type JobViewer } from '@/lib/api';
import { formatDate, timeAgo } from '@/lib/format';

export default function JobDetailScreen() {
  const { path } = useLocalSearchParams<{ id: string; path: string }>();
  // Refetch on focus so `viewer` is fresh after applying or verifying.
  const { data: ad, error, loading, reload, setData } = useRequest(() => api.jobAd(path), {
    refetchOnFocus: true,
  });

  if (loading && !ad) return <LoadingView />;
  if (error && !ad) return <ErrorView message={error} onRetry={reload} />;
  if (!ad) return null;

  return (
    <JobDetailView
      ad={ad}
      onSavedChange={(saved) =>
        setData((prev) => (prev ? { ...prev, viewer: { ...viewerOf(prev), saved } } : prev))
      }
    />
  );
}

/** Signed in, so the API always sends `viewer`; this only guards the type. */
function viewerOf(ad: JobAd): JobViewer {
  return (
    ad.viewer ?? { applied: false, saved: false, canApply: false, blocker: 'login', reason: null }
  );
}

type Cta = { label: string; href: Href; icon: IconName };

/** What the seeker needs to do before they can apply, from the API's `blocker`. */
function blockerCta(viewer: JobViewer): Cta | null {
  switch (viewer.blocker) {
    case 'profile':
      return { label: 'Complete profile', href: '/edit-profile', icon: 'edit' };
    case 'mobile':
      return { label: 'Add your mobile', href: '/profile/security', icon: 'phone' };
    case 'qualification':
      return { label: 'Verify a qualification', href: '/verification', icon: 'qualification' };
    default:
      return null;
  }
}

function JobDetailView({ ad, onSavedChange }: { ad: JobAd; onSavedChange: (saved: boolean) => void }) {
  const theme = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const savedIcon = useToolbarIcon('saved');
  const savedFillIcon = useToolbarIcon('savedFill');
  const job = ad.job;
  const viewer = viewerOf(ad);
  const [saving, setSaving] = useState(false);
  const pay = job.pay;
  const cta = !viewer.applied && !viewer.canApply ? blockerCta(viewer) : null;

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
        <Stack.Toolbar.Button
          icon={viewer.saved ? savedFillIcon : savedIcon}
          accessibilityLabel={viewer.saved ? 'Unsave' : 'Save'}
          disabled={saving}
          onPress={toggleSave}
        />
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
          <Text variant="name" accessibilityRole="header">
            {job.title}
          </Text>

          <Card style={styles.facts}>
            {pay ? <Fact icon="pay" label="Pay" value={pay} /> : null}
            <Fact icon="location" label="Location" value={`${job.suburb}, ${job.state}`} />
            <Fact
              icon="jobs"
              label="Job type"
              value={labelFor(EMPLOYMENT_TYPES, job.employmentType)}
            />
            <Fact
              icon="time"
              label="Posted"
              value={
                ad.closed
                  ? 'Closed'
                  : [
                      job.publishedAt ? timeAgo(job.publishedAt) : null,
                      job.expiresAt ? `closes ${formatDate(job.expiresAt)}` : null,
                    ]
                      .filter(Boolean)
                      .join(' · ')
              }
            />
            {job.minYearsExperience ? (
              <Fact
                icon="badge"
                label="Experience"
                value={`${job.minYearsExperience}+ ${job.minYearsExperience === 1 ? 'year' : 'years'}`}
              />
            ) : null}
            {job.requireQualification ? (
              <Fact icon="qualification" label="Qualification" value="Required" />
            ) : null}
          </Card>

          <Section title="About the role">
            <Text color="textSecondary" style={styles.prose}>
              {job.description}
            </Text>
          </Section>

          {job.requirements ? (
            <Section title="Requirements">
              <Text color="textSecondary" style={styles.prose}>
                {job.requirements}
              </Text>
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

      <View
        style={[
          styles.bar,
          {
            backgroundColor: theme.surface,
            borderTopColor: theme.border,
            paddingBottom: insets.bottom + Spacing.three,
          },
        ]}>
        {!viewer.applied && !viewer.canApply ? (
          <View style={styles.blocker}>
            <Icon name="shield" size={18} color={theme.warning} />
            <Text variant="small" color="textSecondary" style={styles.flex}>
              {viewer.reason ?? 'You can’t apply for this job yet.'}
            </Text>
          </View>
        ) : null}
        {viewer.applied ? (
          <Button title="Applied" icon="done" variant="secondary" disabled />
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
          <Button title={viewer.blocker === 'closed' ? 'Closed' : 'Apply now'} disabled />
        )}
      </View>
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

function Fact({ icon, label, value }: { icon: IconName; label: string; value: string }) {
  const theme = useTheme();
  return (
    <View style={styles.fact}>
      <Icon name={icon} size={18} color={theme.brand} />
      <View style={styles.flex}>
        <Text variant="caption" color="textMuted">
          {label}
        </Text>
        <Text variant="smallStrong">{value}</Text>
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
