import { Image } from 'expo-image';
import { Stack } from 'expo-router';
import { type ReactNode, useState } from 'react';
import {
  Animated,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  Pressable,
  ScrollView,
  type ScrollViewProps,
  StyleSheet,
  View,
} from 'react-native';

import { Icon } from '@/components/icon';
import { SalonLogo } from '@/components/job-card';
import { Text } from '@/components/text';
import { VerifiedTick } from '@/components/verified-tick';
import { Radius, Spacing } from '@/constants/theme';
import { useStatusBarStyle, useTheme } from '@/hooks/use-theme';
import { mediaUrl } from '@/lib/config';

const LOGO = 76;
/** The ring around the logo, in the screen's background, where it overlaps the cover. */
const RING = 4;
/** How far the page's sheet comes up over the bottom of the cover, its corners rounded. */
const SHEET_OVERLAP = Radius.xl;

/**
 * A salon's screens (a job, applying, the salon) scroll over its cover (D-34). The cover stays put
 * at the top, edge to edge under a see-through header (the back and save buttons sit on it), and
 * the page slides up over it as a sheet, the cover blurring as it goes. Pulling down stretches the
 * cover. Without a cover, an ordinary ScrollView below an ordinary header.
 *
 * Start the children with `SalonCover`. `statusBar` (full screens, not sheets): light status bar
 * text while the cover is under it.
 */
export function CoverScrollView({
  cover,
  height = 280,
  statusBar = false,
  children,
  contentContainerStyle,
  ...props
}: ScrollViewProps & {
  cover: string | null | undefined;
  height?: number;
  statusBar?: boolean;
  children: ReactNode;
}) {
  const theme = useTheme();
  // State, not a ref: the lint for React's compiler won't have a ref read during render.
  const [scrollY] = useState(() => new Animated.Value(0));
  const [onCover, setOnCover] = useState(true);
  const light = statusBar && !!cover && onCover;
  const appStatusBar = useStatusBarStyle();

  if (!cover) {
    return (
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={contentContainerStyle}
        {...props}>
        {children}
      </ScrollView>
    );
  }

  const onScroll = Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], {
    useNativeDriver: true,
    // Past the cover, less the header's height, the status bar goes back to dark text.
    listener: (event: NativeSyntheticEvent<NativeScrollEvent>) =>
      setOnCover(event.nativeEvent.contentOffset.y < height - 110),
  });
  // Pulled down: the cover grows from its top edge to fill the gap.
  const stretch = {
    transform: [
      {
        translateY: scrollY.interpolate({
          inputRange: [-height, 0],
          outputRange: [height / 2, 0],
          extrapolateRight: 'clamp',
        }),
      },
      {
        scale: scrollY.interpolate({
          inputRange: [-height, 0],
          outputRange: [2, 1],
          extrapolateRight: 'clamp',
        }),
      },
    ],
  };
  // Scrolled up: a blurred copy fades in over it.
  const blurred = {
    opacity: scrollY.interpolate({
      inputRange: [0, height * 0.4],
      outputRange: [0, 1],
      extrapolate: 'clamp',
    }),
  };
  const source = { uri: mediaUrl(cover) };

  return (
    <View style={styles.flex}>
      <Stack.Screen
        options={{
          headerTransparent: true,
          headerStyle: { backgroundColor: 'transparent' },
          statusBarStyle: light ? 'light' : appStatusBar,
        }}
      />
      <Animated.View
        style={[styles.cover, { height, backgroundColor: theme.surfaceMuted }, stretch]}
        pointerEvents="none">
        <Image source={source} style={StyleSheet.absoluteFill} contentFit="cover" />
        <Animated.View style={[StyleSheet.absoluteFill, blurred]}>
          <Image source={source} style={StyleSheet.absoluteFill} contentFit="cover" blurRadius={90} />
        </Animated.View>
        {/* A soft shade at the top, so the status bar and header buttons show on any picture. */}
        <View style={[StyleSheet.absoluteFill, styles.shade]} />
      </Animated.View>
      <Animated.ScrollView
        {...props}
        style={[styles.flex, props.style]}
        contentInsetAdjustmentBehavior="never"
        onScroll={onScroll}
        scrollEventThrottle={16}>
        {/* See-through, so the cover shows until the sheet scrolls over it. */}
        <View style={{ height: height - SHEET_OVERLAP }} accessibilityElementsHidden />
        <View
          style={[
            styles.sheet,
            { backgroundColor: theme.background },
            contentContainerStyle,
          ]}>
          {children}
        </View>
      </Animated.ScrollView>
    </View>
  );
}

/**
 * The salon at the top of its screens: its logo (overlapping the cover, when there is one) beside
 * its name and place. First in a `CoverScrollView`.
 */
export function SalonCover({
  cover,
  logo,
  name,
  verified,
  place,
  onPress,
}: {
  cover: string | null | undefined;
  logo: string | null | undefined;
  name: string;
  verified?: boolean;
  /** "Surry Hills, NSW". */
  place?: string;
  /** Opens the salon; leave out when it shouldn't. */
  onPress?: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      disabled={!onPress}
      accessibilityRole={onPress ? 'link' : undefined}
      accessibilityHint={onPress ? 'Opens the salon' : undefined}
      onPress={onPress}
      style={({ pressed }) => [styles.salon, !cover && styles.noCover, pressed && styles.pressed]}>
      <View
        style={[styles.ring, { backgroundColor: theme.background }, cover ? styles.overlap : null]}>
        <SalonLogo uri={logo ?? null} name={name} size={LOGO} />
      </View>
      <View style={[styles.besideLogo, cover ? styles.belowEdge : null]}>
        <View style={styles.flex}>
          <View style={styles.nameRow}>
            <Text variant="bodyStrong" style={styles.shrink} numberOfLines={2}>
              {name}
            </Text>
            {verified ? <VerifiedTick /> : null}
          </View>
          {place ? (
            <Text variant="small" color="textSecondary">
              {place}
            </Text>
          ) : null}
        </View>
        {onPress ? <Icon name="chevronRight" size={16} color={theme.textMuted} /> : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  cover: { position: 'absolute', top: 0, left: 0, right: 0, overflow: 'hidden' },
  shade: {
    backgroundImage: 'linear-gradient(to bottom, rgba(0,0,0,0.45) 0%, rgba(0,0,0,0) 50%)',
  },
  sheet: {
    borderTopLeftRadius: SHEET_OVERLAP,
    borderTopRightRadius: SHEET_OVERLAP,
  },
  salon: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.four,
    paddingHorizontal: Spacing.four,
  },
  noCover: { paddingTop: Spacing.four },
  ring: { padding: RING, borderRadius: (LOGO + RING * 2) / 4 },
  // The logo stands up out of the sheet, over the cover; the name sits beside the rest.
  overlap: { alignSelf: 'flex-start', marginTop: -(LOGO * 0.38 + RING) },
  besideLogo: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  // Over a cover, the name sits a clear gap below the sheet's top edge rather than level with the
  // bottom of the logo, where it pressed against the edge.
  belowEdge: { alignSelf: 'flex-start', paddingTop: Spacing.four },
  nameRow: { flexDirection: 'row', alignItems: 'center' },
  shrink: { flexShrink: 1 },
  pressed: { opacity: 0.6 },
});
