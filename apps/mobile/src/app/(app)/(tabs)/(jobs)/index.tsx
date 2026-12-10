import {
  AU_STATES,
  EMPLOYMENT_TYPES,
  JOB_ROLES,
  labelFor,
  type AuState,
  type EmploymentType,
  type JobRole,
} from '@salonstaff/shared';
import { Stack, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';

import { Button } from '@/components/button';
import { Chip } from '@/components/chip';
import { useToolbarIcon } from '@/components/header-items';
import { JobCard } from '@/components/job-card';
import { ProfileNudge } from '@/components/profile-strength';
import { SelectSheet } from '@/components/select-sheet';
import { EmptyView, ErrorBanner, ErrorView, LoadingView } from '@/components/state-views';
import { Text } from '@/components/text';
import { DisplayFont, Spacing } from '@/constants/theme';
import { useDebounced } from '@/hooks/use-debounced';
import { useTheme } from '@/hooks/use-theme';
import { api, errorMessage, type JobSummary } from '@/lib/api';

type Filters = { q?: string; role?: JobRole; state?: AuState; type?: EmploymentType };
type LoadMode = 'initial' | 'refresh' | 'more';
type Feed = { key: string; items: JobSummary[]; page: number; total: number };
type Sheet = 'role' | 'state' | 'type' | null;

const STATE_OPTIONS = AU_STATES.map((s) => ({ value: s.value, label: `${s.value} · ${s.label}` }));

export default function JobsScreen() {
  const theme = useTheme();
  const savedIcon = useToolbarIcon('saved');
  const router = useRouter();
  const [query, setQuery] = useState('');
  const q = useDebounced(query.trim(), 350);
  const [role, setRole] = useState<JobRole | undefined>();
  const [state, setState] = useState<AuState | undefined>();
  const [type, setType] = useState<EmploymentType | undefined>();
  const [sheet, setSheet] = useState<Sheet>(null);

  // Results are tagged with the filter key they were fetched for, so "loading" is derived
  // (key mismatch) rather than set synchronously inside an effect.
  const [feed, setFeed] = useState<Feed | null>(null);
  const [failure, setFailure] = useState<{ key: string; message: string } | null>(null);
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
            return { key, items: res.items, page: res.page, total: res.total };
          }
          const seen = new Set(prev.items.map((j) => j.id));
          return {
            key,
            items: [...prev.items, ...res.items.filter((j) => !seen.has(j.id))],
            page: res.page,
            total: res.total,
          };
        });
        setFailure(null);
        setPending(null);
      },
      (err: unknown) => {
        if (id !== requestId.current) return;
        setFailure({ key, message: errorMessage(err) });
        setPending(null);
      },
    );
  }, []);

  useEffect(() => {
    void fetchPage(filterKey, 1);
  }, [filterKey, fetchPage]);

  const items = feed?.items ?? [];
  const total = feed?.total ?? 0;
  const page = feed?.page ?? 1;
  const isCurrent = feed?.key === filterKey;
  const error = failure?.key === filterKey ? failure.message : null;
  const loading: LoadMode | null = pending ?? (!isCurrent && !error ? 'initial' : null);
  const hasMore = isCurrent && items.length < total;
  const activeCount = [role, state, type].filter(Boolean).length;
  const countLabel =
    activeCount || q
      ? total === 1 ? 'job matches' : 'jobs match'
      : total === 1 ? 'job across Australia' : 'jobs across Australia';

  function reloadFirstPage(mode: 'refresh' | null) {
    setFailure(null);
    setPending(mode);
    void fetchPage(filterKey, 1);
  }

  function loadMore() {
    if (!hasMore || loading || error) return;
    setPending('more');
    void fetchPage(filterKey, page + 1);
  }

  function retryMore() {
    setFailure(null);
    setPending('more');
    void fetchPage(filterKey, page + 1);
  }

  function clearFilters() {
    setRole(undefined);
    setState(undefined);
    setType(undefined);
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
        label={role ? labelFor(JOB_ROLES, role) : 'Role'}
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
      {activeCount > 0 ? <Chip label="Clear" icon="close" onPress={clearFilters} /> : null}
    </ScrollView>
  );

  return (
    <View style={styles.flex}>
      <Stack.SearchBar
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
          <RefreshControl
            refreshing={loading === 'refresh'}
            onRefresh={() => reloadFirstPage('refresh')}
            tintColor={theme.brand}
            colors={[theme.brand]}
          />
        }
        ListHeaderComponent={
          <View style={styles.header}>
            {filterBar}
            {/* Finishing their profile comes first (D-24). */}
            <ProfileNudge where="jobs" />
            {/* How many, the number in the serif as on the Profile tab (D-45). */}
            {items.length > 0 ? (
              <View style={styles.count}>
                <Text style={[styles.countValue, { color: theme.text }]}>
                  {total.toLocaleString('en-AU')}
                </Text>
                <Text variant="small" color="textSecondary">
                  {countLabel}
                  {loading === 'initial' ? ' · updating…' : ''}
                </Text>
              </View>
            ) : null}
          </View>
        }
        // Nothing to show yet: still loading, failed, or nothing matched.
        ListEmptyComponent={
          loading === 'initial' ? (
            <LoadingView />
          ) : error ? (
            <ErrorView message={error} onRetry={() => reloadFirstPage(null)} />
          ) : (
            <EmptyView
              icon="search"
              title="No jobs found"
              body={activeCount ? 'Try fewer filters.' : q ? 'Try another search.' : 'Check back soon.'}
              actionLabel={activeCount ? 'Clear filters' : undefined}
              onAction={activeCount ? clearFilters : undefined}
            />
          )
        }
        ListFooterComponent={
          loading === 'more' ? (
            <ActivityIndicator color={theme.brand} style={styles.footer} />
          ) : error ? (
            <View style={styles.footer}>
              <ErrorBanner message={error} />
              <Button title="Try again" variant="ghost" size="sm" onPress={retryMore} />
            </View>
          ) : undefined
        }
      />

      <SelectSheet
        visible={sheet === 'role'}
        title="Role"
        options={JOB_ROLES}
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
