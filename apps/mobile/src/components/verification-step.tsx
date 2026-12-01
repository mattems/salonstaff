import type { VerificationStatus } from '@salonstaff/shared';
import { StyleSheet, View } from 'react-native';

import { Card } from '@/components/card';
import { Icon, type IconName } from '@/components/icon';
import { Pill, type Tone } from '@/components/pill';
import { Text } from '@/components/text';
import { Spacing } from '@/constants/theme';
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
  children,
}: {
  icon: IconName;
  title: string;
  /** What's happening or what's needed; none once it's verified. */
  description?: string;
  status: VerificationStatus;
  children?: React.ReactNode;
}) {
  const theme = useTheme();
  const verified = status === 'verified';
  return (
    <Card>
      <View style={styles.header}>
        <View
          style={[
            styles.marker,
            { backgroundColor: verified ? theme.success : theme.brandSoft },
          ]}>
          {verified ? (
            <Icon name="check" size={16} color={theme.surface} />
          ) : (
            <Icon name={icon} size={18} color={theme.brand} />
          )}
        </View>
        <Text variant="subheading" style={styles.headerText}>
          {title}
        </Text>
        {status === 'not_started' ? null : <StatusPill status={status} />}
      </View>
      {description ? (
        <Text variant="small" color="textSecondary">
          {description}
        </Text>
      ) : null}
      {children}
    </Card>
  );
}

const styles = StyleSheet.create({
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
