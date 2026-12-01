import { ENDORSEMENT_RELATIONSHIPS, labelFor, PROFILE_LIMITS } from '@salonstaff/shared';
import { useRouter } from 'expo-router';
import { Fragment, useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { Icon } from '@/components/icon';
import { profileSection } from '@/components/needs-profile';
import { Pill, type Tone } from '@/components/pill';
import { Screen } from '@/components/screen';
import { RowDivider, SwipeRow } from '@/components/swipe-row';
import { ErrorView, LoadingView } from '@/components/state-views';
import { Text } from '@/components/text';
import { Spacing } from '@/constants/theme';
import { useRequest } from '@/hooks/use-request';
import { useTheme } from '@/hooks/use-theme';
import { api, errorMessage, type MyEndorsement } from '@/lib/api';
import { formatDate } from '@/lib/format';

const STATUS: Record<MyEndorsement['status'], { label: string; tone: Tone }> = {
  requested: { label: 'Waiting for them', tone: 'neutral' },
  received: { label: 'New', tone: 'brand' },
  shown: { label: 'On your profile', tone: 'success' },
  hidden: { label: 'Hidden', tone: 'neutral' },
};

export default profileSection(EndorsementsScreen);

function EndorsementsScreen() {
  const router = useRouter();
  const { data, error, loading, refreshing, reload, refresh } = useRequest(api.endorsements, {
    refetchOnFocus: true,
  });
  if (loading && !data) return <LoadingView />;
  if (error && !data) return <ErrorView message={error} onRetry={reload} />;
  if (!data) return null;
  const written = data.items.filter((e) => e.status !== 'requested');
  const waiting = data.items.filter((e) => e.status === 'requested');
  const none = data.items.length === 0;

  return (
    <Screen refreshing={refreshing} onRefresh={refresh}>
      {written.length ? (
        <View style={styles.section}>
          <Text variant="overline" color="textMuted">
            Your endorsements
          </Text>
          <Card style={styles.list}>
            {written.map((item, i) => (
              <Fragment key={item.id}>
                {i > 0 ? <RowDivider /> : null}
                <Written item={item} onChange={reload} />
              </Fragment>
            ))}
          </Card>
          <Text variant="caption" color="textMuted">
            Up to {PROFILE_LIMITS.endorsements} show on your profile. Swipe left to show, hide or
            delete.
          </Text>
        </View>
      ) : null}

      {waiting.length ? (
        <View style={styles.section}>
          <Text variant="overline" color="textMuted">
            Waiting for an answer
          </Text>
          <Card style={styles.list}>
            {waiting.map((item, i) => (
              <Fragment key={item.id}>
                {i > 0 ? <RowDivider /> : null}
                <Waiting item={item} onChange={reload} />
              </Fragment>
            ))}
          </Card>
          <Text variant="caption" color="textMuted">
            Swipe left to cancel.
          </Text>
        </View>
      ) : null}

      <View style={styles.section}>
        <Card style={styles.list}>
          <AddRow
            label="Ask for an endorsement"
            onPress={() => router.push('/profile/ask-endorsement')}
          />
        </Card>
        {none ? (
          <Text variant="caption" color="textMuted">
            Someone you’ve worked with writes a few words for your profile.
          </Text>
        ) : null}
      </View>
    </Screen>
  );
}

/** A row that opens the ask form. */
function AddRow({ label, onPress }: { label: string; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [styles.addRow, { opacity: pressed ? 0.6 : 1 }]}>
      <Icon name="add" size={18} color={theme.brand} />
      <Text variant="bodyStrong" color="brand">
        {label}
      </Text>
    </Pressable>
  );
}

function useItemAction(onChange: () => Promise<void>) {
  const [pending, setPending] = useState(false);
  return {
    pending,
    run: async (work: () => Promise<unknown>) => {
      setPending(true);
      try {
        await work();
        await onChange();
      } catch (err) {
        Alert.alert('Something went wrong', errorMessage(err));
      } finally {
        setPending(false);
      }
    },
  };
}

function Written({ item, onChange }: { item: MyEndorsement; onChange: () => Promise<void> }) {
  const theme = useTheme();
  const { pending, run } = useItemAction(onChange);
  const status = STATUS[item.status];
  const meta = [
    item.refereeTitle,
    item.salonName,
    item.relationship && labelFor(ENDORSEMENT_RELATIONSHIPS, item.relationship),
    item.writtenAt && formatDate(item.writtenAt),
  ]
    .filter(Boolean)
    .join(' · ');
  const shown = item.status === 'shown';

  function confirmDelete() {
    Alert.alert('Delete this endorsement?', 'You can’t get it back.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => run(() => api.removeEndorsement(item.id)),
      },
    ]);
  }

  return (
    <SwipeRow
      label={`Endorsement from ${item.refereeName}, ${status.label}`}
      actions={[
        {
          label: shown ? 'Hide' : 'Show',
          onPress: () => run(() => api.showEndorsement(item.id, !shown)),
        },
        { label: 'Delete', tone: 'danger', onPress: confirmDelete },
      ]}>
      <View style={styles.item}>
        <View style={styles.pills}>
          <Text variant="bodyStrong">{item.refereeName}</Text>
          <Pill label={status.label} tone={status.tone} />
          {item.onSalonStaff ? <Pill label="On Salon Staff" tone="info" /> : null}
        </View>
        {meta ? (
          <Text variant="small" color="textSecondary">
            {meta}
          </Text>
        ) : null}
        <View style={[styles.quote, { borderLeftColor: theme.brand }]}>
          <Text variant="small">{item.body}</Text>
        </View>
        {item.contactOk ? (
          <Text variant="caption" color="textMuted">
            Happy to be contacted by salons.
          </Text>
        ) : null}
        {item.status === 'received' ? (
          <Button
            title="Show on my profile"
            size="sm"
            disabled={pending}
            onPress={() => run(() => api.showEndorsement(item.id, true))}
            style={styles.start}
          />
        ) : null}
      </View>
    </SwipeRow>
  );
}

function Waiting({ item, onChange }: { item: MyEndorsement; onChange: () => Promise<void> }) {
  const { run } = useItemAction(onChange);
  return (
    <SwipeRow
      label={`Request to ${item.refereeName}`}
      actions={[
        { label: 'Cancel', tone: 'danger', onPress: () => run(() => api.removeEndorsement(item.id)) },
      ]}>
      <Text variant="bodyStrong">{item.refereeName}</Text>
      <Text variant="small" color="textSecondary">
        {`${item.refereeEmail} · asked ${formatDate(item.createdAt)}`}
      </Text>
    </SwipeRow>
  );
}

const styles = StyleSheet.create({
  section: { gap: Spacing.two },
  // Rows run edge to edge; each row has its own padding.
  list: { padding: 0, gap: 0, overflow: 'hidden' },
  item: { gap: Spacing.two },
  pills: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: Spacing.two },
  quote: { borderLeftWidth: 2, paddingLeft: Spacing.three },
  start: { alignSelf: 'flex-start' },
  addRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.three,
  },
});
