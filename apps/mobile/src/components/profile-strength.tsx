import { profileIsStale, STRENGTH_LEVELS, type StrengthLevel, strengthLevel } from '@salonstaff/shared';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { Icon } from '@/components/icon';
import { ErrorBanner } from '@/components/state-views';
import { Text } from '@/components/text';
import { Radius, Spacing, type ThemeColor } from '@/constants/theme';
import { useRequest } from '@/hooks/use-request';
import { useTheme } from '@/hooks/use-theme';
import { api, errorMessage, type MyProfile } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { formatDate } from '@/lib/format';
import { useMyProfile } from '@/hooks/use-my-profile';
import { type ProfileTodo, STRONG_PROFILE, strengthOfMyProfile } from '@/lib/profile-strength';

/** Red through amber to green, the whole width of the bar: a fuller bar reaches further along it. */
const STRENGTH_GRADIENT = 'linear-gradient(90deg, #dc2626 0%, #f59e0b 50%, #16a34a 100%)';

/**
 * The colour a strength word (and the ring round their photo) is shown in. A profile that's only
 * just begun is in the brand colour, not red: nothing has gone wrong.
 */
export const TONE: Record<StrengthLevel['tone'], ThemeColor> = {
  low: 'brand',
  fair: 'warning',
  good: 'success',
  great: 'success',
};

/**
 * A bar filled to `score` out of 100, in red to green: the fill shows as much of the gradient as
 * the score reaches, so a weak profile is all red and a strong one ends in green. It grows in when
 * it first shows (not with Reduce Motion).
 */
export function StrengthBar({ score }: { score: number }) {
  const theme = useTheme();
  const still = useReducedMotion();
  const width = `${Math.max(score, 4)}%` as const;
  return (
    <View
      style={[styles.track, { backgroundColor: theme.surfaceMuted }]}
      accessibilityRole="progressbar"
      accessibilityLabel={`Profile strength: ${strengthLevel(score).word}`}
      accessibilityValue={{ min: 0, max: 100, now: score }}>
      <Animated.View style={[styles.fill, { width }, still ? null : grow(width)]}>
        {/* The gradient spans the track, not the fill, so its colours sit still as the fill grows. */}
        <View style={[styles.gradient, { width: `${10000 / Math.max(score, 4)}%` }]} />
      </Animated.View>
    </View>
  );
}

function grow(width: `${number}%`) {
  return {
    animationName: { from: { width: '0%' }, to: { width } },
    animationDuration: '900ms',
    animationTimingFunction: 'ease-out',
    animationDelay: '150ms',
    animationFillMode: 'backwards',
  } as const;
}

/** What a strength word means, and what gets them to the top one: a line under the word. */
export function strengthNote(score: number, left: number): string {
  const top = STRENGTH_LEVELS[0].word;
  if (score >= STRENGTH_LEVELS[0].from) return `${top}: your profile has everything salons look for.`;
  const things = left === 1 ? '1 thing' : `${left} things`;
  return left > 0
    ? `${things} left to add. A profile with everything is ${top}.`
    : `A profile with everything is ${top}.`;
}

/**
 * A soft tile for one of the most valuable things to add next, on the Profile tab (D-43). Only
 * endorsements on the profile count, so with one written but not shown yet the step is to show it.
 */
export function UpNextTile({
  todo,
  tone,
  onPress,
}: {
  todo: ProfileTodo;
  tone: 'tileRose' | 'tileSage';
  /** Instead of opening `todo.href`. */
  onPress?: () => void;
}) {
  const theme = useTheme();
  const router = useRouter();
  return (
    <Pressable
      onPress={onPress ?? (() => router.push(todo.href))}
      accessibilityRole="button"
      style={({ pressed }) => [styles.tile, { backgroundColor: theme[tone] }, pressed && styles.pressed]}>
      <Icon name={todo.icon} size={22} color={theme.text} />
      {todo.part === 'endorsement' ? (
        <EndorsementTitle action={todo.action} />
      ) : (
        <Text variant="bodyStrong" numberOfLines={3}>
          {todo.action}
        </Text>
      )}
    </Pressable>
  );
}

function EndorsementTitle({ action }: { action: string }) {
  const { data } = useRequest(api.endorsements, { refetchOnFocus: true });
  const toShow = data?.items.some((e) => e.status === 'received' || e.status === 'hidden');
  return (
    <Text variant="bodyStrong" numberOfLines={3}>
      {toShow ? 'Show an endorsement on your profile' : action}
    </Text>
  );
}

/**
 * After 90 days without a change (D-24): is it still right? "Yes, still looking" (or "Yes, it's
 * current", to match the question asked) records that they checked; "Update it" opens the basics.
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
        <Button
          title={full.profile.openToWork ? 'Yes, still looking' : 'Yes, it’s current'}
          size="sm"
          loading={saving}
          onPress={confirm}
        />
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
      // On the Apply form it only tells them: leaving would lose what they've written.
      disabled={where === 'apply'}
      onPress={() => router.push('/profile')}
      accessibilityRole={where === 'apply' ? 'text' : 'button'}
      style={({ pressed }) => [
        styles.nudge,
        { backgroundColor: theme.brandSoft, opacity: pressed ? 0.8 : 1 },
      ]}>
      <View style={styles.flex}>
        <Text variant="smallStrong" color="brand">
          {`Profile strength: ${strengthLevel(score).word}`}
        </Text>
        <Text variant="small" color="textSecondary">
          {where === 'apply' && next ? `${next.action} to stand out.` : 'Finish it to stand out.'}
        </Text>
      </View>
      {where === 'apply' ? null : <Icon name="chevronRight" size={14} color={theme.brand} />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  tile: {
    flex: 1,
    minHeight: 128,
    padding: Spacing.four,
    borderRadius: Radius.lg,
    justifyContent: 'space-between',
    gap: Spacing.four,
  },
  pressed: { opacity: 0.7 },
  flex: { flex: 1 },
  card: { gap: Spacing.three },
  complete: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  heading: { gap: Spacing.one },
  track: { height: 10, borderRadius: Radius.pill, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: Radius.pill, overflow: 'hidden' },
  gradient: { height: '100%', backgroundImage: STRENGTH_GRADIENT },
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
