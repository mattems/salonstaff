import { MenuView } from '@expo/ui/community/menu';
import { type Href, useRouter } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { Icon } from '@/components/icon';
import { useTheme } from '@/hooks/use-theme';

/** Where a section is edited: one screen, or a choice of screens when its parts are edited apart. */
export type EditTarget = Href | readonly { label: string; href: Href }[];

/**
 * A small pencil that opens the screen where a section is edited, or, given a choice, a native menu
 * of them. `label` names the section for screen readers ("Edit About").
 */
export function EditButton({ label, to }: { label: string; to: EditTarget }) {
  const theme = useTheme();
  const router = useRouter();
  const pencil = <Icon name="edit" size={18} color={theme.brand} />;

  if (!Array.isArray(to)) {
    return (
      <Pressable
        onPress={() => router.push(to as Href)}
        hitSlop={12}
        accessibilityRole="button"
        accessibilityLabel={`Edit ${label}`}
        style={({ pressed }) => [styles.button, { opacity: pressed ? 0.5 : 1 }]}>
        {pencil}
      </Pressable>
    );
  }

  const choices = to as readonly { label: string; href: Href }[];
  return (
    <MenuView
      title={`Edit ${label}`}
      actions={choices.map((choice, i) => ({ id: String(i), title: choice.label }))}
      onPressAction={({ nativeEvent }) => {
        const choice = choices[Number(nativeEvent.event)];
        if (choice) router.push(choice.href);
      }}
      style={styles.menu}>
      <View
        style={styles.pad}
        accessible
        accessibilityRole="button"
        accessibilityLabel={`Edit ${label}`}>
        {pencil}
      </View>
    </MenuView>
  );
}

const styles = StyleSheet.create({
  // A comfortable target around an 18pt icon, without pushing the title down.
  button: { padding: 4, margin: -4 },
  // The menu's native wrapper takes the margin, its content the padding.
  menu: { margin: -4 },
  pad: { padding: 4 },
});
