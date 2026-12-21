import type { PropsWithChildren } from 'react';
import { KeyboardAvoidingView, ScrollView, StyleSheet } from 'react-native';

import { PullToRefresh, RefreshBadge } from '@/components/pull-to-refresh';
import { Spacing } from '@/constants/theme';
import { useKeyboardOffset } from '@/hooks/use-keyboard-offset';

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
          onRefresh ? <PullToRefresh refreshing={!!refreshing} onRefresh={onRefresh} /> : undefined
        }>
        {onRefresh ? <RefreshBadge refreshing={!!refreshing} /> : null}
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
