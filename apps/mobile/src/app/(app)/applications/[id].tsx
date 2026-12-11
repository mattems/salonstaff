import {
  APPLICATION_STATUSES,
  EMPLOYMENT_TYPES,
  WITHDRAWABLE_STATUSES,
  labelFor,
} from '@salonstaff/shared';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { Icon } from '@/components/icon';
import { payLabel } from '@/components/job-card';
import { Pill } from '@/components/pill';
import { Screen } from '@/components/screen';
import { ErrorView, LoadingView, StaleBanner } from '@/components/state-views';
import { Text } from '@/components/text';
import { Spacing } from '@/constants/theme';
import { useRequest } from '@/hooks/use-request';
import { useTheme } from '@/hooks/use-theme';
import { api, errorMessage } from '@/lib/api';
import { useUser } from '@/lib/auth';
import { formatDate } from '@/lib/format';
import { noteJob, useJobMark } from '@/lib/job-marks';
import { markApplicationSeen } from '@/lib/seen-applications';
import { STATUS_NOTES, STATUS_TONES } from '@/lib/status';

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
  const user = useUser();
  const mark = useJobMark(data?.job ?? { id: '', applied: false, saved: false });
  // Opened: it is no longer "Updated" in the list.
  const loaded = data !== undefined;
  const statusChangedAt = data?.statusChangedAt ?? null;
  useEffect(() => {
    if (loaded) markApplicationSeen(user.id, { id, statusChangedAt });
  }, [user.id, id, loaded, statusChangedAt]);

  if (loading && !data) return <LoadingView />;
  if (error && !data) return <ErrorView message={error} onRetry={reload} />;
  if (!data) return null;

  const { job, conversationId, unreadMessages } = data;
  const withdrawn = data.status === 'withdrawn';
  // A newer application for the same job, after this one was withdrawn: opened directly when
  // this phone knows which it is, else found in the list.
  const reapplied = withdrawn && mark.applied;
  const current = mark.applicationId !== id ? mark.applicationId : null;
  const facts = [
    `${job.suburb}, ${job.state}`,
    labelFor(EMPLOYMENT_TYPES, job.employmentType),
    payLabel(job),
  ]
    .filter(Boolean)
    .join(' · ');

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
      noteJob(user.id, job.id, { applied: false });
      await refresh();
    } catch (err) {
      Alert.alert('Couldn’t withdraw it', errorMessage(err));
    } finally {
      setWithdrawing(false);
    }
  }

  return (
    <Screen refreshing={refreshing} onRefresh={refresh}>
      <StaleBanner message={error} onRetry={reload} />
      <Card>
        <Pressable
          onPress={() => router.push({ pathname: '/jobs/[id]', params: { id: job.id, path: job.path } })}
          accessibilityRole="button"
          accessibilityLabel={`${job.title} at ${job.salon.name}`}
          accessibilityHint="Opens the job"
          style={styles.job}>
          <View style={styles.flex}>
            <Text variant="bodyStrong">{job.title}</Text>
            <Text variant="small" color="textSecondary">
              {job.salon.name}
            </Text>
            <Text variant="caption" color="textMuted">
              {facts}
              {job.closed ? ' · Job closed' : ''}
            </Text>
          </View>
          <Icon name="chevronRight" size={14} color={theme.textMuted} />
        </Pressable>
      </Card>

      {/* Where it's up to, in plain words, and what happens next. */}
      <Card>
        <Pill label={labelFor(APPLICATION_STATUSES, data.status)} tone={STATUS_TONES[data.status]} />
        <Text variant="small" color="textSecondary">
          {STATUS_NOTES[data.status]}
        </Text>
        {reapplied ? (
          <Button
            title="View your current application"
            variant="secondary"
            onPress={() =>
              current
                ? router.push({ pathname: '/applications/[id]', params: { id: current } })
                : router.navigate('/applications')
            }
          />
        ) : withdrawn && !job.closed ? (
          <Button
            title="Apply again"
            onPress={() =>
              router.push({
                pathname: '/apply/[id]',
                params: {
                  id: job.id,
                  title: job.title,
                  salon: job.salon.name,
                  cover: job.salon.heroUrl ?? undefined,
                  logo: job.salon.logoUrl ?? undefined,
                },
              })
            }
          />
        ) : null}
      </Card>

      {/* What they sent. */}
      <Card>
        <View style={styles.note}>
          <Text variant="caption" color="textMuted">
            Applied
          </Text>
          <Text variant="small">
            {formatDate(data.createdAt)}
          </Text>
        </View>
        <View style={styles.note}>
          <Text variant="caption" color="textMuted">
            Your cover note
          </Text>
          <Text variant="small" color={data.coverNote ? 'text' : 'textSecondary'}>
            {data.coverNote ?? 'You didn’t add one. The salon sees your profile.'}
          </Text>
        </View>
      </Card>

      {conversationId ? (
        <Button
          title={unreadMessages ? `Open in Inbox · ${unreadMessages} new` : 'Open in Inbox'}
          icon="chat"
          onPress={() => router.push({ pathname: '/inbox/[id]', params: { id: conversationId } })}
        />
      ) : withdrawn ? null : (
        <Card>
          <Text variant="small" color="textSecondary">
            No messages yet. The salon writes first: when {job.salon.name} messages you, the
            conversation opens here and in your Inbox, and you can reply.
          </Text>
        </Card>
      )}
      {WITHDRAWABLE_STATUSES.includes(data.status) ? (
        <Button
          title="Withdraw application"
          // Quiet, and last: it's rarely what they came to do. It still asks before withdrawing.
          variant="ghost"
          size="sm"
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
