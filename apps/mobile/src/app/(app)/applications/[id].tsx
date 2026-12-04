import { APPLICATION_STATUSES, WITHDRAWABLE_STATUSES, labelFor } from '@salonstaff/shared';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { Icon } from '@/components/icon';
import { Pill } from '@/components/pill';
import { Screen } from '@/components/screen';
import { ErrorView, LoadingView } from '@/components/state-views';
import { Text } from '@/components/text';
import { Spacing } from '@/constants/theme';
import { useRequest } from '@/hooks/use-request';
import { useTheme } from '@/hooks/use-theme';
import { api, errorMessage } from '@/lib/api';
import { timeAgoInline } from '@/lib/format';
import { STATUS_TONES } from '@/lib/status';

/** One application. Messages with the salon are in the Inbox, one conversation per salon (D-19). */
export default function ApplicationScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const theme = useTheme();
  const { data, error, loading, refreshing, reload, refresh } = useRequest(
    () => api.application(id),
    { key: id, refetchOnFocus: true },
  );
  const [withdrawing, setWithdrawing] = useState(false);

  if (loading && !data) return <LoadingView />;
  if (error && !data) return <ErrorView message={error} onRetry={reload} />;
  if (!data) return null;

  const { job, conversationId, unreadMessages } = data;

  function confirmWithdraw() {
    Alert.alert(
      'Withdraw your application?',
      `${job.salon.name} will no longer see it. You can apply again while the job is open.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Withdraw', style: 'destructive', onPress: () => void withdraw() },
      ],
    );
  }

  async function withdraw() {
    setWithdrawing(true);
    try {
      await api.withdrawApplication(id);
      await refresh();
    } catch (err) {
      Alert.alert('Couldn’t withdraw it', errorMessage(err));
    } finally {
      setWithdrawing(false);
    }
  }

  return (
    <Screen refreshing={refreshing} onRefresh={refresh}>
      <Card>
        <Pressable
          onPress={() => router.push({ pathname: '/jobs/[id]', params: { id: job.id, path: job.path } })}
          accessibilityRole="button"
          style={styles.job}>
          <View style={styles.flex}>
            <Text variant="bodyStrong">{job.title}</Text>
            <Text variant="caption" color="textMuted">
              {job.salon.name} · Applied {timeAgoInline(data.createdAt)}
            </Text>
          </View>
          <Pill
            label={labelFor(APPLICATION_STATUSES, data.status)}
            tone={STATUS_TONES[data.status]}
          />
          <Icon name="chevronRight" size={14} color={theme.textMuted} />
        </Pressable>
        {data.coverNote ? (
          <View style={styles.note}>
            <Text variant="caption" color="textMuted">
              Your note
            </Text>
            <Text variant="small" color="textSecondary">
              {data.coverNote}
            </Text>
          </View>
        ) : null}
        {data.status === 'withdrawn' ? (
          <Text variant="caption" color="textMuted">
            You withdrew this application. {job.salon.name} no longer sees it.
          </Text>
        ) : null}
      </Card>
      {conversationId ? (
        <Button
          title={unreadMessages ? `Messages · ${unreadMessages} new` : 'Messages'}
          icon="chat"
          onPress={() => router.push({ pathname: '/inbox/[id]', params: { id: conversationId } })}
        />
      ) : data.status === 'withdrawn' ? null : (
        <Card>
          <Text variant="small" color="textSecondary">
            No messages yet. When {job.salon.name} writes to you, the conversation shows here.
          </Text>
        </Card>
      )}
      {WITHDRAWABLE_STATUSES.includes(data.status) ? (
        <Button
          title="Withdraw application"
          variant="danger"
          loading={withdrawing}
          onPress={confirmWithdraw}
        />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  job: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  note: { gap: Spacing.half },
});
