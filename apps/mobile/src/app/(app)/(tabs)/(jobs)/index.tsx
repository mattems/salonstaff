import {
  AU_STATES,
  EMPLOYMENT_TYPES,
  labelFor,
  offeredRoles,
  type AuState,
  type EmploymentType,
  type JobRole,
} from '@salonstaff/shared';
import { Stack, useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import type { SearchBarCommands } from 'react-native-screens';

import { Button } from '@/components/button';
import { Chip } from '@/components/chip';
import { useToolbarIcon } from '@/components/header-items';
import { JobCard } from '@/components/job-card';
import { ProfileNudge } from '@/components/profile-strength';
import { PullToRefresh, RefreshBadge } from '@/components/pull-to-refresh';
import { SelectSheet } from '@/components/select-sheet';
import { EmptyView, ErrorBanner, ErrorView, LoadingView, StaleBanner } from '@/components/state-views';
import { Text } from '@/components/text';
import { DisplayFont, Spacing } from '@/constants/theme';
import { useDebounced } from '@/hooks/use-debounced';
import { useTheme } from '@/hooks/use-theme';
import { api, errorMessage, type JobSummary } from '@/lib/api';
import { useUser } from '@/lib/auth';

type Filters = { q?: string; role?: JobRole; state?: AuState; type?: EmploymentType };
type LoadMode = 'initial' | 'refresh' | 'more';
/** `exhausted`: a page came back empty, so there is no more, whatever `total` says. */
type Feed = { key: string; items: JobSummary[]; page: number; total: number; exhausted: boolean };
/** The filters and page that failed, so "Try again" asks for the same thing. */
type Failure = { key: string; message: string; page: number };
type Sheet = 'role' | 'state' | 'type' | null;

const STATE_OPTIONS = AU_STATES.map((s) => ({ value: s.value, label: `${s.value} · ${s.label}` }));

export default function JobsScreen() {
  const theme = useTheme();
  const savedIcon = useToolbarIcon('saved');
  const router = useRouter();
  const user = useUser();
  const searchBar = useRef<SearchBarCommands>(null);
  const [query, setQuery] = useState('');
  const debounced = useDebounced(query.trim(), 350);
  // Cleared at once, not after the pause that waits for typing to stop.
  const q = query.trim() ? debounced : '';
  const [role, setRole] = useState<JobRole | undefined>();
  // Starts on the state they live in: shown as a chosen chip, cleared like any other filter.
  const [state, setState] = useState<AuState | undefined>(() => user.profile?.state);
  const [type, setType] = useState<EmploymentType | undefined>();
  const [sheet, setSheet] = useState<Sheet>(null);

  // Results are tagged with the filter key they were fetched for, so "loading" is derived
  // (key mismatch) rather than set synchronously inside an effect.
  const [feed, setFeed] = useState<Feed | null>(null);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [pending, setPending] = useState<'refresh' | 'more' | null>(null);
  const requestId = useRef(0);

  const filters: Filters = { q: q || undefined, role, state, type };
  const filterKey = JSON.stringify(filters);

  const fetchPage = useCallback((key: string, pageNum: number) => {
    const id = ++requestId.current;
    return api.jobs({ ...(JSON.parse(key) as Filters), page: pageNum }).then(
      (res) => {
        if (id !== requestId.current) return;
        setFeed((prev) => {
          if (pageNum === 1 || !prev || prev.key !== key) {
            return { key, items: res.items, page: res.page, total: res.total, exhausted: false };
          }
          const seen = new Set(prev.items.map((j) => j.id));
          return {
            key,
            items: [...prev.items, ...res.items.filter((j) => !seen.has(j.id))],
            page: res.page,
            total: res.total,
            // A job posted or closed between pages leaves the count out by one: an empty page ends it.
            exhausted: res.items.length === 0,
          };
        });
        setFailure(null);
        setPending(null);
      },
      (err: unknown) => {
        if (id !== requestId.current) return;
        setFailure({ key, message: errorMessage(err), page: pageNum });
        setPending(null);
      },
    );
  }, []);

  useEffect(() => {
    void fetchPage(filterKey, 1);
  }, [filterKey, fetchPage]);

  const isCurrent = feed?.key === filterKey;
  const failed = failure?.key === filterKey ? failure : null;
  // Jobs found for other filters stay up only while the new ones load ("Updating…"), never under
  // an error: they don't match what's now chosen.
  const items = feed && (isCurrent || !failed) ? feed.items : [];
  const total = feed?.total ?? 0;
  const page = feed?.page ?? 1;
  const loading: LoadMode | null = pending ?? (!isCurrent && !failed ? 'initial' : null);
  const hasMore = isCurrent && !feed?.exhausted && items.length < total;
  // What failed, with jobs still on screen: loading more (the footer says so), or a refresh of
  // the first page (the banner at the top).
  const moreFailed = failed && items.length > 0 && failed.page > 1 ? failed : null;
  const refreshFailed = failed && items.length > 0 && failed.page === 1 ? failed : null;
  const activeCount = [role, state, type].filter(Boolean).length;
  const countLabel =
    state && activeCount === 1 && !q
      ? `${total === 1 ? 'job' : 'jobs'} in ${state}`
      : activeCount || q
        ? total === 1 ? 'job matches' : 'jobs match'
        : total === 1 ? 'job across Australia' : 'jobs across Australia';

  function reloadFirstPage(mode: 'refresh' | null) {
    setFailure(null);
    setPending(mode);
    return fetchPage(filterKey, 1);
  }

  function loadMore() {
    if (!hasMore || loading || failed) return;
    setPending('more');
    void fetchPage(filterKey, page + 1);
  }

  /** The page that failed, again. */
  function retryMore(pageNum: number) {
    setFailure(null);
    setPending('more');
    return fetchPage(filterKey, pageNum);
  }

  // Back on the tab while it shows an error: try again, as the other screens do.
  const retry = useRef<(() => void) | null>(null);
  useEffect(() => {
    retry.current = !failed
      ? null
      : () => void (failed.page > 1 && isCurrent ? retryMore(failed.page) : reloadFirstPage(null));
  });
  useFocusEffect(
    useCallback(() => {
      retry.current?.();
    }, []),
  );

  /** The filters and the search: with either left, "no jobs found" would still be narrowed. */
  function clearFilters() {
    setRole(undefined);
    setState(undefined);
    setType(undefined);
    setQuery('');
    searchBar.current?.clearText();
  }

  // The filters, at the top of the list (iOS's large header and search bar sit over anything
  // pinned above it): they scroll away with the jobs, as on the Applications tab.
  const filterBar = (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={styles.filterBar}
      contentContainerStyle={styles.chips}
      keyboardShouldPersistTaps="handled">
      <Chip
        label={role ? labelFor(user.jobRoles, role) : 'Role'}
        selected={!!role}
        trailingIcon="chevronDown"
        onPress={() => setSheet('role')}
      />
      <Chip
        label={state ?? 'State'}
        selected={!!state}
        trailingIcon="chevronDown"
        onPress={() => setSheet('state')}
      />
      <Chip
        label={type ? labelFor(EMPLOYMENT_TYPES, type) : 'Job type'}
        selected={!!type}
        trailingIcon="chevronDown"
        onPress={() => setSheet('type')}
      />
      {activeCount > 0 ? (
        <Chip label={q ? 'Clear all' : 'Clear'} icon="close" onPress={clearFilters} />
      ) : null}
    </ScrollView>
  );

  return (
    <View style={styles.flex}>
      <Stack.SearchBar
        ref={searchBar}
        placeholder="Jobs, salons or suburbs"
        onChangeText={(e) => setQuery(e.nativeEvent.text)}
        hideWhenScrolling={false}
      />
      <Stack.Toolbar placement="right">
        <Stack.Toolbar.Button
          icon={savedIcon}
          accessibilityLabel="Saved jobs"
          onPress={() => router.push('/saved')}
        />
      </Stack.Toolbar>
      <FlatList
        data={items}
        keyExtractor={(job) => job.id}
        renderItem={({ item }) => <JobCard job={item} />}
        contentContainerStyle={styles.list}
        contentInsetAdjustmentBehavior="automatic"
        ItemSeparatorComponent={Separator}
        keyboardDismissMode="on-drag"
        onEndReached={loadMore}
        onEndReachedThreshold={0.5}
        refreshControl={
          <PullToRefresh
            refreshing={loading === 'refresh'}
            onRefresh={() => reloadFirstPage('refresh')}
          />
        }
        ListHeaderComponent={
          <View style={styles.header}>
            <RefreshBadge refreshing={loading === 'refresh'} inset={styles.list.paddingTop} />
            {filterBar}
            <StaleBanner
              message={refreshFailed?.message}
              onRetry={() => reloadFirstPage(null)}
            />
            {/* Finishing their profile comes first (D-24). */}
            <ProfileNudge where="jobs" />
            {/* How many, the number in the serif as on the Profile tab (D-45). */}
            {items.length > 0 ? (
              isCurrent ? (
                <View style={styles.count}>
                  <Text style={[styles.countValue, { color: theme.text }]}>
                    {total.toLocaleString('en-AU')}
                  </Text>
                  <Text variant="small" color="textSecondary">
                    {countLabel}
                  </Text>
                </View>
              ) : (
                // The jobs below are from the filters before: no count, as it isn't theirs.
                <Text variant="small" color="textSecondary">
                  Updating…
                </Text>
              )
            ) : null}
          </View>
        }
        // Nothing to show yet: still loading, failed, or nothing matched.
        ListEmptyComponent={
          loading === 'initial' ? (
            <LoadingView />
          ) : failed ? (
            <ErrorView message={failed.message} onRetry={() => reloadFirstPage(null)} />
          ) : (
            <EmptyView
              icon="search"
              title="No jobs found"
              body={
                q && activeCount
                  ? 'Try another search, or fewer filters.'
                  : q
                    ? 'Try another search.'
                    : activeCount
                      ? 'Try fewer filters.'
                      : 'Check back soon.'
              }
              actionLabel={
                q && activeCount
                  ? 'Clear search and filters'
                  : q
                    ? 'Clear search'
                    : activeCount
                      ? 'Clear filters'
                      : undefined
              }
              onAction={q || activeCount ? clearFilters : undefined}
            />
          )
        }
        ListFooterComponent={
          loading === 'more' ? (
            <ActivityIndicator color={theme.brand} style={styles.footer} />
          ) : moreFailed ? (
            <View style={styles.footer}>
              <ErrorBanner message={moreFailed.message} />
              <Button
                title="Try again"
                variant="ghost"
                size="sm"
                onPress={() => void retryMore(moreFailed.page)}
              />
            </View>
          ) : undefined
        }
      />

      <SelectSheet
        visible={sheet === 'role'}
        title="Role"
        options={offeredRoles(user.jobRoles, role ? [role] : [])}
        value={role}
        anyLabel="Any role"
        onSelect={setRole}
        onClose={() => setSheet(null)}
      />
      <SelectSheet
        visible={sheet === 'state'}
        title="State"
        options={STATE_OPTIONS}
        value={state}
        anyLabel="Anywhere in Australia"
        onSelect={setState}
        onClose={() => setSheet(null)}
      />
      <SelectSheet
        visible={sheet === 'type'}
        title="Job type"
        options={EMPLOYMENT_TYPES}
        value={type}
        anyLabel="Any type"
        onSelect={setType}
        onClose={() => setSheet(null)}
      />
    </View>
  );
}

function Separator() {
  return <View style={{ height: Spacing.four }} />;
}

const styles = StyleSheet.create({
  header: { gap: Spacing.three },
  flex: { flex: 1 },
  // The chips scroll to the screen's edges.
  filterBar: { marginHorizontal: -Spacing.five },
  chips: { gap: Spacing.two, paddingHorizontal: Spacing.five },
  list: { paddingHorizontal: Spacing.five, paddingTop: Spacing.four, paddingBottom: Spacing.seven, flexGrow: 1 },
  count: { flexDirection: 'row', alignItems: 'baseline', gap: Spacing.two, marginBottom: Spacing.one },
  countValue: { fontFamily: DisplayFont.regular, fontSize: 32, lineHeight: 38 },
  footer: { paddingVertical: Spacing.five, gap: Spacing.two },
});
