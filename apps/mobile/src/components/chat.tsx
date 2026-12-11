import {
  APPLICATION_STATUSES,
  type ApplicationStatus,
  labelFor,
  withMessage,
} from '@salonstaff/shared';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import {
  Alert,
  FlatList,
  KeyboardAvoidingView,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { Chip } from '@/components/chip';
import { Icon } from '@/components/icon';
import { ProfilePhoto } from '@/components/profile-photo';
import { Text } from '@/components/text';
import { Radius, Spacing } from '@/constants/theme';
import { useLiveConversation } from '@/hooks/use-live-conversation';
import { useKeyboardOffset } from '@/hooks/use-keyboard-offset';
import { useTheme } from '@/hooks/use-theme';
import { errorMessage, type Message } from '@/lib/api';
import { messageTime, splitName } from '@/lib/format';
import { loadMessageTone, playMessageTone } from '@/lib/message-tone';

/**
 * A conversation between a salon and a job seeker (D-19), from either side (`me`): live while on
 * screen (D-18), with a "new messages" button when they write while you're reading further up,
 * and the reply box.
 */
export function Chat({
  me = 'seeker',
  quickReplies,
  messages,
  setMessages,
  livePath,
  onTheirs,
  canSend,
  sendHint,
  placeholder,
  emptyText,
  send,
  header,
  pinned,
  after,
}: {
  /** Whose side this is: the job seeker's (their inbox) or the salon's. */
  me?: 'seeker' | 'salon';
  /** Ready-made replies above the box (the salon's side), each filling it in. */
  quickReplies?: { label: string; text: string }[];
  messages: Message[];
  /** Changes the screen's copy of the messages. */
  setMessages: (update: (messages: Message[]) => Message[]) => void;
  /** The conversation's socket, once there is one. */
  livePath: string | undefined;
  /** They wrote, or the socket came back: read the conversation again (marks it read). */
  onTheirs: () => void;
  canSend: boolean;
  sendHint: string | null;
  placeholder: string;
  emptyText: string;
  send: (body: string) => Promise<Message>;
  /** Above the messages, e.g. the job; it scrolls away with them. */
  header?: ReactNode;
  /** Stuck under the screen's title while the messages scroll, e.g. the jobs it's about. */
  pinned?: ReactNode;
  /**
   * Shown below messages, by message ID: the team's AI catch-ups, each after the last message it
   * covers. `key` changes whenever any of them does; a new `scrollKey` scrolls to the bottom.
   */
  after?: { nodes: Record<string, ReactNode>; key: string; scrollKey: string | null };
}) {
  const theme = useTheme();
  const keyboardOffset = useKeyboardOffset();
  const insets = useSafeAreaInsets();
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const list = useRef<FlatList<Message>>(null);
  // The newest message when you scrolled up from the bottom to read; null while you're at the
  // bottom. Anything the salon sends after it waits below, behind the "new messages" button.
  const [readTo, setReadTo] = useState<string | null>(null);
  const them = me === 'seeker' ? 'salon' : 'seeker';
  useEffect(() => {
    if (after?.scrollKey) list.current?.scrollToOffset({ offset: 0, animated: true });
  }, [after?.scrollKey]);
  const { typing, live } = useLiveConversation(livePath, me, {
    onMessage(message) {
      setMessages((prev) => withMessage(prev, message));
      if (message.from !== them) return;
      if (message.kind === 'text') playMessageTone();
      onTheirs();
    },
    onReconnect: onTheirs,
  });
  useEffect(() => {
    if (livePath) loadMessageTone();
  }, [livePath]);

  async function submit() {
    const sent = draft;
    const body = sent.trim();
    if (!body || sending) return;
    setSending(true);
    try {
      const message = await send(body);
      // Clear only what was sent: anything typed since stays in the box.
      setDraft((now) => (now.startsWith(sent) ? now.slice(sent.length).trimStart() : now));
      live.current?.sent();
      setMessages((prev) => withMessage(prev, message));
      toNewest();
    } catch (err) {
      Alert.alert('Couldn’t send it', errorMessage(err));
    } finally {
      setSending(false);
    }
  }

  // The list is inverted: offset 0 is the bottom, where the newest message is.
  function onScroll(event: NativeSyntheticEvent<NativeScrollEvent>) {
    const atBottom = event.nativeEvent.contentOffset.y <= AT_BOTTOM_WITHIN;
    if (atBottom && readTo !== null) setReadTo(null);
    if (!atBottom && readTo === null) setReadTo(messages.at(-1)?.id ?? null);
  }

  function toNewest() {
    list.current?.scrollToOffset({ offset: 0, animated: true });
  }

  const readIndex = readTo === null ? -1 : messages.findIndex((m) => m.id === readTo);
  const newBelow =
    readIndex < 0 ? 0 : messages.slice(readIndex + 1).filter((m) => m.from === them).length;
  const newestFirst = [...messages].reverse();

  return (
    <KeyboardAvoidingView
      style={[styles.flex, { backgroundColor: theme.background }]}
      behavior="padding"
      keyboardVerticalOffset={keyboardOffset}>
      {pinned ? (
        <View style={[styles.pinned, { borderBottomColor: theme.border }]}>{pinned}</View>
      ) : null}
      {messages.length ? (
        <View style={styles.flex}>
          {/* Inverted, so the newest message stays at the bottom, above the keyboard too. */}
          <FlatList
            ref={list}
            inverted
            data={newestFirst}
            keyExtractor={(m) => m.id}
            contentContainerStyle={styles.list}
            keyboardDismissMode="interactive"
            onScroll={onScroll}
            scrollEventThrottle={100}
            // Reading further up, a new message doesn't move what you're reading.
            maintainVisibleContentPosition={{
              minIndexForVisible: 0,
              autoscrollToTopThreshold: AT_BOTTOM_WITHIN,
            }}
            extraData={after?.key}
            renderItem={({ item, index }) => (
              <>
                <Item
                  me={me}
                  message={item}
                  before={newestFirst.slice(index + 1).find((m) => m.kind === 'text')}
                  previous={newestFirst[index + 1]}
                />
                {after?.nodes[item.id] ?? null}
              </>
            )}
            // Inverted, so the footer sits above the oldest message.
            ListFooterComponent={header ? <>{header}</> : undefined}
          />
          {readTo !== null && (
            <Pressable
              onPress={toNewest}
              accessibilityRole="button"
              accessibilityLabel={newBelow ? newMessagesLabel(newBelow) : 'Go to the newest message'}
              style={[
                styles.toNewest,
                newBelow
                  ? { backgroundColor: theme.brandFill }
                  : { backgroundColor: theme.surface, borderColor: theme.border },
              ]}>
              {newBelow ? (
                <Text variant="smallStrong" style={{ color: theme.onBrandFill }}>
                  {newMessagesLabel(newBelow)}
                </Text>
              ) : null}
              <Icon name="chevronDown" size={14} color={newBelow ? theme.onBrandFill : theme.text} />
            </Pressable>
          )}
        </View>
      ) : (
        <View style={styles.flex}>
          {header ? <View style={styles.emptyHeader}>{header}</View> : null}
          <View style={[styles.flex, styles.emptyWrap]}>
            <Text variant="small" color="textSecondary" style={styles.empty}>
              {emptyText}
            </Text>
          </View>
        </View>
      )}
      {typing && (
        <Text variant="caption" color="textMuted" style={styles.typing} accessibilityLiveRegion="polite">
          {typing} is typing…
        </Text>
      )}
      <View
        style={[
          styles.composer,
          { borderTopColor: theme.border, paddingBottom: Math.max(insets.bottom, Spacing.three) },
        ]}>
        {canSend && quickReplies?.length && !draft ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.quickReplies}
            keyboardShouldPersistTaps="handled">
            {quickReplies.map((reply) => (
              <Chip key={reply.label} label={reply.label} onPress={() => setDraft(reply.text)} />
            ))}
          </ScrollView>
        ) : null}
        {canSend ? (
          <View style={styles.inputRow}>
            <TextInput
              value={draft}
              onChangeText={(text) => {
                setDraft(text);
                live.current?.typing();
              }}
              placeholder={placeholder}
              placeholderTextColor={theme.textMuted}
              multiline
              maxLength={2000}
              style={[
                styles.input,
                { color: theme.text, backgroundColor: theme.surface, borderColor: theme.border },
              ]}
            />
            <Button
              title="Send"
              size="sm"
              loading={sending}
              disabled={!draft.trim()}
              onPress={submit}
              style={styles.send}
            />
          </View>
        ) : (
          <Text variant="small" color="textSecondary">
            {sendHint}
          </Text>
        )}
      </View>
    </KeyboardAvoidingView>
  );
}

