import { APPLICATION_STATUSES, labelFor } from '@salonstaff/shared';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { Fragment, useEffect, useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { Chat } from '@/components/chat';
import { useToolbarIcon } from '@/components/header-items';
import { Icon } from '@/components/icon';
import { Pill } from '@/components/pill';
import { ErrorView, LoadingView, StaleBanner } from '@/components/state-views';
import { RowDivider } from '@/components/swipe-row';
import { Text } from '@/components/text';
import { Spacing } from '@/constants/theme';
import { useRequest } from '@/hooks/use-request';
import { useTheme } from '@/hooks/use-theme';
import { api, type ConversationThread, errorMessage } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { STATUS_TONES } from '@/lib/status';

/**
 * Your conversation with one salon (D-19): about your applications, or from them finding your
 * profile, with the times they looked at your number. Opening it reads it.
 */
export default function ConversationScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { refresh: refreshMe } = useAuth();
  const router = useRouter();
  const moreIcon = useToolbarIcon('more');
  const icons = {
    store: useToolbarIcon('store'),
    eye: useToolbarIcon('eye'),
    eyeSlash: useToolbarIcon('eyeSlash'),
    block: useToolbarIcon('block'),
    report: useToolbarIcon('report'),
  };
  const [hiding, setHiding] = useState(false);
  const { data, error, loading, reload, setData } = useRequest(() => api.conversation(id), {
    key: id,
    refetchOnFocus: true,
  });

  // Opening it read the salon's messages: bring the Inbox badge up to date.
  const threadId = data?.id;
  useEffect(() => {
    if (threadId) void refreshMe();
  }, [threadId, refreshMe]);

  if (loading && !data) return <LoadingView />;
  if (error && !data) return <ErrorView message={error} onRetry={reload} />;
  if (!data) return null;
  const { salon } = data;

  /** Runs one of the menu's or banners' changes, then reads the conversation again. */
  async function change(action: () => Promise<unknown>, failed: string) {
    setHiding(true);
    try {
      await action();
      await reload();
    } catch (err) {
      Alert.alert(failed, errorMessage(err));
    } finally {
      setHiding(false);
    }
  }

  function hide() {
    Alert.alert(
      `Hide your profile from ${salon.name}?`,
      'They won’t see your profile or contact you unless you apply to one of their jobs. You can show it to them again from here.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Hide my profile',
          onPress: () =>
            void change(() => api.hideFromSalon(salon.id), 'Couldn’t hide your profile'),
        },
      ],
    );
  }

  function block() {
    Alert.alert(`Block ${salon.name}?`, BLOCK_MEANS, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Block',
        style: 'destructive',
        onPress: () => void change(() => api.blockSalon(salon.id), 'Couldn’t block them'),
      },
    ]);
  }

  // Unblocking leaves your profile hidden from them; showing it again unblocks them too.
  const unblock = () => void change(() => api.unblockSalon(salon.id), 'Couldn’t unblock them');
  const show = () =>
    void change(() => api.unhideFromSalon(salon.id), 'Couldn’t show your profile to them');

  return (
    <>
      <Stack.Screen options={{ title: salon.name }} />
      <Stack.Toolbar placement="right">
        {/* Each item's words are a plain string: Android's menu draws nothing else. */}
        <Stack.Toolbar.Menu icon={moreIcon} accessibilityLabel="More">
          {/* An unlisted salon (D-38) has no page to open. */}
          {salon.listed ? (
            <Stack.Toolbar.MenuAction
              icon={icons.store}
              onPress={() =>
                router.push({
                  pathname: '/salons/[id]',
                  params: { id: salon.id, path: salon.path },
                })
              }>
              View salon
            </Stack.Toolbar.MenuAction>
          ) : null}
          {!data.hidden ? (
            <Stack.Toolbar.MenuAction
              icon={icons.eyeSlash}
              disabled={hiding}
              onPress={hide}>
              {`Hide my profile from ${salon.name}`}
            </Stack.Toolbar.MenuAction>
          ) : null}
          {data.blocked ? (
            <Stack.Toolbar.MenuAction
              icon={icons.block}
              disabled={hiding}
              subtitle="Your profile stays hidden from them"
              onPress={unblock}>
              {`Unblock ${salon.name}`}
            </Stack.Toolbar.MenuAction>
          ) : null}
          {data.hidden ? (
            <Stack.Toolbar.MenuAction
              icon={icons.eye}
              disabled={hiding}
              onPress={show}>
              {data.blocked
                ? `Unblock and show my profile to ${salon.name} again`
                : `Show my profile to ${salon.name} again`}
            </Stack.Toolbar.MenuAction>
          ) : null}
          {!data.blocked ? (
            <Stack.Toolbar.MenuAction
              destructive
              icon={icons.block}
              disabled={hiding}
              onPress={block}>
              {`Block ${salon.name}`}
            </Stack.Toolbar.MenuAction>
          ) : null}
          <Stack.Toolbar.MenuAction
            icon={icons.report}
            onPress={() =>
              router.push({
                pathname: '/inbox/report',
                params: { id, name: salon.name, blocked: data.blocked ? '1' : '0' },
              })
            }>
            {`Report ${salon.name}`}
          </Stack.Toolbar.MenuAction>
        </Stack.Toolbar.Menu>
      </Stack.Toolbar>
      <Chat
        messages={data.messages}
        setMessages={(update) =>
          setData((prev) => (prev ? { ...prev, messages: update(prev.messages) } : prev))
        }
        livePath={`/v1/me/conversations/${id}/live`}
        onTheirs={() => void reload().then(refreshMe)}
        canSend={data.canSend}
        sendHint={data.sendHint}
        placeholder="Message"
        // A job seeker can't write first: say so, unless it's their own block that stops them.
        emptyText={
          data.canSend || data.blocked
            ? 'No messages yet.'
            : `No messages yet. Salons write first: you can reply once ${salon.name} writes to you.`
        }
        send={(body) => api.sendMessage(id, body)}
        // What you did about the salon, with its undo, and the jobs you applied for, a tap away.
        pinned={
          error || data.hidden || data.applications.length ? (
            <View style={styles.pinned}>
              <StaleBanner message={error} onRetry={reload} />
              {data.blocked ? (
                <Standing
                  text={`You blocked ${salon.name}. They can’t see your profile, message you or see your number, and you can’t message them.`}
                  action="Unblock"
                  busy={hiding}
                  onPress={unblock}
                />
              ) : data.hidden ? (
                <Standing
                  text={`Your profile is hidden from ${salon.name}. They only see it if you apply to one of their jobs.`}
                  action="Show it again"
                  busy={hiding}
                  onPress={show}
                />
              ) : null}
              {data.applications.length ? <Jobs thread={data} /> : null}
            </View>
          ) : undefined
        }
        // Otherwise, how they found you.
        header={
          data.applications.length ? undefined : (
            <Card>
              <Text variant="small" color="textSecondary">
                They found your profile.
              </Text>
            </Card>
          )
        }
      />
    </>
  );
}

