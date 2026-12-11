import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Icon } from '@/components/icon';
import { type Option, SelectSheet } from '@/components/select-sheet';
import { Text } from '@/components/text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/**
 * One choice from a list, as a form field: it looks like a `TextField` showing what's chosen, and
 * opens the phone's own bottom sheet to choose.
 */
export function PickerField<V extends string>({
  label,
  title,
  value,
  options,
  onChange,
  placeholder = 'Choose',
  hint,
  error,
}: {
  label: string;
  /** The sheet's heading; the label by default. */
  title?: string;
  value: V | undefined;
  options: readonly Option<V>[];
  onChange: (value: V) => void;
  placeholder?: string;
  hint?: string;
  error?: string | null;
}) {
  const theme = useTheme();
  const [open, setOpen] = useState(false);
  const chosen = options.find((o) => o.value === value);
  return (
    <View style={styles.wrap}>
      <Text variant="smallStrong" color="textSecondary">
        {label}
      </Text>
      <Pressable
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${chosen?.label ?? 'not chosen'}. Change it`}
        style={({ pressed }) => [
          styles.field,
          {
            backgroundColor: theme.surface,
            borderColor: error ? theme.danger : theme.border,
            opacity: pressed ? 0.6 : 1,
          },
        ]}>
        <Text color={chosen ? 'text' : 'textMuted'} numberOfLines={1} style={styles.flex}>
          {chosen?.label ?? placeholder}
        </Text>
        <Icon name="chevronDown" size={14} color={theme.textMuted} />
      </Pressable>
      {error ? (
        <Text variant="caption" color="danger">
          {error}
        </Text>
      ) : hint ? (
        <Text variant="caption" color="textMuted">
          {hint}
        </Text>
      ) : null}
      <SelectSheet
        visible={open}
        title={title ?? label}
        options={options}
        value={value}
        onSelect={(picked) => {
          if (picked) onChange(picked);
        }}
        onClose={() => setOpen(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  wrap: { gap: Spacing.one + 2 },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    minHeight: 48,
    borderWidth: 1,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.four,
  },
});
