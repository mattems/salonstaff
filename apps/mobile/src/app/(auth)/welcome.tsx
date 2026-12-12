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

import { Text } from '@/components/text';
import { Radius, Spacing } from '@/constants/theme';

/**
 * The welcome video, muted and looping behind the slides. A placeholder until Matt picks the real
 * clip (a hairdresser at work): portrait, 8–15 seconds, under about 4 MB. Swap the file and its poster
 * (the first frame, shown until the video plays and when Reduce Motion is on).
 */
const VIDEO = require('@/assets/video/welcome.mp4');
const POSTER = require('@/assets/video/welcome-poster.jpg');

/**
 * Clips to compare, in development builds only: tapping the logo moves to the next. A release
 * build has only the welcome video (`__DEV__` is false there, so the trial files aren't bundled).
 * To try another, put it in `assets/video/trial/` with its poster and add it here.
 */
const CLIPS: { video: number; poster: number }[] = __DEV__
  ? [
      { video: VIDEO, poster: POSTER },
      {
        video: require('@/assets/video/trial/waves.mp4'),
        poster: require('@/assets/video/trial/waves-poster.jpg'),
      },
    ]
  : [{ video: VIDEO, poster: POSTER }];

/**
 * The logo as a window onto the video: black with the S cut out (`WINDOW`) darkens everything but
 * the S, and the S in white (`GLAZE`) lies faintly over it like glass. Both are 1536×3072 with the
 * S in the same place (centred, 36% down), so they line up when cover-fitted to any phone. Made
 * from the icon's mark (`assets/expo.icon/Assets/salon-staff-mark.png`) with ffmpeg: the mark's
 * alpha, scaled to 1425px, inverted on black for the window; the mark itself for the glaze.
 */
const WINDOW = require('@/assets/images/welcome-window.png');
const GLAZE = require('@/assets/images/welcome-glaze.png');
/** How dark the video is outside the S once it's shown, and how white the glass is. */
const DIM = 0.72;
const GLASS = 0.14;

