import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect } from 'react';

import { announceSaved, JobForm } from '@/components/job-form';
import { EmptyView, LoadingView } from '@/components/state-views';
import { useUser } from '@/lib/auth';
import { useSalons } from '@/lib/salons';

/**
 * Post a job (D-55): which salon it's for (when there are several), then the job, published or
 * saved as a draft. `salonId` chooses the salon; the job opens once it's saved.
 */
export default function NewJobScreen() {
  const { salonId } = useLocalSearchParams<{ salonId?: string }>();
  const router = useRouter();
  const user = useUser();
  const { salons, refreshSalons } = useSalons();

  // What each salon can publish now (a listing may have just been bought on the website).
  useEffect(() => {
    void refreshSalons();
  }, [refreshSalons]);

  // No salon yet (setting up was put off): that comes first.
  if (!user.salons.length) {
    return (
      <EmptyView
        icon="store"
        title="Add your salon first"
        body="Find it and claim it, or add it. Then post its jobs."
        actionLabel="Add your salon"
        onAction={() => router.replace('/salon-setup')}
      />
    );
  }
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
