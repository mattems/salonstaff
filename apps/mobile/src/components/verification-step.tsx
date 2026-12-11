import type { VerificationStatus } from '@salonstaff/shared';
import { StyleSheet, View } from 'react-native';

import { Icon, type IconName } from '@/components/icon';
import { Pill, type Tone } from '@/components/pill';
import { Text } from '@/components/text';
import { Radius, Spacing } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useTheme } from '@/hooks/use-theme';
import { VERIFICATION_STATUS_LABELS } from '@/lib/format';

const STATUS_TONES: Record<VerificationStatus, Tone> = {
  not_started: 'neutral',
  pending: 'info',
  requires_input: 'warning',
  verified: 'success',
  failed: 'danger',
  expired: 'warning',
};

/** A check's status as a coloured pill. */
export function StatusPill({ status }: { status: VerificationStatus }) {
  return <Pill label={VERIFICATION_STATUS_LABELS[status]} tone={STATUS_TONES[status]} />;
}

export function VerificationStep({
  icon,
  title,
  description,
  status,
  pill,
  children,
}: {
  icon: IconName;
  title: string;
  /** What's happening or what's needed; none once it's verified. */
  description?: string;
  status: VerificationStatus;
  /** Instead of the status's own pill, when one word can't say it ("1 of 2 verified"). */
  pill?: { label: string; tone: Tone };
  children?: React.ReactNode;
}) {
  const theme = useTheme();
  const verified = status === 'verified';
  return (
    <StepCard>
      <View style={styles.header}>
        {/* A green tick once passed; till then the check's icon in ink on the rose tile. */}
        <View
          style={[styles.marker, { backgroundColor: verified ? theme.success : theme.tileRose }]}>
          {verified ? (
            <Icon name="check" size={16} color={theme.surface} />
          ) : (
            <Icon name={icon} size={18} color={theme.text} />
          )}
        </View>
        <Text variant="subheading" style={styles.headerText}>
          {title}
        </Text>
        {/* Wrapped: the pill pins itself to the top (alignSelf), and the row centres it here. */}
        {pill ? (
          <View>
            <Pill label={pill.label} tone={pill.tone} />
          </View>
        ) : status === 'not_started' ? null : (
          <View>
            <StatusPill status={status} />
          </View>
        )}
      </View>
      {description ? (
        <Text variant="small" color="textSecondary">
          {description}
        </Text>
      ) : null}
      {children}
    </StepCard>
  );
}

/** The style guide's card (D-46): white with a soft shadow, a hairline at night. */
export function StepCard({ children }: { children?: React.ReactNode }) {
  const theme = useTheme();
  const dark = useColorScheme() === 'dark';
  return (
    <View
      style={[
        styles.card,
        { backgroundColor: theme.surface },
        dark ? { borderWidth: StyleSheet.hairlineWidth, borderColor: theme.border } : styles.shadow,
      ]}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: Radius.lg, padding: Spacing.four + 2, gap: Spacing.three },
  shadow: { boxShadow: '0 2px 12px rgba(28, 25, 23, 0.06)' },
  header: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  marker: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerText: { flex: 1 },
});
