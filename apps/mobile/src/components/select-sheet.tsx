import { BottomSheet } from '@expo/ui/community/bottom-sheet';
import { useRef } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';

import { Icon } from '@/components/icon';
import { Text } from '@/components/text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export type Option<V extends string = string> = { value: V; label: string };

type SelectSheetProps<V extends string> = {
  visible: boolean;
  title: string;
  options: readonly Option<V>[];
  value: V | undefined;
  onSelect: (value: V | undefined) => void;
  onClose: () => void;
  /** Label for the "no filter" option. Omit to require a choice. */
  anyLabel?: string;
};

/**
 * Single-choice list in the platform's own bottom sheet (SwiftUI on iOS, Material 3 on Android):
 * it fits its content, swipes down or taps outside to close, and long lists scroll inside it.
 */
export function SelectSheet<V extends string>({
  visible,
  title,
  options,
  value,
  onSelect,
  onClose,
  anyLabel,
}: SelectSheetProps<V>) {
  const theme = useTheme();
  const { height } = useWindowDimensions();
  const sheet = useRef<BottomSheet>(null);

  const rows: { value: V | undefined; label: string }[] = [
    ...(anyLabel ? [{ value: undefined, label: anyLabel }] : []),
    ...options,
  ];

  return (
    <BottomSheet
      ref={sheet}
      index={visible ? 0 : -1}
      enablePanDownToClose
      onClose={onClose}
      // iOS keeps the system sheet background (glass on iOS 26); Android takes the app's surface.
      backgroundStyle={Platform.OS === 'android' ? { backgroundColor: theme.surface } : undefined}>
      <View style={styles.content}>
        <Text variant="heading" style={styles.title}>
          {title}
        </Text>
        <ScrollView style={{ maxHeight: height * 0.65 }}>
          {rows.map((row) => {
            const selected = row.value === value;
            return (
              <Pressable
                key={row.value ?? '__any'}
                onPress={() => {
                  onSelect(row.value);
                  // Animates the sheet away, then calls onClose.
                  sheet.current?.close();
                }}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                style={({ pressed }) => [
                  styles.row,
                  { borderBottomColor: theme.border, opacity: pressed ? 0.6 : 1 },
                ]}>
                <Text variant={selected ? 'bodyStrong' : 'body'} color={selected ? 'brand' : 'text'}>
                  {row.label}
                </Text>
                {selected ? <Icon name="check" size={18} color={theme.brand} /> : null}
              </Pressable>
            );
          })}
        </ScrollView>
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  // The native sheet draws its own grabber, and spacing, above this.
  content: { paddingTop: Spacing.two, paddingBottom: Spacing.four },
  title: { paddingHorizontal: Spacing.five, paddingBottom: Spacing.three },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 52,
    // Padding on each row, so the dividers run the full width.
    paddingHorizontal: Spacing.five,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
});
