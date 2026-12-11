import { APPLICATION_STATUSES, labelFor } from '@salonstaff/shared';
import { useFocusEffect, useRouter } from 'expo-router';
import { Fragment, useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { Card } from '@/components/card';
import { Chip } from '@/components/chip';
import { Icon } from '@/components/icon';
import { Pill } from '@/components/pill';
import { Screen } from '@/components/screen';
import { EmptyView, ErrorView, LoadingView, StaleBanner } from '@/components/state-views';
import { RowDivider } from '@/components/swipe-row';
import { Text } from '@/components/text';
import { VerifiedTick } from '@/components/verified-tick';
import { Spacing } from '@/constants/theme';
import { useRequest } from '@/hooks/use-request';
import { useTheme } from '@/hooks/use-theme';
import { api, type MyApplication } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { timeAgoInline } from '@/lib/format';
import { isUpdated, noteListedApplications, useSeenApplications } from '@/lib/seen-applications';
import { STATUS_TONES } from '@/lib/status';

/** Ways to narrow the list. Each shows only when some application fits it. */
const FILTERS: { key: string; label: string; fits: (a: MyApplication) => boolean }[] = [
  { key: 'all', label: 'All', fits: () => true },
  {
    key: 'active',
    label: 'Active',
    fits: (a) => a.status !== 'hired' && a.status !== 'declined' && a.status !== 'withdrawn',
  },
  { key: 'messages', label: 'New messages', fits: (a) => a.unreadMessages > 0 },
  { key: 'interview', label: 'Interview', fits: (a) => a.status === 'interview' },
  { key: 'hired', label: 'Hired', fits: (a) => a.status === 'hired' },
  { key: 'declined', label: 'Not progressing', fits: (a) => a.status === 'declined' },
  { key: 'withdrawn', label: 'Withdrawn', fits: (a) => a.status === 'withdrawn' },
];

/** Over: these sit at the bottom of the list. */
const finished = (a: MyApplication) => a.status === 'declined' || a.status === 'withdrawn';
/** When something last happened to it: the salon moved it on, or else it was sent. */
const lastActivity = (a: MyApplication) => a.statusChangedAt ?? a.createdAt;

/** Your applications: the job, where each is up to, and any new messages. */
export default function ApplicationsScreen() {
  const router = useRouter();
  const [filter, setFilter] = useState('all');
  const { data, error, loading, refreshing, reload, refresh } = useRequest(api.myApplications, {
    refetchOnFocus: true,
  });
  // Opening the tab clears its badge (D-43).
  const { user, refresh: refreshMe } = useAuth();
  const updates = user?.applicationUpdates ?? 0;
  useFocusEffect(
    useCallback(() => {
      if (updates > 0) {
        void api
          .applicationsSeen()
          .then(refreshMe)
          .catch(() => {});
      }
    }, [updates, refreshMe]),
  );

  // The badge only counts what a salon has moved on. Which ones: those moved on since they were
  // last seen on this phone, marked "Updated" until each is opened.
  const userId = user?.id ?? '';
  const seen = useSeenApplications(userId);
  useEffect(() => {
    if (data && userId) noteListedApplications(userId, data.items);
  }, [data, userId]);

  if (loading && !data) return <LoadingView />;
  if (error && !data) return <ErrorView message={error} onRetry={reload} />;
  // Whatever happened most recently first; the ones that are over (not progressing, withdrawn)
  // last.
  const all = [...(data?.items ?? [])].sort(
    (a, b) =>
      Number(finished(a)) - Number(finished(b)) ||
      new Date(lastActivity(b)).getTime() - new Date(lastActivity(a)).getTime(),
  );
  const filters = FILTERS.map((f) => ({ ...f, count: all.filter(f.fits).length })).filter(
    (f) => f.key === 'all' || f.key === filter || f.count > 0,
  );
  const chosen = FILTERS.find((f) => f.key === filter) ?? FILTERS[0]!;
  const items = all.filter(chosen.fits);

  if (!all.length) {
    return (
      <EmptyView
        icon="applications"
        title="No applications yet"
        body="Jobs you apply for show here."
        actionLabel="Find jobs"
        onAction={() => router.navigate('/')}
      />
    );
  }

  return (
    <Screen refreshing={refreshing} onRefresh={refresh}>
      <StaleBanner message={error} onRetry={reload} />
      {filters.length > 2 ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filters}
          style={styles.filterBar}>
          {filters.map((f) => (
            <Chip
              key={f.key}
              label={f.key === 'all' ? f.label : `${f.label} ${f.count}`}
              selected={filter === f.key}
              onPress={() => setFilter(f.key)}
            />
          ))}
        </ScrollView>
      ) : null}
      {items.length ? (
        <Card style={styles.list}>
          {items.map((item, i) => (
            <Fragment key={item.id}>
              {i > 0 ? <RowDivider /> : null}
              <ApplicationRow item={item} updated={isUpdated(seen, item)} />
            </Fragment>
          ))}
        </Card>
      ) : (
        <Text variant="small" color="textMuted" style={styles.none}>
          None right now.
        </Text>
      )}
    </Screen>
  );
}

