import {
  NOTIFIED_APPLICATION_STATUSES,
  SALON_APPLICATION_STATUSES,
  type SalonApplicationStatus,
} from '@salonstaff/shared';
import { useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet } from 'react-native';

import { Icon } from '@/components/icon';
import { Pill } from '@/components/pill';
import { APPLICATION_TONES, applicationLabel } from '@/components/salon';
import { SelectSheet } from '@/components/select-sheet';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { api, errorMessage } from '@/lib/api';

const STATUS_OPTIONS = SALON_APPLICATION_STATUSES.map((s) => ({
  value: s.value,
  label: s.value === 'submitted' ? 'New' : s.label,
}));

/** Ask whether to tell them about the new status; resolves null when cancelled. */
function askToTell(firstName: string, status: SalonApplicationStatus): Promise<boolean | null> {
  if (!NOTIFIED_APPLICATION_STATUSES.includes(status)) return Promise.resolve(false);
  return new Promise((resolve) =>
    Alert.alert(
      `Tell ${firstName}?`,
      `They get a notification that their application is now “${applicationLabel(status)}”.`,
      [
        { text: 'Cancel', style: 'cancel', onPress: () => resolve(null) },
        { text: 'Don’t tell them', onPress: () => resolve(false) },
        { text: 'Tell them', style: 'default', isPreferred: true, onPress: () => resolve(true) },
      ],
      { cancelable: true, onDismiss: () => resolve(null) },
    ),
  );
}

/**
 * An application's status as a pill that changes it: pick one, then say whether to tell them (for
 * shortlisted, interview, hired and not progressing). Changes show at once and go back if it fails.
 */
export function ApplicationStatusPicker({
  salonId,
  applicationId,
  status,
  firstName,
  onChange,
}: {
  salonId: string;
  applicationId: string;
  status: SalonApplicationStatus;
  firstName: string;
  onChange: (status: SalonApplicationStatus) => void;
}) {
  const theme = useTheme();
  const [choosing, setChoosing] = useState(false);
  const [saving, setSaving] = useState(false);

  async function choose(next: SalonApplicationStatus | undefined) {
    setChoosing(false);
    if (!next || next === status) return;
    const tell = await askToTell(firstName, next);
    if (tell === null) return;
    const before = status;
    onChange(next);
    setSaving(true);
    try {
      await api.salon.setStatus(salonId, applicationId, next, tell);
    } catch (err) {
      onChange(before);
      Alert.alert('Couldn’t change the status', errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <Pressable
        onPress={() => setChoosing(true)}
        disabled={saving}
        hitSlop={8}
        accessibilityRole="button"
        accessibilityLabel={`Status: ${applicationLabel(status)}. Change it`}
        style={({ pressed }) => [styles.row, { opacity: pressed ? 0.6 : 1 }]}>
        <Pill label={applicationLabel(status)} tone={APPLICATION_TONES[status]} />
        {saving ? (
          <ActivityIndicator size="small" color={theme.textMuted} />
        ) : (
          <Icon name="chevronDown" size={12} color={theme.textMuted} />
        )}
      </Pressable>
      <SelectSheet
        visible={choosing}
        title="Status"
        options={STATUS_OPTIONS}
        value={status}
        onSelect={(value) => void choose(value)}
        onClose={() => setChoosing(false)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one },
});
