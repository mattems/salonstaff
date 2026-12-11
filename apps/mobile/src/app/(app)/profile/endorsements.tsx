import { PROFILE_LIMITS } from '@salonstaff/shared';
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
import { ErrorView, LoadingView, StaleBanner } from '@/components/state-views';
import { Text } from '@/components/text';
import { Spacing } from '@/constants/theme';
import { useMyEndorsements } from '@/hooks/use-my-endorsements';
import { useTheme } from '@/hooks/use-theme';
import { api, errorMessage, errorWithHint, type MyEndorsement } from '@/lib/api';
import { formatDate } from '@/lib/format';

const STATUS: Record<MyEndorsement['status'], { label: string; tone: Tone }> = {
  requested: { label: 'Waiting for them', tone: 'neutral' },
  received: { label: 'New', tone: 'brand' },
  shown: { label: 'On your profile', tone: 'success' },
  hidden: { label: 'Hidden', tone: 'neutral' },
};

/**
 * How they know you, said to you. The shared labels ("Managed them") are the referee's own words
 * on the form they fill in, and what a salon reads.
 */
const RELATIONSHIP_TO_YOU: Record<NonNullable<MyEndorsement['relationship']>, string> = {
  managed: 'Managed you',
  worked_with: 'Worked with you',
  trained: 'Trained or taught you',
  client: 'Was your client',
};

export default profileSection(EndorsementsScreen);

function EndorsementsScreen() {
  const router = useRouter();
  const { data, error, loading, refreshing, reload, refresh } = useMyEndorsements();
  if (loading && !data) return <LoadingView />;
  if (error && !data) return <ErrorView message={error} onRetry={reload} />;
  if (!data) return null;
  const written = data.items.filter((e) => e.status !== 'requested');
  const waiting = data.items.filter((e) => e.status === 'requested');
  const none = data.items.length === 0;
  const canAsk = waiting.length < PROFILE_LIMITS.endorsementRequests;

  return (
    <Screen refreshing={refreshing} onRefresh={refresh}>
      <StaleBanner message={error} onRetry={reload} />
      {/* First, not under the lists: it's what most people come here to do. */}
      <View style={styles.section}>
        {canAsk ? (
          <Card style={styles.list}>
            <AddRow
              label="Ask for an endorsement"
              onPress={() => router.push('/profile/ask-endorsement')}
            />
          </Card>
        ) : null}
        <Text variant="caption" color="textMuted">
          {canAsk
            ? none
              ? 'Someone you’ve worked with writes a few words for your profile.'
              : 'We email them a link to write a few words about you.'
            : `You have ${PROFILE_LIMITS.endorsementRequests} requests waiting, which is the most at once. Withdraw one to ask someone else.`}
        </Text>
      </View>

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
            Up to {PROFILE_LIMITS.endorsements} show on your profile. To show, hide or delete one,
            use the menu button on its row, or swipe left.
          </Text>
          {written.some((e) => e.onSalonStaff) ? (
            <Text variant="caption" color="textMuted">
              “On Salon Staff” means they’re on a salon’s team here, which salons see beside their
              name.
            </Text>
          ) : null}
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
            To send a request again or withdraw it, use the menu button on its row, or swipe left.
          </Text>
        </View>
      ) : null}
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
    item.relationship && RELATIONSHIP_TO_YOU[item.relationship],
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
      menu
      label={`Endorsement from ${item.refereeName}, ${status.label}${item.onSalonStaff ? ', on a salon’s team on Salon Staff' : ''}`}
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

  /** Emails them a new link. The API allows it a day after asking, then once a day, and says so. */
  async function sendAgain() {
    try {
      await api.resendEndorsement(item.id);
    } catch (err) {
      Alert.alert('Couldn’t send it again', errorWithHint(err));
      return;
    }
    Alert.alert(
      'Sent again',
      `We’ve emailed ${item.refereeName} a new link, good for 30 days. The earlier one no longer works.`,
    );
    void onChange().catch(() => {});
  }

  // "Withdraw", not "Cancel": in a menu or an alert, Cancel is the button that backs out.
  function confirmWithdraw() {
    Alert.alert(
      'Withdraw this request?',
      `${item.refereeName} won’t be able to write an endorsement from the link we sent.`,
      [
        { text: 'Keep it', style: 'cancel' },
        {
          text: 'Withdraw',
          style: 'destructive',
          onPress: () => run(() => api.removeEndorsement(item.id)),
        },
      ],
    );
  }

  return (
    <SwipeRow
      menu
      label={`Request to ${item.refereeName}`}
      actions={[
        { label: 'Send again', onPress: () => void sendAgain() },
        { label: 'Withdraw', tone: 'danger', onPress: confirmWithdraw },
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
    minHeight: 48,
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.three,
  },
});