/** What blocking does, in the same words wherever it is offered (the report sheet too). */
const BLOCK_MEANS =
  'They won’t be able to see your profile, message you or see your number, even if you applied. You won’t be able to message them either.';

/** That you blocked the salon or hid your profile from it, with the way back. */
function Standing({
  text,
  action,
  busy,
  onPress,
}: {
  text: string;
  action: string;
  busy: boolean;
  onPress: () => void;
}) {
  return (
    <Card style={styles.standing}>
      <Text variant="small" color="textSecondary" style={styles.flex}>
        {text}
      </Text>
      <Button title={action} variant="secondary" size="sm" loading={busy} onPress={onPress} />
    </Card>
  );
}

/** Your applications to the salon: each opens the application. */
function Jobs({ thread }: { thread: ConversationThread }) {
  const theme = useTheme();
  const router = useRouter();
  return (
    <Card style={styles.list}>
      {thread.applications.map((application, i) => (
        <Fragment key={application.id}>
          {i > 0 ? <RowDivider /> : null}
          <Pressable
            onPress={() =>
              router.push({ pathname: '/applications/[id]', params: { id: application.id } })
            }
            accessibilityRole="button"
            style={({ pressed }) => [styles.row, { opacity: pressed ? 0.6 : 1 }]}>
            <Text variant="bodyStrong" numberOfLines={1} style={styles.flex}>
              {application.jobTitle}
            </Text>
            <Pill
              label={labelFor(APPLICATION_STATUSES, application.status)}
              tone={STATUS_TONES[application.status]}
            />
            <Icon name="chevronRight" size={14} color={theme.textMuted} />
          </Pressable>
        </Fragment>
      ))}
    </Card>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  pinned: { gap: Spacing.three },
  standing: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  // Rows run edge to edge; each row has its own padding.
  list: { padding: 0, gap: 0, overflow: 'hidden' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.three,
  },
});
