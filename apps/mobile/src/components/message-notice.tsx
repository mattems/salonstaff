import * as Haptics from 'expo-haptics';
import { addNotificationReceivedListener } from 'expo-notifications';
import { usePathname } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/icon';
import { SalonLogo } from '@/components/job-card';
import { ProfilePhoto } from '@/components/profile-photo';
import { Text } from '@/components/text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { api } from '@/lib/api';
import { splitName } from '@/lib/format';
import { loadMessageTone, playMessageTone } from '@/lib/message-tone';
import { useSalons } from '@/lib/salons';
import { conversationOf, type Destination, pushAvailable } from '@/lib/push-notifications';

/** How long a notice stays before it slides away. */
const SHOWN_FOR_MS = 5_000;

type Notice = {
  title: string;
  body: string;
  path: string;
  destination: Destination;
  /** The salon's logo and the sender's photo, overlapping; the chat icon when they couldn't be found. */
  pictures?: Pictures;
};

type Pictures = {
  side: 'seeker' | 'salon';
  salon: { name: string; logoUrl: string | null };
  /** Who wrote: someone on the salon's team (when it says), or the job seeker. */
  person: { name: string; photoUrl: string | null } | null;
};

/** Your salons' logos, by salon ID (a salon's conversations name the salon, not its logo). */
type LogoOf = (salonId: string) => string | null;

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
  kind: side,
  unread,
  pushes,
}: {
  onOpen(destination: Destination): void;
  /** Whose messages: a job seeker's inbox, or a salon account's (D-61). */
  kind: 'seeker' | 'salon';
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
  // A message at any of your businesses' salons (D-76): opening it moves you into its business.
  const { allSalons } = useSalons();
  const logos = useRef<LogoOf>(() => null);

  useEffect(() => {
    logos.current = (id) => allSalons.find((salon) => salon.id === id)?.logoUrl ?? null;
  }, [allSalons]);

  useEffect(() => {
    here.current = pathname;
  }, [pathname]);

  // Reduce Motion: the notice fades in and out where it is, without sliding or springing.
  const [still, setStill] = useState(false);
  useEffect(() => {
    void AccessibilityInfo.isReduceMotionEnabled().then(setStill);
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setStill);
    return () => sub.remove();
  }, []);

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
      const fromPush = { title: title ?? 'New message', body: body ?? '', ...conversation };
      // The push has no pictures: find them in the conversation list, and show it anyway if not.
      const sideOf = conversation.path.startsWith('/inbox/') ? 'seeker' : 'salon';
      findNotice(sideOf, logos.current, conversation.path)
        .catch(() => null)
        .then((found) => show({ ...fromPush, pictures: found?.pictures }));
    });
    return () => subscription.remove();
  }, [show]);

  // Without pushes: more unread than last time means a new message. Not on the first count, or
  // after someone else signs in (a different count altogether).
  const counted = useRef<{ side: string; unread: number } | null>(null);
  useEffect(() => {
    const before = counted.current;
    counted.current = { side, unread };
    if (pushes || !before || before.side !== side || unread <= before.unread) return;
    let live = true;
    findNotice(side, logos.current)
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
    if (still) Animated.timing(shown, { toValue: 1, duration: 180, useNativeDriver: true }).start();
    else Animated.spring(shown, { toValue: 1, useNativeDriver: true, bounciness: 4 }).start();
    const hide = setTimeout(dismiss, SHOWN_FOR_MS);
    return () => clearTimeout(hide);
  }, [notice, shown, dismiss, still]);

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
            {
              translateY: shown.interpolate({ inputRange: [0, 1], outputRange: [still ? 0 : -24, 0] }),
            },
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
        {notice.pictures ? (
          <NoticePictures pictures={notice.pictures} />
        ) : (
          <Icon name="chat" size={18} color={theme.brand} />
        )}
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

/**
 * A conversation as a notice, with its pictures: the one at `path` (a push named it), or else the
 * newest with an unread message from the other side.
 */
async function findNotice(
  side: 'seeker' | 'salon',
  logoOf: LogoOf,
  path?: string,
): Promise<Notice | null> {
  if (side === 'seeker') {
    const { items } = await api.conversations();
    const found = items.find((c) =>
      path
        ? `/inbox/${c.id}` === path
        : c.unreadMessages > 0 &&
          !c.hidden &&
          !c.blocked &&
          c.lastMessage?.from === 'salon' &&
          c.lastMessage.kind === 'text',
    );
    if (!found?.lastMessage) return null;
    const { senderName, senderPhotoUrl } = found.lastMessage;
    return {
      title: senderName ? `${senderName} from ${found.salon.name}` : found.salon.name,
      body: found.lastMessage.body,
      path: `/inbox/${found.id}`,
      destination: { kind: 'seeker', screen: { pathname: '/inbox/[id]', params: { id: found.id } } },
      pictures: {
        side,
        salon: found.salon,
        person: senderName ? { name: senderName, photoUrl: senderPhotoUrl } : null,
      },
    };
  }
  const { items } = await api.salon.conversations(undefined);
  const found = items.find((c) =>
    path
      ? `/hire/conversation/${c.salon.id}/${c.candidateId}` === path
      : c.unreadMessages > 0 && c.lastMessage?.from === 'seeker' && c.lastMessage.kind === 'text',
  );
  if (!found?.lastMessage) return null;
  const params = { salonId: found.salon.id, userId: found.candidateId };
  return {
    title: `${found.name.split(' ')[0] || 'Someone'} replied`,
    body: found.lastMessage.body,
    path: `/hire/conversation/${params.salonId}/${params.userId}`,
    destination: {
      kind: 'salon',
      screen: { pathname: '/hire/conversation/[salonId]/[userId]', params },
    },
    pictures: {
      side,
      salon: { name: found.salon.name, logoUrl: logoOf(found.salon.id) },
      person: { name: found.name, photoUrl: found.photoUrl },
    },
  };
}

const PICTURE = 40;
const BADGE = 22;
/** The ring around the smaller picture, in the card's colour, so it stands off the bigger one. */
const RING = 2;

/**
 * The salon's logo and the person's photo, the smaller one over the bigger one's corner: to a job
 * seeker the salon is bigger (with whoever on its team wrote), to a salon the job seeker is.
 */
function NoticePictures({ pictures }: { pictures: Pictures }) {
  const theme = useTheme();
  const { side, salon, person } = pictures;
  const logo = (size: number) => <SalonLogo uri={salon.logoUrl} name={salon.name} size={size} />;
  const photo = (size: number) =>
    person ? (
      <ProfilePhoto photoUrl={person.photoUrl} {...splitName(person.name)} size={size} />
    ) : null;
  const [big, small, smallRadius] =
    side === 'seeker'
      ? [logo(PICTURE), photo(BADGE), BADGE / 2 + RING]
      : [photo(PICTURE), logo(BADGE), BADGE / 4 + RING];
  return (
    <View style={styles.pictures} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {big}
      {small ? (
        <View
          style={[
            styles.badge,
            { borderRadius: smallRadius, borderColor: theme.surface, backgroundColor: theme.surface },
          ]}>
          {small}
        </View>
      ) : null}
    </View>
  );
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
  // Room for the small picture to hang off the big one's bottom right corner.
  pictures: { width: PICTURE + 6, height: PICTURE + 6 },
  badge: { position: 'absolute', right: 0, bottom: 0, borderWidth: RING },
});
