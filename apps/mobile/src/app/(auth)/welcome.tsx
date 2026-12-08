import { useEventListener } from 'expo';
import { Image } from 'expo-image';
import { useFocusEffect, useRouter } from 'expo-router';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  FlatList,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { Text } from '@/components/text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/**
 * The welcome video, muted and looping behind the slides. A placeholder until Matt picks the real
 * clip (a hairdresser at work): portrait, 8–15 seconds, under about 4 MB. Swap the file and its poster
 * (the first frame, shown until the video plays and when Reduce Motion is on).
 */
const VIDEO = require('@/assets/video/welcome.mp4');
const POSTER = require('@/assets/video/welcome-poster.jpg');

const SLIDES = [
  {
    title: 'Your next salon job, close to home',
    body: 'Hair, barbering, beauty and nails.',
  },
  {
    title: 'Apply in a tap',
    body: 'Then chat with the salon in the app.',
  },
  {
    title: 'Be ready when salons hire',
    body: 'Your photos and skills in one profile, ready to send.',
  },
];

/** Seconds the video takes to fade to black before it loops, and back in after. */
const LOOP_FADE = 0.8;
/** How often the player reports its time while it plays, in seconds. */
const TICK = 0.1;
/** Fully black this long either side of the loop, so the cut itself is never seen. */
const HOLD = 0.25;

const WHITE = '#ffffff';
const SOFT_WHITE = 'rgba(255,255,255,0.78)';

/**
 * The first thing anyone signed out sees: a video of salon work, with a few lines to swipe through,
 * "Get started" (which asks who they are) and a way in for people who already have an account.
 */