/**
 * A message, or a line saying the salon looked at your number; "About {job}" when it differs from
 * the last message before it (`before`).
 */
function Item({
  me,
  message,
  before,
  previous,
}: {
  me: 'seeker' | 'salon';
  message: Message;
  before: Message | undefined;
  /** The item just before it in time, whatever its kind. */
  previous: Message | undefined;
}) {
  const about = message.about?.jobTitle;
  const turned = about && about !== before?.about?.jobTitle;
  return (
    <View style={styles.item}>
      {turned ? (
        <Text variant="caption" color="textMuted" style={styles.centred}>
          About {about}
        </Text>
      ) : null}
      {message.kind !== 'text' ? (
        <Text variant="caption" color="textMuted" style={styles.centred}>
          {noteLine(message, me)} · {messageTime(message.createdAt)}
          {message.teamOnly ? ' · Only your team sees this' : ''}
        </Text>
      ) : (
        <Bubble me={me} message={message} showSender={startsGroup(message, previous)} />
      )}
    </View>
  );
}

/** Who wrote it and when shows over the first of a run: a new sender, or a gap of 5 minutes. */
function startsGroup(message: Message, previous: Message | undefined) {
  if (!previous || previous.kind !== 'text') return true;
  if (previous.from !== message.from || previous.senderName !== message.senderName) return true;
  return (
    new Date(message.createdAt).getTime() - new Date(previous.createdAt).getTime() >= GROUP_GAP_MS
  );
}

