import { APPLICATION_STATUSES, labelFor } from '@salonstaff/shared';
import * as WebBrowser from 'expo-web-browser';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { Fragment, useEffect, useState } from 'react';
import { Alert, Pressable, StyleSheet } from 'react-native';

import { Card } from '@/components/card';
import { Chat } from '@/components/chat';
import { useToolbarIcon } from '@/components/header-items';
import { Icon } from '@/components/icon';
import { Pill } from '@/components/pill';
import { ErrorView, LoadingView } from '@/components/state-views';
import { RowDivider } from '@/components/swipe-row';
import { Text } from '@/components/text';
import { Spacing } from '@/constants/theme';
import { useRequest } from '@/hooks/use-request';
import { useTheme } from '@/hooks/use-theme';
import { api, type ConversationThread, errorMessage } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { siteUrl } from '@/lib/config';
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

  function hide() {
    Alert.alert(
      `Hide from ${salon.name}?`,
      'They won’t see or contact you unless you apply to one of their jobs.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Hide',
          style: 'destructive',
          onPress: async () => {
            setHiding(true);
            try {
              await api.hideFromSalon(salon.id);
              await reload();
            } catch (err) {
              Alert.alert('Couldn’t hide your profile', errorMessage(err));
            } finally {
              setHiding(false);
            }
          },
        },
      ],
    );
  }

  function block() {
    Alert.alert(
      `Block ${salon.name}?`,
      'They won’t be able to see your profile, message you or see your number, even if you applied. You won’t be able to message them either.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Block',
          style: 'destructive',
          onPress: async () => {
            setHiding(true);
            try {
              await api.blockSalon(salon.id);
              await reload();
            } catch (err) {
              Alert.alert('Couldn’t block them', errorMessage(err));
            } finally {
              setHiding(false);
            }
          },
        },
      ],
    );
  }

  async function unblock() {
    setHiding(true);
    try {
      await api.unblockSalon(salon.id);
      await reload();
    } catch (err) {
      Alert.alert('Couldn’t unblock them', errorMessage(err));
    } finally {
      setHiding(false);
    }
  }

  return (
    <>
      <Stack.Screen options={{ title: salon.name }} />
      <Stack.Toolbar placement="right">
        <Stack.Toolbar.Menu icon={moreIcon} accessibilityLabel="More">
          {/* An unlisted salon (D-38) has no page to open. */}
          {salon.listed ? (
            <Stack.Toolbar.MenuAction
              onPress={() => void WebBrowser.openBrowserAsync(siteUrl(salon.path))}>
              View salon
            </Stack.Toolbar.MenuAction>
          ) : null}
          <Stack.Toolbar.MenuAction
            destructive
            disabled={data.hidden || hiding}
            subtitle={data.hidden ? 'Hidden' : undefined}
            onPress={hide}>
            {`Hide from ${salon.name}`}
          </Stack.Toolbar.MenuAction>
          <Stack.Toolbar.MenuAction
            destructive={!data.blocked}
            disabled={hiding}
            onPress={data.blocked ? () => void unblock() : block}>
            {data.blocked ? `Unblock ${salon.name}` : `Block ${salon.name}`}
          </Stack.Toolbar.MenuAction>
          <Stack.Toolbar.MenuAction
            destructive
            onPress={() =>
              router.push({
                pathname: '/inbox/report',
                params: { id, name: salon.name, blocked: data.blocked ? '1' : '0' },
              })
            }>
            Report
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
        emptyText="No messages yet."
        send={(body) => api.sendMessage(id, body)}
        // The jobs you applied for stay in view, a tap away; otherwise, how they found you.
        pinned={data.applications.length ? <Jobs thread={data} /> : undefined}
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
