import { Fragment } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Card } from '@/components/card';
import { Icon, type IconName } from '@/components/icon';
import { RowDivider } from '@/components/swipe-row';
import { Text } from '@/components/text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export type RadioOption<T extends string> = {
  value: T;
  label: string;
  description?: string;
  /** Shown before the label. */
  icon?: IconName;
  disabled?: boolean;
};

/** One choice from a short list, each with a line of explanation. A tick marks the chosen one. */
export function RadioList<T extends string>({
  options,
  value,
  onChange,
}: {
  options: readonly RadioOption<T>[];
  /** Nothing chosen yet when undefined. */
  value: T | undefined;
  onChange: (value: T) => void;
}) {
  const theme = useTheme();
  return (
    <Card style={styles.card} accessibilityRole="radiogroup">
      {options.map((option, i) => {
        const selected = option.value === value;
        return (
          <Fragment key={option.value}>
            {i > 0 ? <RowDivider /> : null}
            <Pressable
              onPress={() => onChange(option.value)}
              disabled={option.disabled}
              accessibilityRole="radio"
              accessibilityState={{ selected, disabled: option.disabled }}
              style={({ pressed }) => [
                styles.row,
                { opacity: option.disabled ? 0.5 : pressed ? 0.6 : 1 },
              ]}>
              {option.icon ? (
                // Level with the label, not the middle of the row.
                <View style={styles.icon}>
                  <Icon name={option.icon} size={22} color={theme.textSecondary} />
                </View>
              ) : null}
              <View style={styles.text}>
                <Text variant="bodyStrong">{option.label}</Text>
                {option.description ? (
                  <Text variant="small" color="textSecondary">
                    {option.description}
                  </Text>
                ) : null}
              </View>
              {/* The tick's space is always there, so choosing doesn't move the text. */}
              <View style={styles.tick}>
                {selected ? <Icon name="check" size={18} color={theme.brand} /> : null}
              </View>
            </Pressable>
          </Fragment>
        );
      })}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { padding: 0, gap: 0, overflow: 'hidden' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.three,
  },
  text: { flex: 1, gap: 2 },
  tick: { width: 18, alignItems: 'center' },
  // The label's line height (bodyStrong).
  icon: { alignSelf: 'flex-start', height: 23, justifyContent: 'center' },
});
