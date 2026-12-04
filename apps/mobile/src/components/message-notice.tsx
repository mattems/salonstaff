import * as Haptics from 'expo-haptics';
import { addNotificationReceivedListener } from 'expo-notifications';
import { usePathname } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/icon';
import { Text } from '@/components/text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { api } from '@/lib/api';
import { loadMessageTone, playMessageTone } from '@/lib/message-tone';
import { conversationOf, type Destination, pushAvailable } from '@/lib/push-notifications';

/** How long a notice stays before it slides away. */
const SHOWN_FOR_MS = 5_000;

type Notice = { title: string; body: string; path: string; destination: Destination };

/** A push and the inbox check can both find the same message: one notice is enough. */
const SAME_NOTICE_WITHIN_MS = 60_000;

/**
 * A message that arrives while the app is open, but not on its conversation: a quiet card at the
 * top of the screen, the message tone and a light tap, in place of the phone's banner and sound
 * (the push handler holds those back). Tapping it opens the conversation; it slides away by itself after a few
 * seconds. On the conversation itself the message arrives live with its tone (D-18), and isn't
 * pushed at all.
 *
 * Pushes bring it when they reach this phone. When they don't (turned off, not allowed, or locally
 * with no key), the inbox check (`useFreshInbox`, every 15 seconds) does: when the unread count
 * goes up, the newest unread conversation shows as the card.
 */
export function MessageNotice({
  onOpen,
  side,
  unread,
  pushes,
}: {
  onOpen(destination: Destination): void;
  /** Whose messages: the job seeker's inbox, or the salon side's. */
  side: 'seeker' | 'salon';
  /** Their unread messages now (the Inbox or Messages badge). */
  unread: number;
  /** Whether pushes about messages reach this phone, and so bring the notice themselves. */
  pushes: boolean;
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const pathname = usePathname();
  const here = useRef(pathname);
  const lastShown = useRef<{ path: string; at: number } | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [shown] = useState(() => new Animated.Value(0));

  useEffect(() => {
    here.current = pathname;
  }, [pathname]);

  // Ready before the first notice, so the tone isn't late.
  useEffect(() => {
    loadMessageTone();
  }, []);

  const show = useCallback((next: Notice) => {
    if (next.path === here.current) return;
    const last = lastShown.current;
    if (last?.path === next.path && Date.now() - last.at < SAME_NOTICE_WITHIN_MS) return;
    lastShown.current = { path: next.path, at: Date.now() };
    setNotice(next);
    playMessageTone();
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    AccessibilityInfo.announceForAccessibility(`${next.title}: ${next.body}`);
  }, []);

  useEffect(() => {
    if (!pushAvailable) return;
    const subscription = addNotificationReceivedListener((notification) => {
      const conversation = conversationOf(notification);
      if (!conversation) return;
      const { title, body } = notification.request.content;
      show({ title: title ?? 'New message', body: body ?? '', ...conversation });
    });
    return () => subscription.remove();
  }, [show]);

  // Without pushes: more unread than last time means a new message. Not on the first count, or
  // after switching sides (a different count altogether).
  const counted = useRef<{ side: string; unread: number } | null>(null);
  useEffect(() => {
    const before = counted.current;
    counted.current = { side, unread };
    if (pushes || !before || before.side !== side || unread <= before.unread) return;
    let live = true;
    newestUnread(side)
      .then((found) => live && found && show(found))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [side, unread, pushes, show]);

  const dismiss = useCallback(() => {
    Animated.timing(shown, { toValue: 0, duration: 180, useNativeDriver: true }).start(
      ({ finished }) => finished && setNotice(null),
    );
  }, [shown]);

  // In, then away again after a few seconds (a newer message starts the wait again).
  useEffect(() => {
    if (!notice) return;
    Animated.spring(shown, { toValue: 1, useNativeDriver: true, bounciness: 4 }).start();
    const hide = setTimeout(dismiss, SHOWN_FOR_MS);
    return () => clearTimeout(hide);
  }, [notice, shown, dismiss]);

  // Opened the conversation another way (the Inbox, say): the notice has done its job.
  useEffect(() => {
    if (notice && pathname === notice.path) dismiss();
  }, [pathname, notice, dismiss]);

  if (!notice) return null;
  return (
    <Animated.View
      pointerEvents="box-none"
      style={[
        styles.wrap,
        {
          top: insets.top + Spacing.two,
          opacity: shown,
          transform: [
            { translateY: shown.interpolate({ inputRange: [0, 1], outputRange: [-24, 0] }) },
          ],
        },
      ]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${notice.title}: ${notice.body}`}
        accessibilityHint="Opens the conversation"
        onPress={() => {
          dismiss();
          onOpen(notice.destination);
        }}
        style={({ pressed }) => [
          styles.card,
          {
            backgroundColor: pressed ? theme.surfaceMuted : theme.surface,
            borderColor: theme.border,
          },
        ]}>
        <Icon name="chat" size={18} color={theme.brand} />
        <View style={styles.text}>
          <Text variant="smallStrong" numberOfLines={1}>
            {notice.title}
          </Text>
          {notice.body ? (
            <Text variant="small" color="textSecondary" numberOfLines={2}>
              {notice.body}
            </Text>
          ) : null}
        </View>
      </Pressable>
    </Animated.View>
  );
}

/** The newest conversation with an unread message from the other side, as a notice. */
async function newestUnread(side: 'seeker' | 'salon'): Promise<Notice | null> {
  if (side === 'seeker') {
    const { items } = await api.conversations();
    const found = items.find(
      (c) =>
        c.unreadMessages > 0 &&
        !c.hidden &&
        !c.blocked &&
        c.lastMessage?.from === 'salon' &&
        c.lastMessage.kind === 'text',
    );
    if (!found?.lastMessage) return null;
    const sender = found.lastMessage.senderName;
    return {
      title: sender ? `${sender} from ${found.salon.name}` : found.salon.name,
      body: found.lastMessage.body,
      path: `/inbox/${found.id}`,
      destination: { screen: { pathname: '/inbox/[id]', params: { id: found.id } } },
    };
  }
  const { items } = await api.salon.conversations();
  const found = items.find(
    (c) =>
      c.unreadMessages > 0 && c.lastMessage?.from === 'seeker' && c.lastMessage.kind === 'text',
  );
  if (!found?.lastMessage) return null;
  const params = { salonId: found.salon.id, userId: found.candidateId };
  return {
    title: `${found.name.split(' ')[0] || 'Someone'} replied`,
    body: found.lastMessage.body,
    path: `/hire/conversation/${params.salonId}/${params.userId}`,
    destination: {
      side: 'salon',
      screen: { pathname: '/hire/conversation/[salonId]/[userId]', params },
    },
  };
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: Spacing.three, right: Spacing.three },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    padding: Spacing.three,
    borderRadius: Radius.lg,
    borderWidth: StyleSheet.hairlineWidth * 2,
    shadowColor: '#000',
    shadowOpacity: 0.12,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },
  text: { flex: 1, gap: Spacing.half },
});
