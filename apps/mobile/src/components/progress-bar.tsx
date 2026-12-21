import { useEffect } from 'react';
import { type StyleProp, StyleSheet, View, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { Radius } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/**
 * A thin bar that fills from 0 to 1 (`value`), easing between updates. Ink on a muted track, like
 * the setup steps' bars (D-44). With `gradient`, the fill is those colours instead, spread left to
 * right over the whole bar, so how far it reaches shows in its colour (the verification score).
 */
export function ProgressBar({
  value,
  style,
  gradient,
}: {
  value: number;
  style?: StyleProp<ViewStyle>;
  gradient?: readonly string[];
}) {
  const theme = useTheme();
  const fill = useSharedValue(value);
  useEffect(() => {
    fill.value = withTiming(Math.max(0, Math.min(value, 1)), { duration: 180 });
  }, [value, fill]);
  const fillStyle = useAnimatedStyle(() => ({ width: `${fill.value * 100}%` }));
  // The gradient is as wide as the bar, not the fill: a short fill shows only its first colours.
  const gradientStyle = useAnimatedStyle(() => ({
    width: `${fill.value > 0 ? 100 / fill.value : 100}%`,
  }));
  return (
    <View
      style={[styles.track, { backgroundColor: theme.border }, style]}
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: Math.round(value * 100) }}>
      <Animated.View
        style={[styles.fill, { backgroundColor: gradient ? undefined : theme.text }, fillStyle]}>
        {gradient ? (
          <Animated.View
            style={[
              styles.gradient,
              { backgroundImage: `linear-gradient(to right, ${gradient.join(', ')})` },
              gradientStyle,
            ]}
          />
        ) : null}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  track: { height: 3, borderRadius: Radius.pill, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: Radius.pill, overflow: 'hidden' },
  gradient: { height: '100%' },
});
