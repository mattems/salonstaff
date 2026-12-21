import type { SalonApplicationStatus } from '@salonstaff/shared';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Fragment, useState } from 'react';
import { ScrollView, StyleSheet } from 'react-native';

import { Card } from '@/components/card';
import { Chip } from '@/components/chip';
import { ApplicantRow } from '@/components/salon';
import { Screen } from '@/components/screen';
import { SearchField } from '@/components/search-field';
import { SelectSheet } from '@/components/select-sheet';
import { EmptyView, ErrorView, LoadingView, StaleBanner } from '@/components/state-views';
import { RowDivider } from '@/components/swipe-row';
import { Text } from '@/components/text';
import { Spacing } from '@/constants/theme';
import { useDebounced } from '@/hooks/use-debounced';
import { useRequest } from '@/hooks/use-request';
import { api } from '@/lib/api';
import { useSalons } from '@/lib/salons';

/** Needs action (D-40), everyone, or one stage. */
type Filter = 'todo' | 'all' | SalonApplicationStatus;

const FILTERS: { value: Filter; label: string }[] = [
  { value: 'todo', label: 'Needs action' },
  { value: 'all', label: 'All' },
  { value: 'submitted', label: 'New' },
  { value: 'viewed', label: 'Viewed' },
  { value: 'shortlisted', label: 'Shortlisted' },
  { value: 'interview', label: 'Interview' },
  { value: 'hired', label: 'Hired' },
  { value: 'declined', label: 'Not progressing' },
];

const labelOf = (value: Filter) => FILTERS.find((f) => f.value === value)?.label ?? '';

/** What another screen can open the tab on: `show=new` or `show=todo`. */
const SHOWN: Record<string, Filter> = { new: 'submitted', todo: 'todo', all: 'all' };

/**
 * Everyone who applied for a job at any of your salons (D-17, D-20). It opens on Needs action, as
 * the website does (D-40): not decided on yet, or with replies the team hasn't read. Then everyone,
 * or a stage, and a search by name. New ones shown become viewed, as on the website.
 */
export default function ApplicantsScreen() {
  const router = useRouter();
  const { show, salon } = useLocalSearchParams<{ show?: string; salon?: string }>();
  const { salons, business } = useSalons();
  const [salonId, setSalonId] = useState<string | undefined>(salon);
  const [filter, setFilter] = useState<Filter>(() => (show && SHOWN[show]) || 'todo');
  const [search, setSearch] = useState('');
  const q = useDebounced(search.trim());
  const [sheet, setSheet] = useState<'stage' | 'salon' | null>(null);

  // Opened from elsewhere on a filter (the Jobs tab's New applicants), or on one salon: taken
  // up when the link changes, as React suggests, rather than in an effect.
  const [opened, setOpened] = useState(`${show}/${salon}`);
  if (opened !== `${show}/${salon}`) {
    setOpened(`${show}/${salon}`);
    const wanted = show ? SHOWN[show] : undefined;
    if (wanted) setFilter(wanted);
    if (salon) setSalonId(salon);
  }

  const status = filter === 'todo' || filter === 'all' ? undefined : filter;
  const { data, error, loading, refreshing, reload, refresh } = useRequest(
    () =>
      api.salon.applicants({
        // The business you're working in (D-76).
        businessId: business?.id,
        salonId,
        status,
        needsAction: filter === 'todo' ? 'true' : undefined,
        q: q || undefined,
        sort: 'newest',
      }),
    { key: `${business?.id}/${salonId}/${filter}/${q}`, refetchOnFocus: true },
  );

  if (loading && !data) return <LoadingView />;
  if (error && !data) return <ErrorView message={error} onRetry={reload} />;

  const items = data?.items ?? [];
  const count = (value: Filter) =>
    value === 'todo'
      ? (data?.needsAction ?? 0)
      : value === 'all'
        ? (data?.total ?? 0)
        : (data?.counts[value] ?? 0);

  return (
    <Screen refreshing={refreshing} onRefresh={refresh}>
      <StaleBanner message={data ? error : null} onRetry={reload} />
      <SearchField value={search} onChangeText={setSearch} placeholder="Search by name" />
      {/* One row: the stage (with how many) and, on several salons, which one. */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.filterBar}
        contentContainerStyle={styles.chips}>
        <Chip
          label={`${labelOf(filter)} ${count(filter)}`}
          selected={filter !== 'all'}
          trailingIcon="chevronDown"
          onPress={() => setSheet('stage')}
        />
        {salons.length > 1 ? (
          <Chip
            label={salons.find((s) => s.id === salonId)?.name ?? 'All salons'}
            selected={!!salonId}
            trailingIcon="chevronDown"
            onPress={() => setSheet('salon')}
          />
        ) : null}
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
      ) : q ? (
        <EmptyView icon="search" title="Nobody by that name" body="Check the spelling, or try All." />
      ) : filter === 'todo' ? (
        <EmptyView
          icon="done"
          title="You’re all caught up"
          body={
            data?.total
              ? 'Everyone has been decided on and every reply is read.'
              : 'When someone applies for one of your jobs, they’ll show up here.'
          }
          actionLabel={data?.total ? 'See everyone' : undefined}
          onAction={data?.total ? () => setFilter('all') : undefined}
        />
      ) : (
        <EmptyView
          icon="people"
          title={status ? 'Nobody at this stage' : 'No applicants yet'}
          body={
            status ? undefined : 'When someone applies for one of your jobs, they’ll show up here.'
          }
        />
      )}
      {data?.truncated ? (
        <Text variant="caption" color="textMuted" style={styles.more}>
          Showing the first {items.length}. Search, or choose a salon or stage, to see the rest.
        </Text>
      ) : null}
      <SelectSheet
        visible={sheet === 'stage'}
        title="Show"
        options={FILTERS.map((f) => ({ value: f.value, label: `${f.label} (${count(f.value)})` }))}
        value={filter}
        onSelect={(value) => value && setFilter(value)}
        onClose={() => setSheet(null)}
      />
      <SelectSheet
        visible={sheet === 'salon'}
        title="Salon"
        options={salons.map((s) => ({ value: s.id, label: s.name }))}
        value={salonId}
        anyLabel="All salons"
        onSelect={setSalonId}
        onClose={() => setSheet(null)}
      />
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
