import * as Haptics from 'expo-haptics';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';

import { Icon } from '@/components/icon';
import { Text } from '@/components/text';
import { Radius, Spacing } from '@/constants/theme';

/** The brand teal running into a brighter sea green: the one place the app uses it, so AI stands out. */
const GRADIENT = 'linear-gradient(110deg, #1f4e57 0%, #2a7480 45%, #3f9488 100%)';
const SHEEN =
  'linear-gradient(90deg, rgba(255,255,255,0) 0%, rgba(255,255,255,0.35) 50%, rgba(255,255,255,0) 100%)';
const SHEEN_WIDTH = 70;

/**
 * "Write with AI": a gradient pill with a soft glow, a sheen that sweeps across now and then and a
 * twinkling sparkle. Still when Reduce Motion is on, and faded, flat and still when `disabled`.
 * Same size as a small `Button`.
 */
export function AiButton({
  title,
  onPress,
  disabled = false,
  style,
}: {
  title: string;
  onPress: () => void;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const still = useReducedMotion() || disabled;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={() => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
        onPress();
      }}
      style={({ pressed }) => [
        styles.button,
        disabled
          ? styles.disabled
          : { transform: [{ scale: pressed ? 0.96 : 1 }], opacity: pressed ? 0.9 : 1 },
        style,
      ]}>
      <View style={styles.clip}>
        {still ? null : <Animated.View pointerEvents="none" style={[styles.sheen, sweep]} />}
        <View style={styles.row}>
          <Animated.View style={still ? null : twinkle}>
            <Icon name="sparkles" size={16} color="#ffffff" />
          </Animated.View>
          <Text variant="smallStrong" style={styles.label}>
            {title}
          </Text>
        </View>
      </View>
    </Pressable>
  );
}

// Reanimated CSS animations: across, then a pause before the next pass.
const sweep = {
  animationName: {
    '0%': { transform: [{ translateX: -SHEEN_WIDTH }, { skewX: '-20deg' }] },
    '45%': { transform: [{ translateX: 260 }, { skewX: '-20deg' }] },
    '100%': { transform: [{ translateX: 260 }, { skewX: '-20deg' }] },
  },
  animationDuration: '3.2s',
  animationIterationCount: 'infinite',
  animationTimingFunction: 'ease-in-out',
  animationDelay: '0.6s',
} as const;

const twinkle = {
  animationName: {
    '0%': { transform: [{ scale: 1 }, { rotate: '0deg' }] },
    '12%': { transform: [{ scale: 1.25 }, { rotate: '18deg' }] },
    '24%': { transform: [{ scale: 1 }, { rotate: '0deg' }] },
    '100%': { transform: [{ scale: 1 }, { rotate: '0deg' }] },
  },
  animationDuration: '3.2s',
  animationIterationCount: 'infinite',
  animationTimingFunction: 'ease-in-out',
  animationDelay: '0.9s',
} as const;

const styles = StyleSheet.create({
  button: {
    alignSelf: 'flex-start',
    borderRadius: Radius.pill,
    boxShadow: '0 4px 14px rgba(31, 78, 87, 0.35)',
  },
  clip: {
    minHeight: 36,
    paddingHorizontal: Spacing.four,
    justifyContent: 'center',
    borderRadius: Radius.pill,
    overflow: 'hidden',
    backgroundImage: GRADIENT,
  },
  sheen: {
    position: 'absolute',
    top: -8,
    bottom: -8,
    left: 0,
    width: SHEEN_WIDTH,
    backgroundImage: SHEEN,
  },
  // As a disabled `Button`, without the glow.
  disabled: { opacity: 0.5, boxShadow: [] },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  label: { color: '#ffffff' },
});
