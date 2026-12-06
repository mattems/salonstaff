import { Pressable, StyleSheet, View } from 'react-native';

import { EditButton, type EditTarget } from '@/components/edit-button';
import { Text } from '@/components/text';
import { Spacing } from '@/constants/theme';

/**
 * Card/section title with an optional trailing text action ("Edit", "Manage"), or a pencil to where
 * the section is edited (`edit`).
 */
export function SectionHeader({
  title,
  actionLabel,
  onAction,
  edit,
}: {
  title: string;
  actionLabel?: string;
  onAction?: () => void;
  edit?: EditTarget;
}) {
  return (
    <View style={styles.row}>
      <Text variant="subheading" style={styles.flex}>
        {title}
      </Text>
      {edit ? <EditButton label={title} to={edit} /> : null}
      {actionLabel && onAction ? (
        <Pressable onPress={onAction} hitSlop={10} accessibilityRole="button">
          <Text variant="smallStrong" color="brand">
            {actionLabel}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
});
