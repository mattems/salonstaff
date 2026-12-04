import * as WebBrowser from 'expo-web-browser';
import { useRouter } from 'expo-router';
import { Fragment, useState } from 'react';
import { StyleSheet } from 'react-native';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { JobRow, SalonChips } from '@/components/salon';
import { Screen } from '@/components/screen';
import { SegmentedControl } from '@/components/segmented-control';
import { EmptyView, ErrorView, LoadingView } from '@/components/state-views';
import { RowDivider } from '@/components/swipe-row';
import { useRequest } from '@/hooks/use-request';
import { api, type SalonJob } from '@/lib/api';
import { siteUrl } from '@/lib/config';
import { useMode } from '@/lib/mode';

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

/** Every job at every salon you're on (D-20). Jobs are posted and edited on the website. */
export default function HiringScreen() {
  const router = useRouter();
  const { salons } = useMode();
  const [salonId, setSalonId] = useState<string>();
  const [show, setShow] = useState<Show>('live');
  const { data, error, loading, refreshing, reload, refresh } = useRequest(() => api.salon.jobs(), {
    refetchOnFocus: true,
  });

  if (loading && !data) return <LoadingView />;
  if (error && !data) return <ErrorView message={error} onRetry={reload} />;

  const jobs = (data?.items ?? []).filter(
    (job) => MATCHES[show](job) && (!salonId || job.salon.id === salonId),
  );
  const postOnWebsite = () => WebBrowser.openBrowserAsync(siteUrl('/employer/jobs/new'));

  return (
    <Screen refreshing={refreshing} onRefresh={refresh}>
      <SalonChips salons={salons} value={salonId} onChange={setSalonId} />
      <SegmentedControl segments={SHOWS} value={show} onChange={setShow} />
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
          title={show === 'live' ? 'No live jobs' : show === 'drafts' ? 'No drafts' : 'Nothing ended'}
          body="Post and edit jobs on the website. They show up here to follow."
          actionLabel="Post a job on the website"
          onAction={postOnWebsite}
        />
      )}
      {jobs.length ? (
        <Button title="Post a job on the website" variant="ghost" icon="web" onPress={postOnWebsite} />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  // Rows run edge to edge; each row has its own padding.
  list: { padding: 0, gap: 0, overflow: 'hidden' },
});
