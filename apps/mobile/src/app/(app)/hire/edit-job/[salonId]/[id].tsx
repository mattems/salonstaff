import { useLocalSearchParams, useRouter } from 'expo-router';

import { JobForm } from '@/components/job-form';
import { ErrorView, LoadingView } from '@/components/state-views';
import { useRequest } from '@/hooks/use-request';
import { api } from '@/lib/api';

/** Change a job (D-20, D-54): every field of the ad, saved at once. */
export default function EditJobScreen() {
  const { salonId, id } = useLocalSearchParams<{ salonId: string; id: string }>();
  const router = useRouter();
  const { data, error, loading, reload } = useRequest(
    async () => {
      const [job, salon] = await Promise.all([
        api.salon.job(salonId, id),
        api.salon.salon(salonId),
      ]);
      return { job, salon };
    },
    { key: `${salonId}/${id}` },
  );
  if (loading && !data) return <LoadingView />;
  if (error && !data) return <ErrorView message={error} onRetry={reload} />;
  if (!data) return null;
  return <JobForm salons={[data.salon]} job={data.job} onSaved={() => router.back()} />;
}
