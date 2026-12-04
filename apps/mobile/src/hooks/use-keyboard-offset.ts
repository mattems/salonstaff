import { HeaderHeightContext } from 'expo-router/react-navigation';
import { useContext } from 'react';
import { Platform } from 'react-native';

/**
 * The `keyboardVerticalOffset` for a `KeyboardAvoidingView` under a navigation header. The view
 * measures itself against its parent, not the window, so the header above it goes uncounted and
 * the padding falls short by its height. Android (edge to edge, where the window never shrinks
 * for the keyboard) gets the header's measured height; iOS keeps the value its screens were tuned
 * with, which also covers a sheet's own top gap.
 */
export function useKeyboardOffset() {
  const headerHeight = useContext(HeaderHeightContext) ?? 0;
  return Platform.OS === 'ios' ? 100 : headerHeight;
}
