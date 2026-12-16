import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { Fragment, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { useToolbarIcon } from '@/components/header-items';
import { JobRow, SalonChips } from '@/components/salon';
import { Screen } from '@/components/screen';
import { SegmentedControl } from '@/components/segmented-control';
import { EmptyView, ErrorView, LoadingView } from '@/components/state-views';
import { Stat, StatRow } from '@/components/stat-row';
import { RowDivider } from '@/components/swipe-row';
import { Spacing } from '@/constants/theme';
import { useRequest } from '@/hooks/use-request';
import { api, type SalonJob } from '@/lib/api';
import { useUser } from '@/lib/auth';
import { useSalons } from '@/lib/salons';

type Show = 'live' | 'drafts' | 'ended';

const SHOWS: { value: Show; label: string }[] = [
  { value: 'live', label: 'Live' },
  { value: 'drafts', label: 'Drafts' },
  { value: 'ended', label: 'Ended' },
];

const MATCHES: Record<Show, (job: SalonJob) => boolean> = {
  live: (job) => job.status === 'published',
  drafts: (job) => job.status === 'draft',
  ended: (job) => job.status === 'closed' || job.status === 'expired',
};

const EMPTY: Record<Show, { title: string; body: string }> = {
  live: { title: 'No live jobs', body: 'Post a job and it’s live for job seekers straight away.' },
  drafts: { title: 'No drafts', body: 'Jobs you save without publishing wait here.' },
  ended: { title: 'No ended jobs', body: 'Closed jobs and listings that ran out show here.' },
};

/**
 * Every job at every salon you're on (D-20): new applicants, unread replies and live jobs at the
 * top, then the jobs: live, drafts and ended. Jobs are posted here (+ in the header) and changed
 * from their own screen. A salon account with no salon yet is asked to add it (D-61).
 */
export default function HiringScreen() {
  const router = useRouter();
  const user = useUser();
  const addIcon = useToolbarIcon('add');
  const { salons, salonUnread, business } = useSalons();
  // Opened on one salon from its screen.
  const { salon } = useLocalSearchParams<{ salon?: string }>();
  const [salonId, setSalonId] = useState<string | undefined>(salon);
  const [opened, setOpened] = useState(salon);
  if (opened !== salon) {
    setOpened(salon);
    if (salon) setSalonId(salon);
  }
  const [show, setShow] = useState<Show>('live');
  // Only the jobs: listing applicants would mark the new ones viewed.
  // The business you're working in (D-76).
  const { data, error, loading, refreshing, reload, refresh } = useRequest(
    () => api.salon.jobs(business?.id),
    { key: business?.id, refetchOnFocus: true },
  );

  if (!user.salons.length) {
    // A claim with staff (D-22) or the salon's owners (D-62): nothing to run until it's decided.
    const waiting = user.pendingClaims.find((claim) => claim.status !== 'pending_email');
    return waiting ? (
      <EmptyView
        icon="store"
        title={
          waiting.status === 'pending_owners'
            ? `We’ve asked ${waiting.salon.name}’s owners`
            : `We’re checking your claim to ${waiting.salon.name}`
        }
        body={
          waiting.status === 'pending_owners'
            ? 'One of them needs to say yes. We’ll email you when they do, then you can post its jobs here.'
            : 'We’ll email you once it’s decided, then you can post its jobs here.'
        }
        actionLabel="Add another salon"
        onAction={() => router.push('/salon-setup')}
      />
    ) : (
      <EmptyView
        icon="store"
        title="Add your salon"
        body="Find it in the directory and claim it, or add it. Then post its jobs here."
        actionLabel="Add your salon"
        onAction={() => router.push('/salon-setup')}
      />
    );
  }
  if (loading && !data) return <LoadingView />;
  if (error && !data) return <ErrorView message={error} onRetry={reload} />;

  const all = (data?.items ?? []).filter((job) => !salonId || job.salon.id === salonId);
  const jobs = all.filter(MATCHES[show]);
  const counts = {
    live: all.filter(MATCHES.live).length,
    drafts: all.filter(MATCHES.drafts).length,
    ended: all.filter(MATCHES.ended).length,
  };
  const postJob = () =>
    router.push({ pathname: '/hire/new-job', params: salonId ? { salonId } : {} });

  return (
    <Screen refreshing={refreshing} onRefresh={refresh}>
      <Stack.Toolbar placement="right">
        <Stack.Toolbar.Button icon={addIcon} accessibilityLabel="Post a job" onPress={postJob} />
      </Stack.Toolbar>

      <StatRow>
        <Stat
          value={all.reduce((sum, job) => sum + job.newApplicants, 0)}
          label="New applicants"
          onPress={() => router.navigate({ pathname: '/applicants', params: { show: 'new' } })}
        />
        <Stat
          value={salonUnread}
          label="Unread"
          onPress={() => router.navigate('/messages')}
        />
        <Stat value={counts.live} label="Live jobs" onPress={() => setShow('live')} />
      </StatRow>

      <SalonChips salons={salons} value={salonId} onChange={setSalonId} />
      <SegmentedControl
        segments={SHOWS.map((s) => ({
          value: s.value,
          label: counts[s.value] ? `${s.label} ${counts[s.value]}` : s.label,
        }))}
        value={show}
        onChange={setShow}
        accessibilityLabel="Which jobs"
      />
      {jobs.length ? (
        <Card style={styles.list}>
          {jobs.map((job, i) => (
            <Fragment key={job.id}>
              {i > 0 ? <RowDivider /> : null}
              <JobRow
                job={job}
                showSalon={salons.length > 1 && !salonId}
                // Live and drafts are all one status; ended tells closed from expired.
                showStatus={show === 'ended'}
                onPress={() =>
                  router.push({
                    pathname: '/hire/job/[salonId]/[id]',
                    params: { salonId: job.salon.id, id: job.id },
                  })
                }
              />
            </Fragment>
          ))}
        </Card>
      ) : (
        <EmptyView
          icon="jobs"
          title={EMPTY[show].title}
          body={EMPTY[show].body}
          actionLabel="Post a job"
          onAction={postJob}
        />
      )}
      {jobs.length ? (
        <View style={styles.post}>
          <Button title="Post a job" icon="add" variant="outline" onPress={postJob} />
        </View>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  // Rows run edge to edge; each row has its own padding.
  list: { padding: 0, gap: 0, overflow: 'hidden' },
  post: { paddingTop: Spacing.two },
});
