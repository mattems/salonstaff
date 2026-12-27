import { MaterialSymbols_400Regular_Filled } from '@expo-google-fonts/material-symbols/400Regular_Filled';
import { loadAsync, renderToImageAsync } from 'expo-font';
import { unstable_getMaterialSymbolSourceAsync } from 'expo-symbols';
import { Stack } from 'expo-router';
import { type ComponentProps } from 'react';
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

/** The icons header buttons use: add one here to use it in `useToolbarIcon`. */
const TOOLBAR_ICONS = ['saved', 'savedFill', 'share', 'sparkles', 'more', 'add', 'store', 'eye', 'eyeSlash', 'block', 'report'] as const satisfies readonly IconName[];
type ToolbarIconName = (typeof TOOLBAR_ICONS)[number];

/**
 * Toolbar icons drawn from the filled Material Symbols font, by code point. The regular font that
 * `expo-symbols` draws with has outlines only (its `bookmark` is the same outline as
 * `bookmark_border`), so a saved job would look unsaved.
 */
const FILLED: Partial<Record<ToolbarIconName, number>> = {
  savedFill: 0xe866, // bookmark
};

/** Android's toolbar icons, drawn once as images by `drawToolbarIcons`. */
const drawn = new Map<ToolbarIconName, ImageSourcePropType>();

async function drawFilled(codePoint: number): Promise<ImageSourcePropType> {
  await loadAsync({ MaterialSymbols_400Regular_Filled });
  return renderToImageAsync(String.fromCharCode(codePoint), {
    fontFamily: 'MaterialSymbols_400Regular_Filled',
    size: 24,
    color: '#000000',
    lineHeight: 24,
  });
}

/**
 * Draws the toolbar icons on Android (nothing to do on iOS). The root layout waits for this behind
 * the splash screen, so each toolbar button has its image on its first render: one without an image
 * warns and draws nothing.
 */
export async function drawToolbarIcons(): Promise<void> {
  if (Platform.OS !== 'android') return;
  await Promise.all(
    TOOLBAR_ICONS.map((name) => {
      const filled = FILLED[name];
      const source = filled
        ? drawFilled(filled)
        : unstable_getMaterialSymbolSourceAsync(ICONS[name].android, 24, '#000000');
      return source
        .then((image) => {
          if (image) drawn.set(name, image);
        })
        .catch(() => {});
    }),
  );
}

/**
 * A `Stack.Toolbar` icon: the SF Symbol on iOS, the Material Symbol drawn as an image on Android
 * (by `drawToolbarIcons`, before the app first renders). The toolbar tints it.
 */
export function useToolbarIcon(name: ToolbarIconName): ToolbarIcon {
  return Platform.OS === 'ios' ? (ICONS[name].ios as ToolbarIcon) : drawn.get(name);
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
