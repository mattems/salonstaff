import { useRouter } from 'expo-router';
import { Fragment, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { noteLine } from '@/components/chat';
import { Card } from '@/components/card';
import { Chip } from '@/components/chip';
import { Icon } from '@/components/icon';
import { ProfilePhoto } from '@/components/profile-photo';
import { SalonChips } from '@/components/salon';
import { Screen } from '@/components/screen';
import { SearchField } from '@/components/search-field';
import { EmptyView, ErrorView, LoadingView } from '@/components/state-views';
import { RowDivider } from '@/components/swipe-row';
import { Text } from '@/components/text';
import { Spacing } from '@/constants/theme';
import { useRequest } from '@/hooks/use-request';
import { useTheme } from '@/hooks/use-theme';
import { api, type SalonConversation } from '@/lib/api';
import { splitName, timeAgo } from '@/lib/format';
import { useSalons } from '@/lib/salons';

/** Everyone, those with messages the team hasn't read, or those closed. */
type Filter = 'all' | 'unread' | 'closed';

/**
 * Every salon's conversations with job seekers (D-19, D-20), latest first. Unread ones and closed
 * ones a tap away, and a search by name or job.
 */
export default function MessagesScreen() {
  const router = useRouter();
  const { salons, refreshSalons, business } = useSalons();
  const [salonId, setSalonId] = useState<string>();
  const [filter, setFilter] = useState<Filter>('all');
  const [search, setSearch] = useState('');
  const { data, error, loading, refreshing, reload, refresh } = useRequest(
    async () => {
      // The tab's badge comes from your salons' counts: bring them up to date too.
      void refreshSalons();
      // The business you're working in (D-76); a notification opens in its own.
      return api.salon.conversations(business?.id);
    },
    { key: business?.id, refetchOnFocus: true },
  );

  if (loading && !data) return <LoadingView />;
  if (error && !data) return <ErrorView message={error} onRetry={reload} />;

  const several = salons.length > 1;
  const atSalon = (data?.items ?? []).filter((c) => !salonId || c.salon.id === salonId);
  const counts: Record<Filter, number> = {
    all: atSalon.length,
    unread: atSalon.filter((c) => c.unreadMessages > 0).length,
    closed: atSalon.filter((c) => c.closed).length,
  };
  const words = search.trim().toLowerCase();
  const items = atSalon.filter(
    (c) =>
      (filter === 'all' ||
        (filter === 'unread' ? c.unreadMessages > 0 : c.closed)) &&
      (!words || `${c.name} ${c.jobTitle ?? ''}`.toLowerCase().includes(words)),
  );
  const anything = (data?.items.length ?? 0) > 0;

  return (
    <Screen refreshing={refreshing} onRefresh={refresh}>
      {anything ? (
        <>
          <SearchField value={search} onChangeText={setSearch} placeholder="Search by name or job" />
          <SalonChips salons={salons} value={salonId} onChange={setSalonId} />
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.filterBar}
            contentContainerStyle={styles.chips}>
            <Chip
              label={`All ${counts.all}`}
              selected={filter === 'all'}
              onPress={() => setFilter('all')}
            />
            <Chip
              label={`Unread ${counts.unread}`}
              selected={filter === 'unread'}
              onPress={() => setFilter('unread')}
            />
            <Chip
              label={`Closed ${counts.closed}`}
              selected={filter === 'closed'}
              onPress={() => setFilter('closed')}
            />
          </ScrollView>
        </>
      ) : null}
      {items.length ? (
        <Card style={styles.list}>
          {items.map((item, i) => (
            <Fragment key={`${item.salon.id}/${item.candidateId}`}>
              {i > 0 ? <RowDivider /> : null}
              <Row
                item={item}
                showSalon={several && !salonId}
                onPress={() =>
                  router.push({
                    pathname: '/hire/conversation/[salonId]/[userId]',
                    params: { salonId: item.salon.id, userId: item.candidateId },
                  })
                }
              />
            </Fragment>
          ))}
        </Card>
      ) : !anything ? (
        <EmptyView
          icon="chat"
          title="No conversations yet"
          body="Write to an applicant from their application. Their replies show up here."
          actionLabel="See your applicants"
          onAction={() => router.navigate('/applicants')}
        />
      ) : words ? (
        <EmptyView icon="search" title="Nobody by that name" body="Try part of their name, or the job." />
      ) : filter === 'unread' ? (
        <EmptyView
          icon="check"
          title="You’re all caught up"
          body="Every reply has been read."
          actionLabel="See everyone"
          onAction={() => setFilter('all')}
        />
      ) : (
        <EmptyView
          icon="chat"
          title={filter === 'closed' ? 'Nothing closed' : 'Nobody here yet'}
          body={
            filter === 'closed'
              ? 'Conversations you close show here. They can’t write back until you reopen one.'
              : 'Conversations at this salon show here.'
          }
        />
      )}
    </Screen>
  );
}

/** What the last message said, from the salon's side. */
function preview(item: SalonConversation) {
  const last = item.lastMessage;
  if (!last) return '';
  if (last.kind !== 'text') return noteLine(last, 'salon');
  return `${last.from === 'salon' ? `${last.senderName ?? 'You'}: ` : ''}${last.body}`;
}

function Row({
  item,
  showSalon,
  onPress,
}: {
  item: SalonConversation;
  showSalon: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  const unread = item.unreadMessages > 0;
  const name = item.name || 'Deleted account';
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${name}${showSalon ? `, ${item.salon.name}` : ''}${unread ? ', unread' : ''}`}
      style={({ pressed }) => [styles.row, { opacity: pressed ? 0.6 : 1 }]}>
      <ProfilePhoto photoUrl={item.photoUrl} {...splitName(item.name)} size={40} />
      <View style={styles.flex}>
        <View style={styles.titleRow}>
          <Text variant={unread ? 'bodyStrong' : 'body'} numberOfLines={1} style={styles.flex}>
            {name}
          </Text>
          <Text variant="caption" color={unread ? 'brand' : 'textMuted'}>
            {timeAgo(item.lastMessageAt)}
          </Text>
          {unread ? <View style={[styles.dot, { backgroundColor: theme.brand }]} /> : null}
        </View>
        {showSalon || item.jobTitle || item.closed ? (
          <Text variant="caption" color="textMuted" numberOfLines={1}>
            {[item.closed ? 'Closed' : null, item.jobTitle, showSalon ? item.salon.name : null]
              .filter(Boolean)
              .join(' · ')}
          </Text>
        ) : null}
        <Text variant="small" color={unread ? 'text' : 'textSecondary'} numberOfLines={1}>
          {preview(item)}
        </Text>
      </View>
      <Icon name="chevronRight" size={14} color={theme.textMuted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  // The chips scroll to the screen's edges.
  filterBar: { marginHorizontal: -Spacing.five },
  chips: { gap: Spacing.two, paddingHorizontal: Spacing.five },
  // Rows run edge to edge; each row has its own padding.
  list: { padding: 0, gap: 0, overflow: 'hidden' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.three,
  },
  dot: { width: 8, height: 8, borderRadius: 4 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
});
