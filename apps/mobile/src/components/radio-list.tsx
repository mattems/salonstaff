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

/**
 * One choice from a short list, each with a line of explanation. The chosen one stands out: a
 * faint brand background, its icon in the brand colour, and a filled circle with a tick where the
 * others have an empty one.
 */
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
                {
                  backgroundColor: selected ? theme.brandTint : 'transparent',
                  opacity: option.disabled ? 0.5 : pressed ? 0.6 : 1,
                },
              ]}>
              {option.icon ? (
                // Level with the label, not the middle of the row.
                <View style={styles.icon}>
                  <Icon
                    name={option.icon}
                    size={22}
                    color={selected ? theme.brand : theme.textSecondary}
                  />
                </View>
              ) : null}
              <View style={styles.text}>
                <Text variant="bodyStrong" style={selected ? { color: theme.brand } : null}>
                  {option.label}
                </Text>
                {option.description ? (
                  <Text variant="small" color="textSecondary">
                    {option.description}
                  </Text>
                ) : null}
              </View>
              <View style={styles.tick}>
                <Icon
                  name={selected ? 'done' : 'circle'}
                  size={22}
                  color={selected ? theme.brand : theme.textMuted}
                />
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
  tick: { width: 24, alignItems: 'center' },
  // The label's line height (bodyStrong).
  icon: { alignSelf: 'flex-start', height: 23, justifyContent: 'center' },
});
