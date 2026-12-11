import type { VerificationStatus } from '@salonstaff/shared';
import { Pressable, StyleSheet, View } from 'react-native';

import { Icon } from '@/components/icon';
import { Text } from '@/components/text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { VERIFICATION_LEVELS } from '@/lib/format';

type Verification = {
  level: number;
  identity: VerificationStatus;
  rightToWork: VerificationStatus;
};

type Badge = {
  label: string;
  tone: 'success' | 'info' | 'warning';
  checks: { label: string; done: boolean }[];
  /** Nothing left to check: the badge isn't a button to the Verification screen. */
  complete: boolean;
};

/**
 * What the badge says, the one name every screen uses for where someone is: "Not verified yet",
 * "ID verified" or "Work-ready" (`VERIFICATION_LEVELS`). "Verified" on its own is only ever one
 * check's status. Normally the level, which needs the ID first (ID verified, then work-ready).
 * While the ID check is off (D-29) it leaves the ID out, as the Verification screen does, unless
 * they already have one: then only the right to work counts.
 */
export function badgeOf(v: Verification, idCheckOffered: boolean): Badge {
  const rightToWork = v.rightToWork === 'verified';
  if (!idCheckOffered && v.identity === 'not_started') {
    return rightToWork
      ? {
          label: 'Right to work verified',
          tone: 'success',
          checks: [{ label: 'Right to work', done: true }],
          complete: true,
        }
      : {
          label: VERIFICATION_LEVELS[0].label,
          tone: 'warning',
          checks: [{ label: 'Right to work', done: false }],
          complete: false,
        };
  }
  const level = Math.min(2, Math.max(0, Math.trunc(v.level))) as 0 | 1 | 2;
  return {
    label: VERIFICATION_LEVELS[level].label,
    tone: level === 2 ? 'success' : level === 1 ? 'info' : 'warning',
    // Each check on its own: the right to work can pass before the ID, which the level wouldn't show.
    checks: [
      { label: 'Your ID', done: v.identity === 'verified' },
      { label: 'Right to work', done: rightToWork },
    ],
    complete: level === 2,
  };
}

/**
 * Big, prominent badge for the seeker's verification. With `onPress`, it's a button (to finish
 * verifying) with a chevron, until there's nothing left to check.
 */
export function VerificationBadge({
  verification,
  idCheckOffered,
  compact = false,
  onPress,
}: {
  verification: Verification;
  /** `features.idCheck` from `/v1/me` (D-29). */
  idCheckOffered: boolean;
  compact?: boolean;
  onPress?: () => void;
}) {
  const theme = useTheme();
  const badge = badgeOf(verification, idCheckOffered);
  const palette =
    badge.tone === 'success'
      ? { bg: theme.successSoft, fg: theme.success }
      : badge.tone === 'info'
        ? { bg: theme.infoSoft, fg: theme.info }
        : { bg: theme.warningSoft, fg: theme.warning };
  const icon = badge.tone === 'warning' ? 'shield' : 'verified';
  const press = badge.complete ? undefined : onPress;

  if (compact) {
    return (
      <View style={[styles.compact, { backgroundColor: palette.bg }]}>
        <Icon name={icon} size={13} color={palette.fg} />
        <Text variant="caption" style={{ color: palette.fg, fontWeight: '700' }}>
          {badge.label}
        </Text>
      </View>
    );
  }

  return (
    <Pressable
      onPress={press}
      disabled={!press}
      accessibilityRole={press ? 'button' : undefined}
      style={({ pressed }) => [
        styles.badge,
        { backgroundColor: palette.bg, opacity: pressed ? 0.8 : 1 },
      ]}>
      <View style={[styles.iconWrap, { backgroundColor: palette.fg }]}>
        <Icon name={icon} size={22} color={palette.bg} />
      </View>
      <View style={styles.textWrap}>
        <Text variant="heading" style={{ color: palette.fg }}>
          {badge.label}
        </Text>
        {/* The checks behind it, rather than a "level n of 2" to decode. */}
        <View style={styles.checks}>
          {badge.checks.map((c) => (
            <CheckMark key={c.label} done={c.done} label={c.label} color={palette.fg} />
          ))}
        </View>
      </View>
      {press ? <Icon name="chevronRight" size={14} color={theme.textMuted} /> : null}
    </Pressable>
  );
}

function CheckMark({ done, label, color }: { done: boolean; label: string; color: string }) {
  const theme = useTheme();
  return (
    <View
      style={styles.check}
      accessible
      accessibilityLabel={`${label}: ${done ? 'verified' : 'not verified yet'}`}>
      <Icon name={done ? 'done' : 'circle'} size={16} color={done ? color : theme.textMuted} />
      <Text variant="smallStrong" color={done ? 'text' : 'textMuted'}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  checks: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.four, marginTop: Spacing.one },
  check: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.four,
    padding: Spacing.four,
    borderRadius: Radius.lg,
  },
  iconWrap: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textWrap: { flex: 1, gap: 2 },
  compact: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: Spacing.one,
    paddingHorizontal: Spacing.two + 2,
    paddingVertical: 4,
    borderRadius: Radius.pill,
  },
});
