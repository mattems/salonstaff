import { useRouter } from 'expo-router';
import { Fragment, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { noteLine } from '@/components/chat';
import { Card } from '@/components/card';
import { Icon } from '@/components/icon';
import { ProfilePhoto } from '@/components/profile-photo';
import { SalonChips } from '@/components/salon';
import { Screen } from '@/components/screen';
import { EmptyView, ErrorView, LoadingView } from '@/components/state-views';
import { RowDivider } from '@/components/swipe-row';
import { Text } from '@/components/text';
import { Spacing } from '@/constants/theme';
import { useRequest } from '@/hooks/use-request';
import { useTheme } from '@/hooks/use-theme';
import { api, type SalonConversation } from '@/lib/api';
import { splitName, timeAgo } from '@/lib/format';
import { useMode } from '@/lib/mode';

/** Every salon's conversations with job seekers (D-19, D-20), latest first. */
export default function MessagesScreen() {
  const router = useRouter();
  const { salons, refreshSalons } = useMode();
  const [salonId, setSalonId] = useState<string>();
  const { data, error, loading, refreshing, reload, refresh } = useRequest(
    async () => {
      // The tab's badge comes from your salons' counts: bring them up to date too.
      void refreshSalons();
      return api.salon.conversations();
    },
    { refetchOnFocus: true },
  );

  if (loading && !data) return <LoadingView />;
  if (error && !data) return <ErrorView message={error} onRetry={reload} />;

  const several = salons.length > 1;
  const items = (data?.items ?? []).filter((c) => !salonId || c.salon.id === salonId);

  return (
    <Screen refreshing={refreshing} onRefresh={refresh}>
      <SalonChips salons={salons} value={salonId} onChange={setSalonId} />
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
      ) : (
        <EmptyView
          icon="chat"
          title="No conversations yet"
          body="Write to an applicant from their application. Their replies show up here."
          actionLabel="See your applicants"
          onAction={() => router.navigate('/applicants')}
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
        {showSalon ? (
          <Text variant="caption" color="textMuted" numberOfLines={1}>
            {item.salon.name}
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
