import { useRef } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import ReanimatedSwipeable, {
  type SwipeableMethods,
} from 'react-native-gesture-handler/ReanimatedSwipeable';

import { Text } from '@/components/text';
import { Spacing, type ThemeColor } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export type SwipeAction = {
  label: string;
  onPress: () => void;
  /** `danger` for removing something (red), else grey. */
  tone?: 'danger' | 'neutral';
};

const ACTION_WIDTH = 84;

/**
 * A full-width list row with actions behind it, swiped from the right (Delete, and so on), as in
 * iOS's own lists. VoiceOver offers the same actions on the row.
 */
export function SwipeRow({
  actions,
  children,
  label,
  onPress,
  hint,
}: {
  actions: SwipeAction[];
  children: React.ReactNode;
  /** What the row is, for VoiceOver. */
  label: string;
  /** Tapping the row (to open or edit it), when it does something. */
  onPress?: () => void;
  /** What tapping does, for VoiceOver ("Edits the role"). */
  hint?: string;
}) {
  const theme = useTheme();
  const row = useRef<SwipeableMethods>(null);
  const colour: Record<NonNullable<SwipeAction['tone']>, ThemeColor> = {
    danger: 'danger',
    neutral: 'textMuted',
  };

  return (
    <ReanimatedSwipeable
      ref={row}
      friction={2}
      rightThreshold={ACTION_WIDTH / 2}
      overshootRight={false}
      renderRightActions={() => (
        <View style={styles.actions}>
          {actions.map((action) => (
            <Pressable
              key={action.label}
              onPress={() => {
                row.current?.close();
                action.onPress();
              }}
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.action,
                { backgroundColor: theme[colour[action.tone ?? 'neutral']], opacity: pressed ? 0.8 : 1 },
              ]}>
              <Text variant="smallStrong" color="onBrand">
                {action.label}
              </Text>
            </Pressable>
          ))}
        </View>
      )}>
      <Pressable
        onPress={onPress}
        disabled={!onPress}
        style={({ pressed }) => [
          styles.row,
          { backgroundColor: pressed ? theme.surfaceMuted : theme.surface },
        ]}
        accessible
        accessibilityRole={onPress ? 'button' : undefined}
        accessibilityLabel={label}
        accessibilityHint={hint}
        accessibilityActions={actions.map((a) => ({ name: a.label, label: a.label }))}
        onAccessibilityAction={(event) =>
          actions.find((a) => a.label === event.nativeEvent.actionName)?.onPress()
        }>
        {children}
      </Pressable>
    </ReanimatedSwipeable>
  );
}

/** A hairline between rows, the full width of the list. */
export function RowDivider() {
  const theme = useTheme();
  return <View style={[styles.divider, { backgroundColor: theme.border }]} />;
}

const styles = StyleSheet.create({
  row: { paddingHorizontal: Spacing.four, paddingVertical: Spacing.three },
  actions: { flexDirection: 'row' },
  action: { width: ACTION_WIDTH, alignItems: 'center', justifyContent: 'center' },
  divider: { height: StyleSheet.hairlineWidth },
});
