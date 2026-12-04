import { fillQuickReply, QUICK_REPLIES } from '@salonstaff/shared';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';

import { CatchUpCard } from '@/components/catch-up-card';
import { Chat } from '@/components/chat';
import { useToolbarIcon } from '@/components/header-items';
import { Pill } from '@/components/pill';
import { ProfilePhoto } from '@/components/profile-photo';
import { APPLICATION_TONES, applicationLabel } from '@/components/salon';
import { ErrorView, LoadingView } from '@/components/state-views';
import { Text } from '@/components/text';
import { Radius, Spacing } from '@/constants/theme';
import { useRequest } from '@/hooks/use-request';
import { useTheme } from '@/hooks/use-theme';
import {
  api,
  type CandidateConversation,
  type ConversationSummary,
  errorMessage,
} from '@/lib/api';
import { splitName } from '@/lib/format';
import { useMode } from '@/lib/mode';

/**
 * Your salon's conversation with a job seeker (D-19), from an application or their profile: live
 * while open (D-18), with quick replies about their latest application. Opening it reads it.
 */
export default function SalonConversationScreen() {
  const { salonId, userId } = useLocalSearchParams<{ salonId: string; userId: string }>();
  const { salons, refreshSalons } = useMode();
  const salon = salons.find((s) => s.id === salonId);
  const { data, error, loading, reload, setData } = useRequest(
    () => api.salon.conversation(salonId, userId),
    { key: `${salonId}/${userId}`, refetchOnFocus: true },
  );
  const catchUpIcon = useToolbarIcon('sparkles');
  // The AI catch-up, below the message that was newest when it was asked for; null while it's written.
  const [catchUp, setCatchUp] = useState<{
    afterId: string;
    asked: string;
    summary: ConversationSummary | null;
  } | null>(null);

  // Opening it read their messages: bring the Messages badge up to date.
  useEffect(() => {
    if (data) void refreshSalons();
  }, [data?.candidateId, refreshSalons]); // eslint-disable-line react-hooks/exhaustive-deps

  async function askForCatchUp() {
    const afterId = data?.messages.at(-1)?.id;
    if (!afterId || (catchUp && !catchUp.summary)) return;
    const asked = new Date().toISOString();
    setCatchUp({ afterId, asked, summary: null });
    try {
      const summary = await api.salon.summary(salonId, userId);
      setCatchUp((now) => (now?.asked === asked ? { ...now, summary } : now));
    } catch (err) {
      setCatchUp(null);
      Alert.alert('Couldn’t catch you up', errorMessage(err));
    }
  }

  if (loading && !data) return <LoadingView />;
  if (error && !data) return <ErrorView message={error} onRetry={reload} />;
  if (!data) return null;

  const firstName = data.name.split(' ')[0] || 'them';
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
      {data.messages.filter((m) => m.kind === 'text').length >= CATCH_UP_FROM ? (
        <Stack.Toolbar placement="right">
          <Stack.Toolbar.Button
            icon={catchUpIcon}
            accessibilityLabel="Catch me up with AI"
            disabled={!!catchUp && !catchUp.summary}
            onPress={() => void askForCatchUp()}
          />
        </Stack.Toolbar>
      ) : null}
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
            ? `No messages yet. ${firstName} can reply once you write.`
            : `No messages yet. Introduce your salon: ${firstName} can reply once you write.`
        }
        send={(body) => api.salon.send(salonId, userId, body, latest?.id)}
        header={<About thread={data} salonId={salonId} salonName={salon?.name} />}
        after={
          catchUp && {
            id: catchUp.afterId,
            key: catchUp.asked,
            node: <CatchUpCard summary={catchUp.summary} onDelete={() => setCatchUp(null)} />,
          }
        }
      />
    </>
  );
}

/** A catch-up needs this many written messages (the API's minimum). */
const CATCH_UP_FROM = 2;

/** Which salon, and their applications to it. */
function About({
  thread,
  salonId,
  salonName,
}: {
  thread: CandidateConversation;
  salonId: string;
  salonName: string | undefined;
}) {
  const theme = useTheme();
  const router = useRouter();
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
            <Pill label={applicationLabel(application.status)} tone={APPLICATION_TONES[application.status]} />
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
