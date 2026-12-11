import { Children, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components/text';
import { DisplayFont, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/**
 * The style guide's StatRow (D-43): a few real numbers in the serif, ruled top and bottom with
 * hairlines between them. Each number can open what it counts.
 */
export function StatRow({ children }: { children: ReactNode }) {
  const theme = useTheme();
  const stats = Children.toArray(children).filter(Boolean);
  return (
    <View style={[styles.row, { borderColor: theme.border }]}>
      {stats.map((stat, i) => (
        <View
          key={i}
          style={[
            styles.cell,
            i > 0 && { borderLeftWidth: StyleSheet.hairlineWidth, borderColor: theme.border },
          ]}>
          {stat}
        </View>
      ))}
    </View>
  );
}

/** One number and what it counts. Blank until it loads. */
export function Stat({
  value,
  label,
  onPress,
}: {
  value: number | undefined;
  label: string;
  onPress?: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={`${value ?? ''} ${label}`}
      style={({ pressed }) => [styles.stat, pressed && styles.pressed]}>
      <Text style={[styles.value, { color: theme.text }]}>{value ?? ' '}</Text>
      <Text variant="small" color="textSecondary" numberOfLines={1} style={styles.label}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingVertical: Spacing.four,
  },
  cell: { flex: 1 },
  stat: { alignItems: 'center', paddingHorizontal: Spacing.one },
  value: { fontFamily: DisplayFont.regular, fontSize: 32, lineHeight: 38 },
  label: { textAlign: 'center' },
  pressed: { opacity: 0.7 },
});