/** The writer's picture, on the line with their name and the time (as tall as it, near enough). */
const AVATAR = 18;

function Bubble({
  me,
  message,
  showSender,
}: {
  me: 'seeker' | 'salon';
  message: Message;
  showSender: boolean;
}) {
  const theme = useTheme();
  const mine = message.from === me;
  return (
    <View style={[styles.messageRow, mine ? styles.mine : styles.left]}>
      {/* Over the first of a run: the writer's picture (D-31), their name and the time, on one line. */}
      {showSender ? (
        <View style={[styles.senderLine, mine ? styles.mineSenderLine : null]}>
          <ProfilePhoto
            photoUrl={message.senderPhotoUrl}
            {...splitName(message.senderName ?? '')}
            size={AVATAR}
          />
          <Text variant="caption" color="textMuted" style={styles.shrink} numberOfLines={1}>
            {mine && me === 'seeker'
              ? 'You'
              : (message.senderName ?? (me === 'seeker' ? 'The salon' : 'Them'))}{' '}
            · {messageTime(message.createdAt)}
          </Text>
        </View>
      ) : null}
      <View
        style={[
          styles.bubble,
          {
            backgroundColor: mine ? theme.brandFill : theme.surface,
            borderColor: mine ? theme.brandFill : theme.border,
          },
        ]}>
        <Text style={{ color: mine ? theme.onBrandFill : theme.text }} selectable>
          {message.body}
        </Text>
      </View>
    </View>
  );
}

function newMessagesLabel(count: number) {
  return count === 1 ? '1 new message' : `${count} new messages`;
}

/** How close to the bottom still counts as reading the newest message. */
const AT_BOTTOM_WITHIN = 40;
/** Messages closer together than this share one sender line. */
const GROUP_GAP_MS = 5 * 60 * 1000;
const COMPOSER_HEIGHT = 44;
const LINE_HEIGHT = 20;