export default function WelcomeScreen() {
  const router = useRouter();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [page, setPage] = useState(0);
  const [stillOnly, setStillOnly] = useState(false);
  // The slides' words sit just above the dots and buttons, however tall they are.
  const [footerHeight, setFooterHeight] = useState(insets.bottom + 240);

  const player = useVideoPlayer(VIDEO, (p) => {
    p.loop = true;
    p.muted = true;
    // Don't stop someone's music for a silent video.
    p.audioMixingMode = 'mixWithOthers';
    p.timeUpdateEventInterval = TICK;
  });

  // The loop fades through black instead of jumping back to the start. The first play starts
  // from the poster (its first frame), so only a loop fades in.
  const black = useRef(new Animated.Value(0)).current;
  const looped = useRef(false);
  useEventListener(player, 'timeUpdate', ({ currentTime }) => {
    const length = player.duration;
    if (!length || length < (LOOP_FADE + HOLD) * 3) return;
    const left = length - currentTime;
    let target = 0;
    if (left < LOOP_FADE + HOLD) {
      looped.current = true;
      target = 1 - (left - HOLD) / LOOP_FADE;
    } else if (looped.current && currentTime < LOOP_FADE + HOLD) {
      target = 1 - (currentTime - HOLD) / LOOP_FADE;
    }
    // Glide to it over one tick, so the fade is smooth between reports.
    Animated.timing(black, {
      toValue: Math.min(1, Math.max(0, target)),
      duration: TICK * 1000,
      easing: Easing.linear,
      useNativeDriver: true,
    }).start();
  });

  // Reduce Motion: the still only.
  useEffect(() => {
    let alive = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((on) => {
      if (alive) setStillOnly(on);
    });
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setStillOnly);
    return () => {
      alive = false;
      sub.remove();
    };
  }, []);

  // Plays only while this screen is in front. (Its light status bar text: (auth)/_layout.tsx.)
  useFocusEffect(
    useCallback(() => {
      if (!stillOnly) player.play();
      return () => player.pause();
    }, [player, stillOnly]),
  );

  return (
    <View style={styles.screen}>
      <Image source={POSTER} style={StyleSheet.absoluteFill} contentFit="cover" />
      {stillOnly ? null : (
        <VideoView
          player={player}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          nativeControls={false}
          allowsPictureInPicture={false}
          accessible={false}
        />
      )}
      {stillOnly ? null : (
        <Animated.View
          style={[StyleSheet.absoluteFill, styles.black, { opacity: black }]}
          pointerEvents="none"
        />
      )}
      <View style={[StyleSheet.absoluteFill, styles.fade]} pointerEvents="none" />

      <View style={[styles.brand, { top: insets.top + Spacing.three }]} pointerEvents="none">
        <View style={[styles.logo, { backgroundColor: theme.brandFill }]}>
          <Text variant="smallStrong" style={{ color: theme.onBrandFill }}>
            S
          </Text>
        </View>
        <Text variant="bodyStrong" style={styles.white}>
          Salon Staff
        </Text>
      </View>

      {/* The whole screen swipes; each slide's words sit above the buttons. */}
      <FlatList
        data={SLIDES}
        horizontal
        pagingEnabled
        bounces={false}
        showsHorizontalScrollIndicator={false}
        keyExtractor={(s) => s.title}
        style={StyleSheet.absoluteFill}
        onScroll={(e) => {
          const next = Math.round(e.nativeEvent.contentOffset.x / width);
          if (next !== page) setPage(next);
        }}
        scrollEventThrottle={32}
        renderItem={({ item }) => (
          <View style={[styles.slide, { width, paddingBottom: footerHeight + Spacing.four }]}>
            <Text variant="display" style={[styles.white, styles.center]} accessibilityRole="header">
              {item.title}
            </Text>
            <Text variant="body" style={[styles.soft, styles.center]}>
              {item.body}
            </Text>
          </View>
        )}
      />

      <View
        style={[styles.footer, { paddingBottom: insets.bottom + Spacing.four }]}
        onLayout={(e) => setFooterHeight(e.nativeEvent.layout.height)}
        pointerEvents="box-none">
        <View
          style={styles.dots}
          accessible
          accessibilityLabel={`Page ${page + 1} of ${SLIDES.length}`}>
          {SLIDES.map((s, i) => (
            <View
              key={s.title}
              style={[
                styles.dot,
                i === page ? { backgroundColor: theme.brandFill, width: 18 } : styles.dotIdle,
              ]}
            />
          ))}
        </View>
        <Button title="Get started" onPress={() => router.push('/who')} style={styles.cta} />
        <Pressable
          onPress={() => router.push('/sign-in')}
          hitSlop={8}
          accessibilityRole="button"
          style={styles.signIn}>
          <Text variant="small" style={styles.soft}>
            Already have an account? <Text variant="smallStrong" style={styles.white}>Sign in</Text>
          </Text>
        </Pressable>
        {/* Salon teams sign in their own way (D-41): job seekers use their mobile only. */}
        <Pressable
          onPress={() => router.push({ pathname: '/sign-in', params: { as: 'salon' } })}
          hitSlop={8}
          accessibilityRole="button"
          style={styles.signIn}>
          <Text variant="smallStrong" style={styles.white}>
            Salon sign in
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#000000' },
  black: { backgroundColor: '#000000' },
  fade: {
    backgroundImage:
      'linear-gradient(to bottom, rgba(0,0,0,0.35) 0%, rgba(0,0,0,0) 22%, rgba(0,0,0,0) 38%, rgba(0,0,0,0.82) 62%, rgba(0,0,0,0.96) 100%)',
  },
  brand: {
    position: 'absolute',
    left: Spacing.five,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  logo: {
    width: 28,
    height: 28,
    borderRadius: Radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  slide: {
    flex: 1,
    justifyContent: 'flex-end',
    paddingHorizontal: Spacing.six,
    gap: Spacing.three,
  },
  white: { color: WHITE },
  soft: { color: SOFT_WHITE },
  center: { textAlign: 'center' },
  footer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: Spacing.five,
    gap: Spacing.four,
    alignItems: 'stretch',
  },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: Spacing.two },
  dot: { height: 6, width: 6, borderRadius: 3 },
  dotIdle: { backgroundColor: 'rgba(255,255,255,0.35)' },
  cta: { borderRadius: Radius.pill, minHeight: 54 },
  signIn: { alignSelf: 'center', paddingVertical: Spacing.one },
});
