import { useEffect } from 'react';
import { type StyleProp, StyleSheet, View, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { Radius } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/**
 * A thin bar that fills from 0 to 1 (`value`), easing between updates. Ink on a muted track, like
 * the setup steps' bars (D-44).
 */
export function ProgressBar({ value, style }: { value: number; style?: StyleProp<ViewStyle> }) {
  const theme = useTheme();
  const fill = useSharedValue(value);
  useEffect(() => {
    fill.value = withTiming(Math.max(0, Math.min(value, 1)), { duration: 180 });
  }, [value, fill]);
  const fillStyle = useAnimatedStyle(() => ({ width: `${fill.value * 100}%` }));
  return (
    <View
      style={[styles.track, { backgroundColor: theme.border }, style]}
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: Math.round(value * 100) }}>
      <Animated.View style={[styles.fill, { backgroundColor: theme.text }, fillStyle]} />
    </View>
  );
}

const styles = StyleSheet.create({
  track: { height: 3, borderRadius: Radius.pill, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: Radius.pill },
});
