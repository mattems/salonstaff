import {
  catchUpBlocker,
  fillQuickReply,
  QUICK_REPLIES,
  type SalonApplicationStatus,
} from '@salonstaff/shared';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { type ReactNode, useEffect, useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';

import { ApplicationStatusPicker } from '@/components/application-status';
import { Button } from '@/components/button';
import { CatchUpCard } from '@/components/catch-up-card';
import { Chat } from '@/components/chat';
import { useToolbarIcon } from '@/components/header-items';
import { ProfilePhoto } from '@/components/profile-photo';
import { ErrorView, LoadingView } from '@/components/state-views';
import { Text } from '@/components/text';
import { Radius, Spacing } from '@/constants/theme';
import { useRequest } from '@/hooks/use-request';
import { useTheme } from '@/hooks/use-theme';
import { api, type CandidateConversation, type CatchUp, errorMessage } from '@/lib/api';
import { splitName } from '@/lib/format';
import { useEnterSalon, useSalons } from '@/lib/salons';

/**
 * "Catch me up" (D-30) isn't offered in the app: it sends the job seeker's messages to Anthropic,
 * and Apple wants them asked first (5.1.2(i)), which we don't do yet. The website still has it, and
 * the catch-ups made there show here.
 */
const CATCH_UP_OFFERED = false;

/**
 * Your salon's conversation with a job seeker (D-19), from an application or their profile: live
 * while open (D-18), with quick replies about their latest application, and the team's AI
 * catch-ups in the thread (D-30). Opening it reads it.
 */
export default function SalonConversationScreen() {
  const { salonId, userId } = useLocalSearchParams<{ salonId: string; userId: string }>();
  const { allSalons, refreshSalons } = useSalons();
  // Its business is the one you're in now (D-76), as when a notification opens it.
  useEnterSalon(salonId);
  const salon = allSalons.find((s) => s.id === salonId);
  const { data, error, loading, reload, setData } = useRequest(
    () => api.salon.conversation(salonId, userId),
    { key: `${salonId}/${userId}`, refetchOnFocus: true },
  );
  const router = useRouter();
  const catchUpIcon = useToolbarIcon('sparkles');
  const moreIcon = useToolbarIcon('more');
  const blockIcon = useToolbarIcon('block');
  const reportIcon = useToolbarIcon('report');
  // A catch-up being written, below the newest message; it joins the thread's own once it's back.
  const [asking, setAsking] = useState<string | null>(null);
  // The newest catch-up asked for here, to scroll down to it.
  const [newest, setNewest] = useState<string | null>(null);

  // Opening it read their messages: bring the Messages badge up to date.
  const candidateId = data?.candidateId;
  useEffect(() => {
    if (candidateId) void refreshSalons();
  }, [candidateId, refreshSalons]);

  const setCatchUps = (update: (catchUps: CatchUp[]) => CatchUp[]) =>
    setData((prev) => (prev ? { ...prev, catchUps: update(prev.catchUps) } : prev));

  async function askForCatchUp() {
    const afterId = data?.messages.at(-1)?.id;
    if (!afterId || asking) return;
    setAsking(afterId);
    setNewest(`asking-${afterId}`);
    try {
      const { remainingToday: _, ...written } = await api.salon.summary(salonId, userId);
      setCatchUps((all) => [...all, written]);
      setNewest(written.id);
    } catch (err) {
      Alert.alert('Couldn’t catch you up', errorMessage(err));
    } finally {
      setAsking(null);
    }
  }

  async function toggleCatchUp(catchUp: CatchUp) {
    const hidden = !catchUp.hidden;
    const set = (to: boolean) =>
      setCatchUps((all) => all.map((c) => (c.id === catchUp.id ? { ...c, hidden: to } : c)));
    set(hidden);
    try {
      await api.salon.hideCatchUp(salonId, userId, catchUp.id, hidden);
    } catch (err) {
      set(!hidden);
      Alert.alert('Couldn’t change that', errorMessage(err));
    }
  }

  function deleteCatchUp(catchUp: CatchUp) {
    Alert.alert('Delete this catch-up?', 'It’s deleted for everyone on your salon’s team.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await api.salon.deleteCatchUp(salonId, userId, catchUp.id);
            setCatchUps((all) => all.filter((c) => c.id !== catchUp.id));
          } catch (err) {
            Alert.alert('Couldn’t delete it', errorMessage(err));
          }
        },
      },
    ]);
  }

  async function setClosed(closed: boolean) {
    try {
      await api.salon.setConversationClosed(salonId, userId, closed);
      await reload();
    } catch (err) {
      Alert.alert(closed ? 'Couldn’t close it' : 'Couldn’t reopen it', errorMessage(err));
    }
  }

  async function setBlocked(blocked: boolean) {
    try {
      await api.salon.setBlocked(salonId, userId, blocked);
      await reload();
    } catch (err) {
      Alert.alert(blocked ? 'Couldn’t block them' : 'Couldn’t unblock them', errorMessage(err));
    }
  }

  function block(name: string) {
    Alert.alert(
      `Block ${name}?`,
      'They won’t be able to write to your salon or apply for its jobs. Your team won’t be able to write to them either. You can unblock them from here.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Block', style: 'destructive', onPress: () => void setBlocked(true) },
      ],
    );
  }

  if (loading && !data) return <LoadingView />;
  if (error && !data) return <ErrorView message={error} onRetry={reload} />;
  if (!data) return null;

  const firstName = data.name.split(' ')[0] || 'them';
  const blocked = data.contact.blocked;
  // Each catch-up goes after the last message it covers (messages are never taken back).
  const after: Record<string, ReactNode[]> = {};
  for (const catchUp of data.catchUps) {
    const covered = Math.min(catchUp.messagesSummarised, data.messages.length);
    const id = data.messages[covered - 1]?.id;
    if (!id) continue;
    (after[id] ??= []).push(
      <CatchUpCard
        key={catchUp.id}
        catchUp={catchUp}
        onToggle={() => void toggleCatchUp(catchUp)}
        onDelete={() => deleteCatchUp(catchUp)}
      />,
    );
  }
  if (asking) (after[asking] ??= []).push(<CatchUpCard key="asking" catchUp={null} />);
  const afterKey = [
    asking ?? '',
    ...data.catchUps.map((c) => `${c.id}:${c.hidden}`),
    data.messages.length,
  ].join(',');
  // Only when it's worth it: enough said, and enough new since the last one (D-30).
  const canCatchUp =
    CATCH_UP_OFFERED &&
    catchUpBlocker({
      messages: data.messages,
      lastCovered: Math.max(0, ...data.catchUps.map((c) => c.messagesSummarised)),
    }) === null;
  // Written about their latest application, if there is one.
  const latest = data.applications[0];
  const quickReplies = latest
    ? QUICK_REPLIES.map((reply) => ({
        label: reply.label,
        text: fillQuickReply(reply.text, {
          firstName,
          job: latest.jobTitle,
          salon: salon?.name ?? '',
        }),
      }))
    : [];

  return (
    <>
      <Stack.Screen options={{ title: data.name || 'Deleted account' }} />
      <Stack.Toolbar placement="right">
        {canCatchUp ? (
          <Stack.Toolbar.Button
            icon={catchUpIcon}
            accessibilityLabel="Catch me up with AI"
            disabled={!!asking}
            onPress={() => void askForCatchUp()}
          />
        ) : null}
        {/* Each item's words are a plain string: Android's menu draws nothing else. */}
        <Stack.Toolbar.Menu icon={moreIcon} accessibilityLabel="More">
          <Stack.Toolbar.MenuAction
            destructive={!blocked}
            icon={blockIcon}
            onPress={() => (blocked ? void setBlocked(false) : block(firstName))}>
            {`${blocked ? 'Unblock' : 'Block'} ${firstName}`}
          </Stack.Toolbar.MenuAction>
          <Stack.Toolbar.MenuAction
            icon={reportIcon}
            onPress={() =>
              router.push({
                pathname: '/inbox/report',
                params: {
                  about: 'job_seeker',
                  id: userId,
                  salonId,
                  name: firstName,
                  blocked: blocked ? '1' : '0',
                },
              })
            }>
            {`Report ${firstName}`}
          </Stack.Toolbar.MenuAction>
        </Stack.Toolbar.Menu>
      </Stack.Toolbar>
      <Chat
        me="salon"
        quickReplies={quickReplies}
        messages={data.messages}
        setMessages={(update) =>
          setData((prev) => (prev ? { ...prev, messages: update(prev.messages) } : prev))
        }
        livePath={`/v1/employer/salons/${salonId}/candidates/${userId}/live`}
        onTheirs={() => void reload().then(refreshSalons)}
        canSend={data.canSend}
        sendHint={data.sendHint}
        placeholder={`Write to ${firstName}`}
        emptyText={
          latest
            ? `No messages yet. Write to ${firstName} here.`
            : `Introduce your salon. Until ${firstName} replies, you can write once a day.`
        }
        send={(body) => api.salon.send(salonId, userId, body, latest?.id)}
        header={
          <About
            thread={data}
            salonId={salonId}
            salonName={salon?.name}
            firstName={firstName}
            onMoved={() => void reload()}
            onClosed={(closed) => void setClosed(closed)}
            onStatus={(applicationId, status) =>
              setData((prev) =>
                prev
                  ? {
                      ...prev,
                      applications: prev.applications.map((a) =>
                        a.id === applicationId ? { ...a, status } : a,
                      ),
                    }
                  : prev,
              )
            }
          />
        }
        after={{
          nodes: Object.fromEntries(Object.entries(after).map(([id, nodes]) => [id, <>{nodes}</>])),
          key: afterKey,
          scrollKey: newest,
        }}
      />
    </>
  );
}

