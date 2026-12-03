import { Platform, Switch as RNSwitch, type SwitchProps } from 'react-native';

import { useTheme } from '@/hooks/use-theme';

/**
 * The app's on/off switch, in the brand colour. iOS draws its own thumb. Android paints the one given
 * here: on, a brand thumb on a half-strength brand track (Material's look); off, a grey thumb on a
 * grey track. Both show on a card in light and dark; a thumb in the card's colour disappears.
 */
export function Switch(props: Omit<SwitchProps, 'trackColor' | 'thumbColor'>) {
  const theme = useTheme();
  const android = Platform.OS === 'android';
  return (
    <RNSwitch
      {...props}
      trackColor={{
        // The brand at half opacity (#rrggbbaa).
        true: android ? `${theme.brand}80` : theme.brand,
        false: theme.border,
      }}
      thumbColor={android ? (props.value ? theme.brand : theme.textMuted) : undefined}
      ios_backgroundColor={theme.border}
    />
  );
}
