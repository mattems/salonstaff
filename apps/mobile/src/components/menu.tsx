/**
 * The style guide's MenuGroup (D-43, D-44): rows in a box with a hairline border all round and
 * `Radius.lg` corners, divided by full-width hairlines. The Profile tab's menus, and a salon
 * account's lists of things to open or change.
 */
import { Children, Fragment, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Icon, type IconName } from '@/components/icon';
import { Text } from '@/components/text';
import { Radius, Spacing, type ThemeColor } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/** Rows in a box with a hairline border, a divider between each. A label above, if given. */
export function MenuGroup({
  label,
  footer,
  children,
}: {
  /** An overline above the box. */
  label?: string;
  /** A caption under the box. */
  footer?: string;
  children: ReactNode;
}) {
  const theme = useTheme();
  const rows = Children.toArray(children).filter(Boolean);
  const box = (
    <View style={[styles.group, { borderColor: theme.border, backgroundColor: theme.surface }]}>
      {rows.map((row, i) => (
        <Fragment key={i}>
          {i > 0 ? <View style={[styles.divider, { backgroundColor: theme.border }]} /> : null}
          {row}
        </Fragment>
      ))}
    </View>
  );
  if (!label && !footer) return box;
  return (
    <View>
      {label ? (
        <Text variant="overline" color="textMuted" style={styles.label}>
          {label}
        </Text>
      ) : null}
      {box}
      {footer ? (
        <Text variant="caption" color="textMuted" style={styles.footer}>
          {footer}
        </Text>
      ) : null}
    </View>
  );
}

/**
 * A row to open or do something: a title, what's there now in a word or two (`value`) or a line
 * under it (`subtitle`), and a chevron. Pressed, `surfaceMuted` shows behind it.
 */
export function MenuRow({
  title,
  subtitle,
  value,
  icon,
  todo,
  chevron = true,
  color = 'text',
  right,
  disabled,
  accessibilityHint,
  onPress,
}: {
  title: string;
  subtitle?: string | null;
  /** What's there now, in a word or two ("12 photos", "Public"). */
  value?: string | null;
  /** In `brand`, as the style guide's leading icons are. */
  icon?: IconName;
  /** Something here to add or look at. */
  todo?: boolean;
  chevron?: boolean;
  /** `danger` for a row that deletes or leaves. */
  color?: ThemeColor;
  /** In place of the value and chevron: a pill, a switch. */
  right?: ReactNode;
  disabled?: boolean;
  accessibilityHint?: string;
  onPress?: () => void;
}) {
  const theme = useTheme();
  const content = (
    <>
      {icon ? (
        <Icon name={icon} size={20} color={color === 'text' ? theme.brand : theme[color]} />
      ) : null}
      <View style={styles.flex}>
        <Text color={color}>{title}</Text>
        {subtitle ? (
          <Text variant="small" color="textSecondary">
            {subtitle}
          </Text>
        ) : null}
      </View>
      {right ?? (
        <>
          {value ? (
            <Text variant="small" color="textSecondary" numberOfLines={1} style={styles.value}>
              {value}
            </Text>
          ) : null}
          {todo ? <View style={[styles.dot, { backgroundColor: theme.brand }]} /> : null}
          {chevron && onPress ? (
            <Icon name="chevronRight" size={14} color={theme.textMuted} />
          ) : null}
        </>
      )}
    </>
  );
  if (!onPress) return <View style={styles.row}>{content}</View>;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      accessibilityHint={accessibilityHint}
      accessibilityLabel={[title, subtitle, value, todo ? 'something to do' : null]
        .filter(Boolean)
        .join(', ')}
      style={({ pressed }) => [
        styles.row,
        pressed && { backgroundColor: theme.surfaceMuted },
        disabled && styles.disabled,
      ]}>
      {content}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, gap: 1 },
  label: { paddingHorizontal: Spacing.one, paddingBottom: Spacing.two + 2 },
  footer: { paddingHorizontal: Spacing.one, paddingTop: Spacing.two },
  group: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: Radius.lg,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    minHeight: 52,
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.two + 2,
  },
  // Short enough to leave the title its room.
  value: { maxWidth: '45%', textAlign: 'right' },
  dot: { width: 7, height: 7, borderRadius: 4 },
  divider: { height: StyleSheet.hairlineWidth },
  disabled: { opacity: 0.5 },
});