/** Which salon, and their applications to it: tap one to open it, or its status to change it. */
function About({
  thread,
  salonId,
  salonName,
  firstName,
  onStatus,
  onMoved,
  onClosed,
}: {
  thread: CandidateConversation;
  salonId: string;
  salonName: string | undefined;
  firstName: string;
  onStatus: (applicationId: string, status: SalonApplicationStatus) => void;
  onMoved: () => void;
  onClosed: (closed: boolean) => void;
}) {
  const theme = useTheme();
  const router = useRouter();
  // The newest note says they withdrew and it's still open: offer to close it (D-51).
  const lastNote = thread.messages.findLast((m) =>
    ['withdrawn', 'closed', 'reopened'].includes(m.kind),
  );
  const withdrew = !thread.closed && lastNote?.kind === 'withdrawn';
  return (
    <View style={[styles.about, { backgroundColor: theme.surface, borderColor: theme.border }]}>
      <Pressable
        onPress={() =>
          router.push({
            pathname: '/hire/candidate/[salonId]/[userId]',
            params: { salonId, userId: thread.candidateId },
          })
        }
        accessibilityRole="button"
        accessibilityLabel={`${thread.name || 'Deleted account'}: see their profile`}
        style={styles.application}>
        <ProfilePhoto photoUrl={thread.photoUrl} {...splitName(thread.name)} size={40} />
        <View style={styles.flex}>
          <Text variant="bodyStrong" numberOfLines={1}>
            {thread.name || 'Deleted account'}
          </Text>
          {salonName ? (
            <Text variant="caption" color="textMuted">
              With {salonName}
            </Text>
          ) : null}
        </View>
      </Pressable>
      {thread.applications.length ? (
        thread.applications.map((application) => (
          <Pressable
            key={application.id}
            onPress={() =>
              router.push({
                pathname: '/hire/application/[salonId]/[id]',
                params: { salonId, id: application.id },
              })
            }
            accessibilityRole="button"
            style={styles.application}>
            <Text variant="bodyStrong" numberOfLines={1} style={styles.flex}>
              {application.jobTitle}
            </Text>
            <ApplicationStatusPicker
              salonId={salonId}
              applicationId={application.id}
              status={application.status as SalonApplicationStatus}
              firstName={firstName}
              onChange={(status) => onStatus(application.id, status)}
              onMoved={onMoved}
            />
          </Pressable>
        ))
      ) : (
        <Pressable
          onPress={() =>
            router.push({
              pathname: '/hire/candidate/[salonId]/[userId]',
              params: { salonId, userId: thread.candidateId },
            })
          }
          accessibilityRole="button">
          <Text variant="small" color="brand">
            Hasn’t applied to you · See their profile
          </Text>
        </Pressable>
      )}
      {thread.contact.blocked ? (
        <Text variant="small" color="textSecondary">
          Your salon blocked {firstName}. They can’t write to you or apply for your jobs. Unblock
          them from the menu at the top.
        </Text>
      ) : withdrew ? (
        <Text variant="small" color="textSecondary">
          {firstName} withdrew their application. Close the conversation so they can’t write back?
        </Text>
      ) : thread.closed ? (
        <Text variant="small" color="textSecondary">
          Closed: {firstName} can’t write back. Writing to them reopens it.
        </Text>
      ) : null}
      {thread.messages.length && !thread.contact.blocked ? (
        <Button
          title={thread.closed ? 'Reopen' : withdrew ? 'Close it' : 'Close conversation'}
          variant={withdrew ? 'primary' : 'outline'}
          size="sm"
          onPress={() => onClosed(!thread.closed)}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  about: {
    gap: Spacing.two,
    padding: Spacing.three,
    borderRadius: Radius.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
  application: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
});
