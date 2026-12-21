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

/** A small link under each option's explanation that does something with it without choosing it. */
export type RadioAction<T extends string> = {
  label: string;
  icon?: IconName;
  onPress: (value: T) => void;
};

/**
 * One choice from a short list, each with a line of explanation. The chosen one stands out: a
 * faint brand background, its icon in the brand colour, and a filled circle with a tick where the
 * others have an empty one. An `action` (such as Preview) sits under each explanation.
 */
export function RadioList<T extends string>({
  options,
  value,
  onChange,
  action,
}: {
  options: readonly RadioOption<T>[];
  /** Nothing chosen yet when undefined. */
  value: T | undefined;
  onChange: (value: T) => void;
  action?: RadioAction<T>;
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
              // The action is inside the row, so a screen reader gets it as an action of the row.
              accessibilityActions={action ? [{ name: 'action', label: action.label }] : undefined}
              onAccessibilityAction={
                action
                  ? (event) => {
                      if (event.nativeEvent.actionName === 'action') action.onPress(option.value);
                    }
                  : undefined
              }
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
                {action ? (
                  <Pressable
                    onPress={() => action.onPress(option.value)}
                    hitSlop={Spacing.two}
                    style={({ pressed }) => [styles.action, { opacity: pressed ? 0.5 : 1 }]}>
                    {action.icon ? <Icon name={action.icon} size={15} color={theme.brand} /> : null}
                    <Text variant="smallStrong" color="brand">
                      {action.label}
                    </Text>
                  </Pressable>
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
  action: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: Spacing.one,
    marginTop: Spacing.one,
  },
  tick: { width: 24, alignItems: 'center' },
  // The label's line height (bodyStrong).
  icon: { alignSelf: 'flex-start', height: 23, justifyContent: 'center' },
});
