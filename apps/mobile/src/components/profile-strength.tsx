import { profileIsStale } from '@salonstaff/shared';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { Icon } from '@/components/icon';
import { ErrorBanner } from '@/components/state-views';
import { Text } from '@/components/text';
import { Radius, Spacing } from '@/constants/theme';
import { useRequest } from '@/hooks/use-request';
import { useTheme } from '@/hooks/use-theme';
import { api, errorMessage, type MyProfile } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { formatDate, timeAgo } from '@/lib/format';
import { useMyProfile } from '@/hooks/use-my-profile';
import { type ProfileTodo, STRONG_PROFILE, strengthOfMyProfile } from '@/lib/profile-strength';

/** A bar filled to `score` out of 100. */
export function StrengthBar({ score }: { score: number }) {
  const theme = useTheme();
  return (
    <View
      style={[styles.track, { backgroundColor: theme.surfaceMuted }]}
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: score }}>
      <View style={[styles.fill, { backgroundColor: theme.brand, width: `${score}%` }]} />
    </View>
  );
}

/** "3d ago" for recent, "12 Aug 2026" for older. */
function updatedLabel(iso: string): string {
  const days = (Date.now() - new Date(iso).getTime()) / 86_400_000;
  // In a sentence: "just now", not "Just now".
  return days < 30 ? timeAgo(iso).replace('Just now', 'just now') : formatDate(iso);
}

/**
 * The top of their profile (D-24): how complete it is, the most valuable thing to add next, and
 * when it was last updated. The rest of what's missing is marked on the menu rows. Complete, it's
 * one line.
 */
export function ProfileStrengthCard({ full }: { full: MyProfile }) {
  const theme = useTheme();
  const router = useRouter();
  const { user } = useAuth();
  const { score, todo } = strengthOfMyProfile(full, !!user?.features.idCheck);
  const [next] = todo;

  if (!next) {
    // Nothing to do: one quiet line.
    return (
      <View style={styles.complete}>
        <Icon name="done" size={14} color={theme.success} />
        <Text variant="caption" color="textMuted" style={styles.flex}>
          Profile complete · updated {updatedLabel(full.profile.updatedAt)}
        </Text>
      </View>
    );
  }

  return (
    <Card style={styles.card}>
      <View style={styles.heading}>
        <Text variant="subheading">Profile strength</Text>
        <Text variant="subheading" color="brand">
          {score}%
        </Text>
      </View>
      <StrengthBar score={score} />
      <Text variant="caption" color="textMuted">
        Updated {updatedLabel(full.profile.updatedAt)}
      </Text>
      {next.part === 'endorsement' ? (
        <EndorsementStep next={next} />
      ) : (
        <Button
          title={next.action}
          icon={next.icon}
          onPress={() => router.push(next.href)}
          style={styles.next}
        />
      )}
    </Card>
  );
}

/**
 * Only endorsements on the profile count, so one that's written but not shown yet still leaves this
 * step: then the step is to show it, not to ask again.
 */
function EndorsementStep({ next }: { next: ProfileTodo }) {
  const router = useRouter();
  const { data } = useRequest(api.endorsements, { refetchOnFocus: true });
  const toShow = data?.items.some((e) => e.status === 'received' || e.status === 'hidden');
  return (
    <Button
      title={toShow ? 'Show an endorsement on your profile' : next.action}
      icon={next.icon}
      onPress={() => router.push(next.href)}
      style={styles.next}
    />
  );
}

/**
 * After 90 days without a change (D-24): is it still right? "Yes, it's current" records that they
 * checked; "Update it" opens the basics.
 */
export function StaleProfileCard({
  full,
  onConfirmed,
}: {
  full: MyProfile;
  onConfirmed: (fresh: MyProfile) => void;
}) {
  const theme = useTheme();
  const router = useRouter();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!profileIsStale(full.profile.updatedAt)) return null;

  async function confirm() {
    setError(null);
    setSaving(true);
    try {
      onConfirmed(await api.confirmProfileCurrent());
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card style={[styles.card, { backgroundColor: theme.warningSoft, borderColor: theme.warningSoft }]}>
      <Text variant="subheading">
        {full.profile.openToWork ? 'Still looking?' : 'Is your profile up to date?'}
      </Text>
      <Text variant="small" color="textSecondary">
        Last updated {formatDate(full.profile.updatedAt)}. Are your roles, location and photos still
        right?
      </Text>
      <ErrorBanner message={error} />
      <View style={styles.buttons}>
        <Button title="Yes, it’s current" size="sm" loading={saving} onPress={confirm} />
        <Button
          title="Update it"
          size="sm"
          variant="outline"
          onPress={() => router.push('/edit-profile')}
        />
      </View>
    </Card>
  );
}

/**
 * A reminder to finish their profile while it's under `STRONG_PROFILE`% (D-24): on Jobs, and when
 * applying (where it says what the salon will see missing, without stopping them).
 */
export function ProfileNudge({ where }: { where: 'jobs' | 'apply' }) {
  const theme = useTheme();
  const router = useRouter();
  const { data } = useMyProfile();
  const { user } = useAuth();
  if (!data) return null;
  const { score, todo } = strengthOfMyProfile(data, !!user?.features.idCheck);
  if (score >= STRONG_PROFILE) return null;

  const next = todo[0];
  return (
    <Pressable
      onPress={() => router.push('/profile')}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.nudge,
        { backgroundColor: theme.brandSoft, opacity: pressed ? 0.8 : 1 },
      ]}>
      <View style={styles.flex}>
        <Text variant="smallStrong" color="brand">
          {`Your profile is ${score}% complete`}
        </Text>
        <Text variant="small" color="textSecondary">
          {where === 'apply' && next ? `${next.action} to stand out.` : 'Finish it to stand out.'}
        </Text>
      </View>
      <Icon name="chevronRight" size={14} color={theme.brand} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  card: { gap: Spacing.three },
  complete: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  heading: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  track: { height: 8, borderRadius: Radius.pill, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: Radius.pill },
  next: { marginTop: Spacing.one },
  buttons: { flexDirection: 'row', gap: Spacing.two },
  nudge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    padding: Spacing.three,
    borderRadius: Radius.md,
  },
});
