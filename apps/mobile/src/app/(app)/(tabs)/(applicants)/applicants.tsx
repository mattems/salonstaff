import type { SalonApplicationStatus } from '@salonstaff/shared';
import { useRouter } from 'expo-router';
import { Fragment, useState } from 'react';
import { ScrollView, StyleSheet } from 'react-native';

import { Card } from '@/components/card';
import { Chip } from '@/components/chip';
import { ApplicantRow, SalonChips } from '@/components/salon';
import { Screen } from '@/components/screen';
import { EmptyView, ErrorView, LoadingView } from '@/components/state-views';
import { RowDivider } from '@/components/swipe-row';
import { Text } from '@/components/text';
import { Spacing } from '@/constants/theme';
import { useRequest } from '@/hooks/use-request';
import { api } from '@/lib/api';
import { useMode } from '@/lib/mode';

const STATUSES: { value: SalonApplicationStatus | undefined; label: string }[] = [
  { value: undefined, label: 'All' },
  { value: 'submitted', label: 'New' },
  { value: 'viewed', label: 'Viewed' },
  { value: 'shortlisted', label: 'Shortlisted' },
  { value: 'interview', label: 'Interview' },
  { value: 'hired', label: 'Hired' },
  { value: 'declined', label: 'Not progressing' },
];

/**
 * Everyone who applied for a job at any of your salons (D-17, D-20), by status. New ones shown
 * become viewed, as on the website.
 */
export default function ApplicantsScreen() {
  const router = useRouter();
  const { salons } = useMode();
  const [salonId, setSalonId] = useState<string>();
  const [status, setStatus] = useState<SalonApplicationStatus>();
  const { data, error, loading, refreshing, reload, refresh } = useRequest(
    () => api.salon.applicants({ salonId, status, sort: 'newest' }),
    { key: `${salonId}/${status}`, refetchOnFocus: true },
  );

  if (loading && !data) return <LoadingView />;
  if (error && !data) return <ErrorView message={error} onRetry={reload} />;

  const items = data?.items ?? [];
  const count = (value: SalonApplicationStatus | undefined) =>
    value ? (data?.counts[value] ?? 0) : (data?.total ?? 0);

  return (
    <Screen refreshing={refreshing} onRefresh={refresh}>
      <SalonChips salons={salons} value={salonId} onChange={setSalonId} />
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.filterBar}
        contentContainerStyle={styles.chips}>
        {STATUSES.map((s) => (
          <Chip
            key={s.label}
            label={`${s.label} ${count(s.value)}`}
            selected={status === s.value}
            onPress={() => setStatus(s.value)}
          />
        ))}
      </ScrollView>
      {items.length ? (
        <Card style={styles.list}>
          {items.map((item, i) => (
            <Fragment key={item.id}>
              {i > 0 ? <RowDivider /> : null}
              <ApplicantRow
                applicant={item}
                showSalon={salons.length > 1 && !salonId}
                onPress={() =>
                  router.push({
                    pathname: '/hire/application/[salonId]/[id]',
                    params: { salonId: item.salon.id, id: item.id },
                  })
                }
              />
            </Fragment>
          ))}
        </Card>
      ) : (
        <EmptyView
          icon="people"
          title={status ? 'Nobody at this stage' : 'No applicants yet'}
          body={status ? undefined : 'When someone applies for one of your jobs, they’ll show up here.'}
        />
      )}
      {data?.truncated ? (
        <Text variant="caption" color="textMuted" style={styles.more}>
          Showing the first {items.length}. Choose a salon or status to see the rest.
        </Text>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  // The chips scroll to the screen's edges.
  filterBar: { marginHorizontal: -Spacing.five },
  chips: { gap: Spacing.two, paddingHorizontal: Spacing.five },
  // Rows run edge to edge; each row has its own padding.
  list: { padding: 0, gap: 0, overflow: 'hidden' },
  more: { textAlign: 'center' },
});