const styles = StyleSheet.create({
  flex: { flex: 1 },
  quickReplies: { gap: Spacing.two, paddingBottom: Spacing.two },
  list: { padding: Spacing.four, gap: Spacing.three, flexGrow: 1 },
  item: { gap: Spacing.three },
  centred: { textAlign: 'center' },
  typing: { paddingHorizontal: Spacing.four, paddingBottom: Spacing.two },
  toNewest: {
    position: 'absolute',
    bottom: Spacing.three,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
    minHeight: 36,
    minWidth: 36,
    justifyContent: 'center',
    paddingHorizontal: Spacing.three,
    borderRadius: Radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'transparent',
    shadowColor: '#000',
    shadowOpacity: 0.15,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 3,
  },
  emptyHeader: { paddingHorizontal: Spacing.four, paddingTop: Spacing.four },
  pinned: {
    paddingHorizontal: Spacing.four,
    paddingBottom: Spacing.three,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  emptyWrap: { justifyContent: 'center', padding: Spacing.five },
  empty: { textAlign: 'center' },
  messageRow: { maxWidth: '85%', gap: Spacing.one },
  // Yours on the right: the bubble and its line (the picture on the outside edge).
  mine: { alignSelf: 'flex-end', alignItems: 'flex-end' },
  left: { alignSelf: 'flex-start', alignItems: 'flex-start' },
  senderLine: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one + Spacing.half },
  mineSenderLine: { flexDirection: 'row-reverse' },
  shrink: { flexShrink: 1 },
  bubble: {
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    borderRadius: Radius.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
  composer: {
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.three,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  // The box and Send share a height; Send stays at the bottom as a long reply grows the box.
  inputRow: { flexDirection: 'row', alignItems: 'flex-end', gap: Spacing.two },
  input: {
    letterSpacing: 0, // See text-field.tsx: iOS reuses inputs and keeps an old spacing.
    flex: 1,
    minHeight: COMPOSER_HEIGHT,
    maxHeight: 140,
    paddingHorizontal: Spacing.three,
    // iOS adds its own top inset to a multi-line box unless both are set: this centres one line.
    paddingTop: (COMPOSER_HEIGHT - LINE_HEIGHT) / 2,
    paddingBottom: (COMPOSER_HEIGHT - LINE_HEIGHT) / 2,
    fontSize: 16,
    lineHeight: LINE_HEIGHT,
    textAlignVertical: 'center',
    borderRadius: Radius.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
  send: { minHeight: COMPOSER_HEIGHT },
});

/** A note in the conversation (D-51), as the side reading it says it. */
export function noteLine(message: Message, me: 'seeker' | 'salon'): string {
  const salonSide = message.senderName ?? (me === 'seeker' ? 'The salon' : 'Your team');
  const job = message.about ? ` for ${message.about.jobTitle}` : '';
  const stage = (status: ApplicationStatus | null) =>
    !status ? '' : me === 'salon' && status === 'submitted' ? 'New' : labelFor(APPLICATION_STATUSES, status);
  switch (message.kind) {
    case 'number_viewed':
      return `${salonSide} looked at ${me === 'seeker' ? 'your' : 'their'} number`;
    case 'status_changed':
      if (me === 'seeker') {
        return message.toStatus === 'declined'
          ? `The salon isn’t progressing your application${job}`
          : `Your application${job} moved to ${stage(message.toStatus)}`;
      }
      return `${salonSide} moved the application${job} from ${stage(message.fromStatus)} to ${stage(message.toStatus)}`;
    case 'withdrawn':
      return me === 'seeker'
        ? `You withdrew your application${job}`
        : `${message.senderName ?? 'They'} withdrew their application${job}`;
    case 'closed':
      return `${salonSide} closed the conversation`;
    case 'reopened':
      return `${salonSide} reopened the conversation`;
    default:
      return message.body;
  }
}
