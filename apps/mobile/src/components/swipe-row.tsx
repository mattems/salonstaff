import { useRef } from 'react';
import { ActionSheetIOS, Alert, Platform, Pressable, StyleSheet, View } from 'react-native';
import ReanimatedSwipeable, {
  type SwipeableMethods,
} from 'react-native-gesture-handler/ReanimatedSwipeable';

import { Icon } from '@/components/icon';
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
  menu,
}: {
  actions: SwipeAction[];
  children: React.ReactNode;
  /** What the row is, for VoiceOver. */
  label: string;
  /** Tapping the row (to open or edit it), when it does something. */
  onPress?: () => void;
  /** What tapping does, for VoiceOver ("Edits the role"). */
  hint?: string;
  /**
   * A "more" button at the end of the row that offers the same actions in a menu, for anyone who
   * doesn't find the swipe.
   */
  menu?: boolean;
}) {
  const theme = useTheme();
  const row = useRef<SwipeableMethods>(null);
  const colour: Record<NonNullable<SwipeAction['tone']>, ThemeColor> = {
    danger: 'danger',
    neutral: 'textMuted',
  };

  /** The actions as the phone's own menu: an action sheet on iOS, a dialog on Android. */
  function openMenu() {
    if (Platform.OS === 'ios') {
      const danger = actions.findIndex((a) => a.tone === 'danger');
      ActionSheetIOS.showActionSheetWithOptions(
        {
          title: label,
          options: [...actions.map((a) => a.label), 'Cancel'],
          cancelButtonIndex: actions.length,
          destructiveButtonIndex: danger >= 0 ? danger : undefined,
        },
        (i) => actions[i]?.onPress(),
      );
      return;
    }
    // Android's dialog takes three buttons: two actions and Cancel.
    Alert.alert(
      label,
      undefined,
      [
        { text: 'Cancel', style: 'cancel' as const },
        ...actions.slice(0, 2).map((a) => ({
          text: a.label,
          style: a.tone === 'danger' ? ('destructive' as const) : ('default' as const),
          onPress: a.onPress,
        })),
      ],
      { cancelable: true },
    );
  }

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
          menu && styles.withMenu,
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
        {menu ? (
          <>
            <View style={styles.flex}>{children}</View>
            {/* Screen readers have the same actions on the row itself. */}
            <Pressable
              onPress={openMenu}
              hitSlop={6}
              accessible={false}
              importantForAccessibility="no"
              style={({ pressed }) => [styles.more, { opacity: pressed ? 0.5 : 1 }]}>
              <Icon name="more" size={20} color={theme.textSecondary} />
            </Pressable>
          </>
        ) : (
          children
        )}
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
  // The content, then the "more" button, which sits a little into the row's own padding.
  withMenu: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, paddingRight: Spacing.two },
  flex: { flex: 1 },
  more: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  actions: { flexDirection: 'row' },
  action: { width: ACTION_WIDTH, alignItems: 'center', justifyContent: 'center' },
  divider: { height: StyleSheet.hairlineWidth },
});
