import { unstable_getMaterialSymbolSourceAsync } from 'expo-symbols';
import { Stack } from 'expo-router';
import { type ComponentProps, useEffect, useState } from 'react';
import { type ImageSourcePropType, Platform, Pressable, StyleSheet } from 'react-native';

import { ICONS, type IconName } from '@/components/icon';
import { Text } from '@/components/text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/**
 * The header's own buttons are `Stack.Toolbar`, which on Android draws only image icons: an SF Symbol
 * name or a text label shows nothing there. These two fill the gap.
 */

type ToolbarIcon = ComponentProps<typeof Stack.Toolbar.Button>['icon'];

/**
 * A `Stack.Toolbar` icon: the SF Symbol on iOS, the Material Symbol drawn as an image on Android
 * (undefined until it's drawn, so the button appears a moment later). The toolbar tints it.
 */
export function useToolbarIcon(name: IconName): ToolbarIcon {
  const [android, setAndroid] = useState<ImageSourcePropType>();
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    let live = true;
    unstable_getMaterialSymbolSourceAsync(ICONS[name].android, 24, '#000000')
      .then((source) => live && source && setAndroid(source))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [name]);
  return Platform.OS === 'ios' ? (ICONS[name].ios as ToolbarIcon) : android;
}

/** A word in the header (Save, Cancel, Send): the toolbar's button on iOS, a plain one on Android. */
export function HeaderTextButton({
  placement,
  title,
  onPress,
  disabled,
  done,
}: {
  placement: 'left' | 'right';
  title: string;
  onPress: () => void;
  disabled?: boolean;
  /** The screen's main action (Save): bold. */
  done?: boolean;
}) {
  const theme = useTheme();
  if (Platform.OS !== 'android') {
    return (
      <Stack.Toolbar placement={placement}>
        <Stack.Toolbar.Button
          variant={done ? 'done' : undefined}
          disabled={disabled}
          onPress={onPress}>
          {title}
        </Stack.Toolbar.Button>
      </Stack.Toolbar>
    );
  }
  const button = () => (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={8}
      style={[styles.button, placement === 'left' && styles.left]}>
      <Text
        variant={done ? 'bodyStrong' : 'body'}
        style={{ color: disabled ? theme.textMuted : theme.brand }}>
        {title}
      </Text>
    </Pressable>
  );
  return (
    <Stack.Screen
      options={placement === 'left' ? { headerLeft: button } : { headerRight: button }}
    />
  );
}

const styles = StyleSheet.create({
  button: { paddingHorizontal: Spacing.two, paddingVertical: Spacing.one },
  // Room before the title, which Android puts straight after the left button.
  left: { marginRight: Spacing.three },
});