const SLIDES = [
  {
    title: 'Love what you do, where you do it',
    body: 'Hair, barbering, beauty and nail jobs at salons across Australia.',
  },
  {
    title: 'Apply in a tap',
    body: 'Then chat with the salon in the app.',
  },
  {
    title: 'Share your profile',
    body: 'Your photos, skills and experience in one link, ready to send to any salon.',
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
/** The light theme's ink: the welcome is always over dark video. */
const INK = '#1c1917';

/**
 * The first thing anyone signed out sees: a video of salon work, with a few lines to swipe through,
 * "Get started" (which asks who they are) and a way in for people who already have an account.
 */
export default function WelcomeScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const [page, setPage] = useState(0);
  // Reduce Motion, once the phone has said (null until then): nothing moves before it's known.
  const [reduceMotion, setReduceMotion] = useState<boolean | null>(null);
  const stillOnly = reduceMotion !== false;
  const [clip, setClip] = useState(0);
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
  const [black] = useState(() => new Animated.Value(0));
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

  // Opening, the video shows only through the S; then the rest comes up around it, darkened,
  // as the S settles to its size. With Reduce Motion, straight to the end.
  const [reveal] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (reduceMotion === null) return;
    if (reduceMotion) {
      reveal.setValue(1);
      return;
    }
    const intro = Animated.timing(reveal, {
      toValue: 1,
      delay: 700,
      duration: 1600,
      easing: Easing.inOut(Easing.cubic),
      useNativeDriver: true,
    });
    intro.start();
    return () => intro.stop();
  }, [reveal, reduceMotion]);
  const windowStyle = {
    opacity: reveal.interpolate({ inputRange: [0, 1], outputRange: [1, DIM] }),
    transform: [{ scale: reveal.interpolate({ inputRange: [0, 1], outputRange: [1.08, 1] }) }],
  };
  const glazeStyle = {
    opacity: GLASS,
    transform: windowStyle.transform,
  };

  // Development only: the next clip to compare.
  // A ref as well as state, so quick taps each move on one.
  const clipNow = useRef(0);
  async function nextClip() {
    const next = (clipNow.current + 1) % CLIPS.length;
    clipNow.current = next;
    setClip(next);
    looped.current = false;
    black.setValue(0);
    await player.replaceAsync(CLIPS[next].video);
    if (!stillOnly) player.play();
  }

  // Reduce Motion: the still only.
  useEffect(() => {
    let alive = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((on) => {
      if (alive) setReduceMotion(on);
    });
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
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
      <Image source={CLIPS[clip].poster} style={StyleSheet.absoluteFill} contentFit="cover" />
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
      <Animated.View style={[StyleSheet.absoluteFill, windowStyle]} pointerEvents="none">
        <Image source={WINDOW} style={StyleSheet.absoluteFill} contentFit="cover" />
      </Animated.View>
      <Animated.View
        style={[StyleSheet.absoluteFill, glazeStyle]}
        accessible
        accessibilityRole="image"
        accessibilityLabel="Salon Staff"
        pointerEvents="none">
        <Image source={GLAZE} style={StyleSheet.absoluteFill} contentFit="cover" />
      </Animated.View>
      <View style={[StyleSheet.absoluteFill, styles.fade]} pointerEvents="none" />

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
            <Text variant="hero" style={styles.white} accessibilityRole="header">
              {item.title}
            </Text>
            <Text variant="body" style={styles.soft}>
              {item.body}
            </Text>
          </View>
        )}
      />

      {CLIPS.length > 1 ? (
        // Over the S (centred, 36% down, about 0.21 × 0.35 of the screen's height, as in WINDOW).
        <Pressable
          onPress={() => void nextClip()}
          accessibilityRole="button"
          accessibilityLabel="Next video (development only)"
          style={{
            position: 'absolute',
            width: height * 0.21,
            height: height * 0.35,
            left: (width - height * 0.21) / 2,
            top: height * (0.36 - 0.175),
          }}
        />
      ) : null}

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
                i === page ? styles.dotOn : styles.dotIdle,
              ]}
            />
          ))}
        </View>
        {/* White on the video, ink text: the style guide's Pill, turned over. */}
        <Pressable
          onPress={() => router.push('/who')}
          accessibilityRole="button"
          style={({ pressed }) => [styles.cta, pressed && styles.ctaPressed]}>
          <Text variant="bodyStrong" style={styles.ctaLabel}>
            Get started
          </Text>
        </Pressable>
        <Pressable
          onPress={() => router.push('/sign-in')}
          hitSlop={8}
          accessibilityRole="button"
          style={styles.signIn}>
          <Text variant="small" style={styles.soft}>
            Already have an account? <Text variant="smallStrong" style={styles.white}>Sign in</Text>
          </Text>
        </Pressable>
        {/* Salon accounts sign in their own way (D-61): job seekers use their mobile only. */}
        <Pressable
          onPress={() => router.push({ pathname: '/for-salons', params: { intent: 'signin' } })}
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
  slide: {
    flex: 1,
    justifyContent: 'flex-end',
    paddingHorizontal: Spacing.five,
    gap: Spacing.two + 2,
  },
  white: { color: WHITE },
  soft: { color: SOFT_WHITE },
  footer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: Spacing.five,
    gap: Spacing.four,
    alignItems: 'stretch',
  },
  dots: { flexDirection: 'row', gap: Spacing.one + 2 },
  dot: { height: 4, width: 8, borderRadius: 2 },
  dotOn: { backgroundColor: WHITE, width: 22 },
  dotIdle: { backgroundColor: 'rgba(255,255,255,0.4)' },
  cta: {
    minHeight: 54,
    borderRadius: Radius.pill,
    backgroundColor: WHITE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ctaPressed: { opacity: 0.8 },
  ctaLabel: { color: INK },
  signIn: { alignSelf: 'center', paddingVertical: Spacing.one },
});
