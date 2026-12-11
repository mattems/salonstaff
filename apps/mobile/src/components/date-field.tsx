import { DateTimePicker } from '@expo/ui/community/datetime-picker';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, View, type ViewStyle } from 'react-native';

import { Text } from '@/components/text';
import { Radius, Spacing } from '@/constants/theme';
import { useIsDark, useTheme } from '@/hooks/use-theme';
import { formatDate } from '@/lib/format';

/**
 * A date picked with the phone's own date picker. The label sits on the left, the date on the
 * right, like a row in Settings: on iOS the compact picker (tap the date for a calendar); on
 * Android the date itself, which opens Material's date picker dialog. That dialog is open for as
 * long as it's mounted, so it's only rendered while open.
 *
 * `value` may be null (nothing chosen yet): the row then says `emptyLabel` instead of a date they
 * never picked, and tapping it starts from today. With `onClear`, a chosen date can be taken away.
 */
export function DateField({
  label,
  value,
  onChange,
  minimumDate,
  maximumDate,
  hint,
  error,
  emptyLabel = 'Not set',
  onClear,
}: {
  label: string;
  value: Date | null;
  onChange: (date: Date) => void;
  minimumDate?: Date;
  maximumDate?: Date;
  hint?: string;
  error?: string | null;
  /** What the row says while `value` is null. */
  emptyLabel?: string;
  /** Shows "Clear" beside a chosen date. */
  onClear?: () => void;
}) {
  const theme = useTheme();
  const dark = useIsDark();
  const [open, setOpen] = useState(false);
  const shown = value ? formatDate(value.toISOString()) : emptyLabel;
  const picker = (
    <DateTimePicker
      value={value ?? new Date()}
      mode="date"
      display={Platform.OS === 'ios' ? 'compact' : 'default'}
      presentation={Platform.OS === 'ios' ? 'inline' : 'dialog'}
      minimumDate={minimumDate}
      maximumDate={maximumDate}
      onValueChange={(_, date) => {
        setOpen(false);
        onChange(date);
      }}
      onDismiss={() => setOpen(false)}
      accentColor={theme.brand}
      themeVariant={dark ? 'dark' : 'light'}
    />
  );
  return (
    <View style={styles.wrap}>
      <View
        style={[
          styles.row,
          { backgroundColor: theme.surface, borderColor: error ? theme.danger : theme.border },
        ]}>
        <Text style={styles.flex}>{label}</Text>
        {value && onClear ? (
          <Pressable
            onPress={onClear}
            hitSlop={12}
            accessibilityRole="button"
            accessibilityLabel={`Clear ${label}`}>
            <Text variant="smallStrong" color="brand">
              Clear
            </Text>
          </Pressable>
        ) : null}
        {Platform.OS === 'ios' && value ? (
          picker
        ) : (
          <>
            <Pressable
              // iOS, with nothing set: today to start from, in the compact picker that then shows.
              onPress={() => (Platform.OS === 'ios' ? onChange(new Date()) : setOpen(true))}
              accessibilityRole="button"
              accessibilityLabel={`${label}: ${shown}. ${value ? 'Change' : 'Choose a date'}`}
              style={({ pressed }) => [
                styles.value,
                { backgroundColor: theme.surfaceMuted, opacity: pressed ? 0.6 : 1 },
              ]}>
              <Text variant="bodyStrong" color={value ? 'text' : 'textMuted'}>
                {shown}
              </Text>
            </Pressable>
            {open ? picker : null}
          </>
        )}
      </View>
      {error ? (
        <Text variant="caption" color="danger">
          {error}
        </Text>
      ) : hint ? (
        <Text variant="caption" color="textMuted">
          {hint}
        </Text>
      ) : null}
    </View>
  );
}

/** "2026-11-28" → a date at local midnight, or null. */
export function dateFromIso(iso: string | null | undefined): Date | null {
  const m = iso?.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null;
}

/** A date as "2026-11-28", in the phone's own time zone (not UTC). */
export function isoFromDate(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** "2022-03" → 1 March 2022, or null. */
export function dateFromMonth(month: string | null | undefined): Date | null {
  const m = month?.match(/^(\d{4})-(\d{2})$/);
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, 1) : null;
}

/** A date as its month, "2022-03". */
export function monthFromDate(date: Date): string {
  return isoFromDate(date).slice(0, 7);
}

/**
 * The bordered row a date sits in: a label on the left, a control on the right. Shared so other
 * controls (a switch, say) line up with it. Add the theme's surface and border colours.
 */
export const FIELD_ROW: ViewStyle = {
  flexDirection: 'row',
  alignItems: 'center',
  gap: Spacing.three,
  minHeight: 52,
  paddingLeft: Spacing.four,
  paddingRight: Spacing.two,
  borderWidth: 1,
  borderRadius: Radius.md,
};

const styles = StyleSheet.create({
  flex: { flex: 1 },
  wrap: { gap: Spacing.one + 2 },
  row: FIELD_ROW,
  // Like iOS's compact picker: the date in a small grey capsule.
  value: {
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two - 1,
    borderRadius: Radius.sm,
    marginVertical: Spacing.two,
  },
});
