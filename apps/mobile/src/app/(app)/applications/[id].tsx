import { APPLICATION_STATUSES, labelFor } from '@salonstaff/shared';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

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
import { api } from '@/lib/api';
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

  if (loading && !data) return <LoadingView />;
  if (error && !data) return <ErrorView message={error} onRetry={reload} />;
  if (!data) return null;

  const { job, conversationId, unreadMessages } = data;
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
      </Card>
      {conversationId ? (
        <Button
          title={unreadMessages ? `Messages · ${unreadMessages} new` : 'Messages'}
          icon="chat"
          onPress={() => router.push({ pathname: '/inbox/[id]', params: { id: conversationId } })}
        />
      ) : (
        <Text variant="small" color="textSecondary" style={styles.centred}>
          No messages yet.
        </Text>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  job: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  note: { gap: Spacing.half },
  centred: { textAlign: 'center' },
});
