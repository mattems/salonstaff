import type { PropsWithChildren } from 'react';
import { KeyboardAvoidingView, RefreshControl, ScrollView, StyleSheet } from 'react-native';

import { Spacing } from '@/constants/theme';
import { useKeyboardOffset } from '@/hooks/use-keyboard-offset';
import { useTheme } from '@/hooks/use-theme';

/** A scrolling screen of cards and forms that stays clear of the keyboard. */
export function Screen({
  children,
  refreshing,
  onRefresh,
  scrollEnabled = true,
}: PropsWithChildren<{
  refreshing?: boolean;
  onRefresh?: () => void;
  /** Off while something on it is being dragged. */
  scrollEnabled?: boolean;
}>) {
  const theme = useTheme();
  const keyboardOffset = useKeyboardOffset();
  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior="padding"
      keyboardVerticalOffset={keyboardOffset}>
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        scrollEnabled={scrollEnabled}
        contentInsetAdjustmentBehavior="automatic"
        refreshControl={
          onRefresh ? (
            <RefreshControl
              refreshing={!!refreshing}
              onRefresh={onRefresh}
              tintColor={theme.brand}
              colors={[theme.brand]}
            />
          ) : undefined
        }>
        {children}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  // The style guide's 24px side margins.
  content: {
    paddingHorizontal: Spacing.five,
    paddingTop: Spacing.four,
    gap: Spacing.four,
    paddingBottom: Spacing.seven,
  },
});
