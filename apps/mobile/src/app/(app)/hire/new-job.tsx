import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect } from 'react';

import { announceSaved, JobForm } from '@/components/job-form';
import { EmptyView, LoadingView } from '@/components/state-views';
import { useMode } from '@/lib/mode';

/**
 * Post a job (D-20): which salon it's for (when there are several), then the job, published or
 * saved as a draft. `salonId` chooses the salon; the job opens once it's saved.
 */
export default function NewJobScreen() {
  const { salonId } = useLocalSearchParams<{ salonId?: string }>();
  const router = useRouter();
  const { salons, refreshSalons } = useMode();

  // What each salon can publish now (a listing may have just been bought on the website).
  useEffect(() => {
    void refreshSalons();
  }, [refreshSalons]);

  if (!salons.length) return <LoadingView />;
  const open = salons.filter((s) => s.status === 'active');
  if (!open.length) {
    return (
      <EmptyView
        icon="store"
        title="Your salon can’t post jobs"
        body="It’s suspended. Email support@salonstaff.com.au to sort it out."
      />
    );
  }
  const chosen = salonId ? open.filter((s) => s.id === salonId) : [];
  return (
    <JobForm
      salons={chosen.length ? chosen : salons}
      onSaved={(job) => {
        announceSaved(job, false);
        router.replace({
          pathname: '/hire/job/[salonId]/[id]',
          params: { salonId: job.salon.id, id: job.id },
        });
      }}
    />
  );
}
