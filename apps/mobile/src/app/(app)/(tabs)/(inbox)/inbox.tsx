import { useRouter } from 'expo-router';
import { Fragment, useEffect, useRef } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { noteLine } from '@/components/chat';
import { Card } from '@/components/card';
import { Icon } from '@/components/icon';
import { SalonLogo } from '@/components/job-card';
import { Pill } from '@/components/pill';
import { Screen } from '@/components/screen';
import { EmptyView, ErrorView, LoadingView, StaleBanner } from '@/components/state-views';
import { RowDivider } from '@/components/swipe-row';
import { Text } from '@/components/text';
import { Spacing } from '@/constants/theme';
import { useRequest } from '@/hooks/use-request';
import { useTheme } from '@/hooks/use-theme';
import { api, type MyConversation } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { timeAgo } from '@/lib/format';

/** Your conversations with salons (D-19): about your applications, or from them finding you. */
export default function InboxScreen() {
  const router = useRouter();
  const { data, error, loading, refreshing, reload, refresh } = useRequest(api.conversations, {
    refetchOnFocus: true,
  });

  // The Inbox badge is kept current while the app is open (a push, or a check every 15 seconds):
  // when its count changes, a message came or was read, so read the list again.
  const { user } = useAuth();
  const unread = user?.unreadMessages ?? 0;
  const counted = useRef(unread);
  useEffect(() => {
    if (counted.current === unread) return;
    counted.current = unread;
    void reload();
  }, [unread, reload]);

  if (loading && !data) return <LoadingView />;
  if (error && !data) return <ErrorView message={error} onRetry={reload} />;
  const items = data?.items ?? [];

  if (!items.length) {
    return (
      <Screen refreshing={refreshing} onRefresh={refresh}>
        <StaleBanner message={data ? error : null} onRetry={reload} />
        <EmptyView
          icon="inbox"
          title="No messages yet"
          body="Salons write first, about your applications or your profile. Their messages show here, and you can reply."
          actionLabel="Find jobs"
          onAction={() => router.navigate('/')}
        />
      </Screen>
    );
  }

  return (
    <Screen refreshing={refreshing} onRefresh={refresh}>
      <StaleBanner message={data ? error : null} onRetry={reload} />
      <Card style={styles.list}>
        {items.map((item, i) => (
          <Fragment key={item.id}>
            {i > 0 ? <RowDivider /> : null}
            <Row
              item={item}
              onPress={() => router.push({ pathname: '/inbox/[id]', params: { id: item.id } })}
            />
          </Fragment>
        ))}
      </Card>
    </Screen>
  );
}

/** "Blocked" or "Hidden": what you did about this salon, if anything (blocking hides too). */
function standing(item: MyConversation) {
  return item.blocked ? 'Blocked' : item.hidden ? 'Hidden' : null;
}

/** What the last message said, from your side. */
function preview(item: MyConversation) {
  const last = item.lastMessage;
  if (!last) return '';
  if (last.kind !== 'text') return noteLine(last, 'seeker');
  return `${last.from === 'seeker' ? 'You: ' : ''}${last.body}`;
}

function Row({ item, onPress }: { item: MyConversation; onPress: () => void }) {
  const theme = useTheme();
  const unread = item.unreadMessages > 0;
  const label = standing(item);
  const said = preview(item);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={[
        item.salon.name,
        label,
        item.awaitingReply ? 'waiting for your reply' : null,
        unread ? 'unread' : null,
        said,
        timeAgo(item.lastMessageAt),
      ]
        .filter(Boolean)
        .join(', ')}
      style={({ pressed }) => [styles.row, { opacity: pressed ? 0.6 : 1 }]}>
      <SalonLogo uri={item.salon.logoUrl} name={item.salon.name} size={40} />
      <View style={styles.flex}>
        <View style={styles.titleRow}>
          <Text variant={unread ? 'bodyStrong' : 'body'} numberOfLines={1} style={styles.flex}>
            {item.salon.name}
          </Text>
          {label ? <Pill label={label} /> : null}
          {/* Read or not, the salon wrote last: the Profile tab's "To reply to" counts these (D-50). */}
          {item.awaitingReply ? <Pill label="To reply" tone="brand" /> : null}
          <Text variant="caption" color={unread ? 'brand' : 'textMuted'}>
            {timeAgo(item.lastMessageAt)}
          </Text>
          {unread ? <View style={[styles.dot, { backgroundColor: theme.brand }]} /> : null}
        </View>
        <Text variant="small" color={unread ? 'text' : 'textSecondary'} numberOfLines={1}>
          {said}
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
