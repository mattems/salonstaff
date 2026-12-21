import { ActivityIndicator, Platform, RefreshControl, type RefreshControlProps, StyleSheet, View } from 'react-native';

import { useIsDark, useTheme } from '@/hooks/use-theme';

/** The badge's size, and the gap iOS opens above the content while it refreshes. */
const SIZE = 36;
const IOS_REFRESH_GAP = 60;

/**
 * Pull to refresh: the brand's spinner in a small round badge. Android draws the badge itself; on
 * iOS the native spinner is hidden and a `RefreshBadge` at the top of the content takes its place.
 */
export function PullToRefresh(props: RefreshControlProps) {
  const theme = useTheme();
  return (
    <RefreshControl
      tintColor={Platform.OS === 'ios' ? 'transparent' : theme.brand}
      colors={[theme.brand]}
      progressBackgroundColor={theme.surface}
      {...props}
    />
  );
}

/**
 * The iOS badge for `PullToRefresh`: the first thing in the scrolling content, just above it, so
 * pulling down uncovers it and it stays in the gap while refreshing. `inset` is how far below the
 * top of the content it is placed (a list's top padding, for one in its header).
 */
export function RefreshBadge({ refreshing, inset = 0 }: { refreshing: boolean; inset?: number }) {
  const theme = useTheme();
  const dark = useIsDark();
  if (Platform.OS !== 'ios') return null;
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      style={[styles.row, { top: -(IOS_REFRESH_GAP + SIZE) / 2 - inset }]}>
      <View
        style={[
          styles.badge,
          { backgroundColor: theme.surface },
          // A soft shadow by day; at night a hairline, as shadows don't show on the dark background.
          dark ? { borderWidth: StyleSheet.hairlineWidth, borderColor: theme.border } : styles.shadow,
        ]}>
        <ActivityIndicator animating={refreshing} hidesWhenStopped={false} color={theme.brand} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  badge: {
    width: SIZE,
    height: SIZE,
    borderRadius: SIZE / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shadow: { boxShadow: '0 1px 6px rgba(28, 25, 23, 0.18)' },
});