function ApplicationRow({ item, updated }: { item: MyApplication; updated: boolean }) {
  const theme = useTheme();
  const router = useRouter();
  const { job } = item;
  const status = labelFor(APPLICATION_STATUSES, item.status);
  const unread = item.unreadMessages;
  const unreadLabel = unread ? `, ${unread} new ${unread === 1 ? 'message' : 'messages'}` : '';

  return (
    <Pressable
      onPress={() => router.push({ pathname: '/applications/[id]', params: { id: item.id } })}
      accessibilityRole="button"
      accessibilityLabel={`${job.title} at ${job.salon.name}, ${status}${updated ? ', updated' : ''}${unreadLabel}`}
      style={({ pressed }) => [styles.row, { opacity: pressed ? 0.6 : 1 }]}>
      <View style={styles.text}>
        <Text variant="bodyStrong" numberOfLines={2}>
          {job.title}
        </Text>
        <View style={styles.salon}>
          <Text variant="small" color="textSecondary" numberOfLines={1} style={styles.shrink}>
            {job.salon.name}
          </Text>
          {job.salon.verified ? <VerifiedTick /> : null}
        </View>
        <Text variant="caption" color="textMuted">
          {/* The salon's last move, once there is one (a withdrawal is their own). */}
          {item.statusChangedAt && item.status !== 'withdrawn'
            ? `Updated ${timeAgoInline(item.statusChangedAt)}`
            : `Applied ${timeAgoInline(item.createdAt)}`}
          {job.closed ? ' · Job closed' : ''}
        </Text>
      </View>
      <View style={styles.side}>
        <Pill label={status} tone={STATUS_TONES[item.status] ?? 'neutral'} />
        {updated ? (
          <Text variant="caption" color="brand" style={styles.unread}>
            Updated
          </Text>
        ) : null}
        {unread > 0 ? (
          <Text variant="caption" color="brand" style={styles.unread}>
            {unread} new
          </Text>
        ) : null}
      </View>
      <Icon name="chevronRight" size={14} color={theme.textMuted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  // The chips scroll to the screen's edges.
  filterBar: { marginHorizontal: -Spacing.five },
  filters: { gap: Spacing.two, paddingHorizontal: Spacing.five },
  none: { textAlign: 'center', paddingVertical: Spacing.five },
  // Rows run edge to edge; each row has its own padding.
  list: { padding: 0, gap: 0, overflow: 'hidden' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.three,
  },
  text: { flex: 1, gap: 2 },
  salon: { flexDirection: 'row', alignItems: 'center' },
  shrink: { flexShrink: 1 },
  side: { alignItems: 'flex-end', gap: Spacing.one },
  unread: { fontWeight: '700' },
});
