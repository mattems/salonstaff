import { CONTACT_BY, labelFor, PROFILE_VISIBILITY, strengthLevel } from '@salonstaff/shared';
import { Stack, useFocusEffect, useRouter, type Href } from 'expo-router';
import { Children, Fragment, type ReactNode, useCallback, useState } from 'react';
import {
  Alert,
  type ImageSourcePropType,
  Platform,
  Pressable,
  RefreshControl,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import Animated, {
  Extrapolation,
  interpolate,
  useAnimatedReaction,
  useAnimatedRef,
  useAnimatedStyle,
  type SharedValue,
  useScrollOffset,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { Icon, type IconName } from '@/components/icon';
import { ProfilePhoto } from '@/components/profile-photo';
import { StaleProfileCard, strengthNote, TONE, UpNextTile } from '@/components/profile-strength';
import { PushPrompt } from '@/components/push-prompt';
import { ErrorBanner, ErrorView, StaleBanner } from '@/components/state-views';
import { Text } from '@/components/text';
import { badgeOf } from '@/components/verification-badge';
import { DisplayFont, Radius, Spacing } from '@/constants/theme';
import { useMyProfile } from '@/hooks/use-my-profile';
import { useRequest } from '@/hooks/use-request';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useTheme } from '@/hooks/use-theme';
import { api, type MyProfile } from '@/lib/api';
import { useAuth, useUser } from '@/lib/auth';
import { formatAuMobile } from '@/lib/format';
import { sidesOf, useMode } from '@/lib/mode';
import { strengthOfMyProfile } from '@/lib/profile-strength';
import { shareProfile, shareUrlOf } from '@/lib/share-profile';

const LOGO = require('@/assets/images/splash-icon.png');
const LOGO_DARK = require('@/assets/images/splash-icon-dark.png');

/**
 * Their profile tab (D-43): who they are stays put at the top (photo in a ring the colour of their
 * profile strength, name, headline), and the rest scrolls up over it as a sheet. Once the sheet
 * covers it, their name moves into the header. Settings is a row in the menu.
 */
export default function ProfileScreen() {
  const theme = useTheme();
  const dark = useColorScheme() === 'dark';
  const router = useRouter();
  const user = useUser();
  const { refresh, signOut } = useAuth();
  const { canUseSalon, setMode } = useMode();
  const { height: windowHeight } = useWindowDimensions();
  // iOS's tab bar floats over the screen; Android's sits below it.
  const insets = useSafeAreaInsets();
  const tabBarSpace = Platform.OS === 'ios' ? insets.bottom + 60 : 0;
  const [photoTop, setPhotoTop] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [identityHeight, setIdentityHeight] = useState(0);
  // How far the header has faded from the background to the sheet's white, in tenths.
  const [fade, setFade] = useState(0);
  const profile = user.profile;
  // The whole profile (portfolio, experience…), for how complete and current it is (D-24).
  const full = useMyProfile();
  const fullProfile = profile ? full.data : null;
  const activity = useRequest(api.myActivity, { refetchOnFocus: true });
  const signedInAs = user.email ?? (user.phoneNumber ? formatAuMobile(user.phoneNumber) : '');
  const strength = fullProfile ? strengthOfMyProfile(fullProfile, user.features.idCheck) : null;
  const level = strength ? strengthLevel(strength.score) : null;
  const ringColor = level ? theme[TONE[level.tone]] : theme.border;
  const todoParts = new Set((strength?.todo ?? []).map((t) => t.href));
  const shareUrl = fullProfile ? shareUrlOf(fullProfile) : null;
  const verified = badgeOf(user.verification, user.features.idCheck);

  const scrollRef = useAnimatedRef<Animated.ScrollView>();
  const offset = useScrollOffset(scrollRef);
  // The identity fades and sinks a little as the sheet slides over it.
  const identityStyle = useAnimatedStyle(() => {
    const h = Math.max(identityHeight, 1);
    return {
      opacity: interpolate(offset.value, [0, h * 0.7], [1, 0], Extrapolation.CLAMP),
      transform: [
        { translateY: interpolate(offset.value, [-200, 0, h], [0, 0, -h * 0.25], Extrapolation.CLAMP) },
        { scale: interpolate(offset.value, [0, h], [1, 0.94], Extrapolation.CLAMP) },
      ],
    };
  });
  useAnimatedReaction(
    () =>
      identityHeight > 0
        ? Math.round(
            interpolate(offset.value, titleRange(identityHeight), [0, FADE_STEPS], Extrapolation.CLAMP),
          )
        : 0,
    (now, before) => {
      if (now !== before) scheduleOnRN(setFade, now);
    },
    [identityHeight],
  );

  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh]),
  );

  async function onRefresh() {
    setRefreshing(true);
    await Promise.all([refresh(), profile ? full.reload() : null, activity.reload()]);
    setRefreshing(false);
  }

  function confirmSignOut() {
    Alert.alert('Sign out?', undefined, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Sign out', style: 'destructive', onPress: () => void signOut() },
    ]);
  }

  // What each row holds, from what's already loaded: nothing to open to find out.
  const status = fullProfile ? statusOf(fullProfile, verified.label) : {};
  // The profile or the numbers didn't load, or didn't refresh: say so instead of leaving gaps.
  const profileFailed = !!profile && !full.data && !!full.error;
  const stale = (full.data ? full.error : null) ?? (activity.data ? activity.error : null);

  const name = profile ? `${profile.firstName} ${profile.lastName}` : 'Your profile';
  const go = (item: MenuItem) => router.push(item.needsProfile && !profile ? '/edit-profile' : item.href);

  return (
    <View style={[styles.flex, { backgroundColor: theme.background }]}>
      <Stack.Screen
        options={{
          // Fades to the sheet's white as it covers who they are, so the header and list read as one.
          headerStyle: { backgroundColor: mix(theme.background, theme.surface, fade / FADE_STEPS) },
          // Android puts a header's title at the left; the logo and name belong in the middle.
          headerTitleAlign: 'center',
          headerTitle: () => (
            <HeaderTitle name={name} logo={dark ? LOGO_DARK : LOGO} offset={offset} until={identityHeight} />
          ),
        }}
      />

      {/* Who they are: fixed, under the sheet. */}
      <Animated.View
        style={[styles.identity, { backgroundColor: theme.background }, identityStyle]}
        onLayout={(e) => setIdentityHeight(Math.round(e.nativeEvent.layout.height))}>
        <View
          style={[styles.ring, { borderColor: ringColor }]}
          onLayout={(e) => setPhotoTop(e.nativeEvent.layout.y)}>
          <ProfilePhoto
            photoUrl={profile?.photoUrl}
            firstName={profile?.firstName}
            lastName={profile?.lastName}
            fallback={signedInAs}
            size={PHOTO}
          />
        </View>
        <View style={styles.names}>
          <Text
            style={[styles.name, { color: theme.text }]}
            numberOfLines={1}
            // A long name shrinks to fit on iOS. Android's shrink-to-fit mismeasures the serif and
            // hides everything after the first word, so there a long name ends in "…" instead.
            adjustsFontSizeToFit={Platform.OS === 'ios'}
            minimumFontScale={0.7}>
            {name}
          </Text>
          {profile?.headline ? (
            <Text color="textSecondary" numberOfLines={2} style={styles.center}>
              {profile.headline}
            </Text>
          ) : null}
        </View>
        {profile ? (
          <View style={styles.chips}>
            <Chip
              dot={profile.openToWork ? theme.success : theme.textMuted}
              label={profile.openToWork ? 'Open to work' : 'Not looking'}
            />
            <Chip label={`${profile.suburb}, ${profile.state}`} />
            {verified.complete ? <Chip icon="shield" label={verified.label} /> : null}
          </View>
        ) : null}
      </Animated.View>

      <Animated.ScrollView
        ref={scrollRef}
        style={StyleSheet.absoluteFill}
        // Insets by hand: an automatic one would push the sheet away from who they are.
        contentInsetAdjustmentBehavior="never"
        scrollIndicatorInsets={{ bottom: tabBarSpace }}
        scrollEventThrottle={16}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={theme.brand}
            colors={[theme.brand]}
          />
        }>
        <View style={{ height: identityHeight }}>
          <Pressable
            onPress={() => router.push(profile ? '/profile/photo' : '/edit-profile')}
            accessibilityRole="button"
            accessibilityLabel="Change your profile photo"
            style={({ pressed }) => [styles.photoButton, { top: photoTop }, pressed && styles.photoPressed]}
          />
        </View>
        <View
          style={[
            styles.sheet,
            {
              backgroundColor: theme.surface,
              minHeight: windowHeight - identityHeight,
              // Clear of the tab bar, with room to spare: the last row is read above it, not through it.
              paddingBottom: tabBarSpace + Spacing.seven + OVERSCROLL,
              marginBottom: -OVERSCROLL,
              opacity: identityHeight ? 1 : 0,
              boxShadow: dark ? undefined : '0 -6px 24px rgba(28, 25, 23, 0.06)',
            },
          ]}>
          {/* On a salon's team: back to the salon side (D-20). */}
          {canUseSalon ? (
            <MenuGroup>
              <MenuRow
                icon="swap"
                title="Your salons"
                onPress={async () => {
                  await setMode('salon');
                  router.replace('/hiring');
                }}
              />
            </MenuGroup>
          ) : null}

          <StaleBanner message={stale} onRetry={onRefresh} />
          {profileFailed && full.error ? <ErrorView message={full.error} onRetry={onRefresh} /> : null}

          {profile ? <PushPrompt /> : null}
          {fullProfile ? (
            <StaleProfileCard full={fullProfile} onConfirmed={(fresh) => full.setData(() => fresh)} />
          ) : null}

          {profile ? (
            <View style={styles.statsBlock}>
              <View style={[styles.stats, { borderColor: theme.border }]}>
                <Stat
                  value={activity.data?.activeApplications}
                  label="Active"
                  onPress={() => router.push('/applications')}
                />
                <Stat
                  value={activity.data?.awaitingReply}
                  label="To reply"
                  divided
                  onPress={() => router.push('/inbox')}
                />
                <Stat value={activity.data?.profileViews} label="Salon views" divided />
                {/* Only once someone has opened it: a 0 here reads as a nudge they didn't ask for. */}
                {activity.data?.linkVisitors ? (
                  <Stat
                    value={activity.data.linkVisitors}
                    label="Link visits"
                    divided
                    onPress={() => router.push('/profile/sharing')}
                  />
                ) : null}
              </View>
              {!activity.data && activity.error ? (
                <ErrorBanner message="We couldn’t load these numbers. Pull down to try again." />
              ) : null}
            </View>
          ) : null}

          {level && strength ? (
            <View style={styles.strength}>
              <View style={styles.strengthLine}>
                <Text variant="overline" color="textMuted">
                  Profile strength
                </Text>
                <Text style={[styles.word, { color: theme[TONE[level.tone]] }]}>{level.word}</Text>
              </View>
              <Text variant="small" color="textSecondary">
                {strengthNote(strength.score, strength.todo.length)}
              </Text>
              {strength.todo.length ? (
                <View style={styles.tiles}>
                  {strength.todo.slice(0, 2).map((todo, i) => (
                    <UpNextTile key={todo.part} todo={todo} tone={i === 0 ? 'tileRose' : 'tileSage'} />
                  ))}
                </View>
              ) : null}
            </View>
          ) : null}

          {fullProfile ? (
            <View style={styles.actions}>
              <Pill title="View profile" onPress={() => router.push('/profile/view')} />
              <Pill
                title="Share"
                icon="share"
                filled
                onPress={() =>
                  shareUrl ? shareProfile(fullProfile, shareUrl) : router.push('/profile/sharing')
                }
              />
            </View>
          ) : profile ? null : !sidesOf(user).seeker ? (
            // Job seekers have a verified mobile (D-41): someone who signed in another way adds one first.
            <Card>
              <Text variant="subheading">Add your mobile to look for work</Text>
              <Text variant="small" color="textSecondary">
                Job seekers on Salon Staff have a verified Australian or NZ mobile. Add yours, then
                set up your profile.
              </Text>
              <Button title="Add your mobile" onPress={() => router.push('/profile/security')} />
            </Card>
          ) : (
            <Card>
              <Text variant="subheading">Complete your profile</Text>
              <Text variant="small" color="textSecondary">
                Add your name, location and roles to start applying.
              </Text>
              <Button title="Set up profile" onPress={() => router.push('/setup/name')} />
            </Card>
          )}

          {MENU.map((group) => (
            <View key={group.label}>
              <Text variant="overline" color="textMuted" style={styles.groupLabel}>
                {group.label}
              </Text>
              <MenuGroup>
                {group.items.map((item) => (
                  <MenuRow
                    key={item.title}
                    title={item.title}
                    value={status[item.title]}
                    todo={todoParts.has(item.href)}
                    onPress={() => go(item)}
                  />
                ))}
              </MenuGroup>
              {group.items.some((item) => todoParts.has(item.href)) ? (
                <View style={styles.legend}>
                  <View style={[styles.dot, { backgroundColor: theme.brand }]} />
                  <Text variant="caption" color="textMuted">
                    Something to add for a stronger profile
                  </Text>
                </View>
              ) : null}
            </View>
          ))}

          <MenuGroup>
            <MenuRow title="Sign out" chevron={false} onPress={confirmSignOut} />
          </MenuGroup>
        </View>
      </Animated.ScrollView>
    </View>
  );
}

/**
 * The logo, until the sheet covers who they are: then, following the scroll, it slides up and out
 * while their name slides up into its place (and back as they scroll down).
 */
function HeaderTitle({
  name,
  logo,
  offset,
  until,
}: {
  name: string;
  logo: ImageSourcePropType;
  offset: SharedValue<number>;
  until: number;
}) {
  const theme = useTheme();
  const range = titleRange(until);
  const logoStyle = useAnimatedStyle(() => ({
    opacity: interpolate(offset.value, range, [1, 0], Extrapolation.CLAMP),
    transform: [{ translateY: interpolate(offset.value, range, [0, -TITLE_TRAVEL], Extrapolation.CLAMP) }],
  }));
  const nameStyle = useAnimatedStyle(() => ({
    opacity: interpolate(offset.value, range, [0, 1], Extrapolation.CLAMP),
    transform: [{ translateY: interpolate(offset.value, range, [TITLE_TRAVEL, 0], Extrapolation.CLAMP) }],
  }));
  return (
    <View style={styles.title}>
      <Animated.Image
        source={logo}
        style={[styles.logo, logoStyle]}
        resizeMode="contain"
        accessibilityLabel="Salon Staff"
      />
      <Animated.Text
        style={[styles.headerName, { color: theme.text }, nameStyle]}
        numberOfLines={1}>
        {name}
      </Animated.Text>
    </View>
  );
}

function Chip({ label, dot, icon }: { label: string; dot?: string; icon?: IconName }) {
  const theme = useTheme();
  return (
    <View style={[styles.chip, { backgroundColor: theme.surface, borderColor: theme.border }]}>
      {dot ? <View style={[styles.dot, { backgroundColor: dot }]} /> : null}
      {icon ? <Icon name={icon} size={14} color={theme.success} /> : null}
      <Text variant="small">{label}</Text>
    </View>
  );
}

/** One of the three numbers under their name (D-43). Blank until it loads. */
function Stat({
  value,
  label,
  divided,
  onPress,
}: {
  value: number | undefined;
  label: string;
  divided?: boolean;
  onPress?: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={`${value ?? ''} ${label}`}
      style={({ pressed }) => [
        styles.stat,
        divided && { borderLeftWidth: StyleSheet.hairlineWidth, borderColor: theme.border },
        pressed && styles.pressed,
      ]}>
      <Text style={[styles.statValue, { color: theme.text }]}>{value ?? ' '}</Text>
      <Text variant="small" color="textSecondary" numberOfLines={1} style={styles.statLabel}>
        {label}
      </Text>
    </Pressable>
  );
}

function Pill({
  title,
  icon,
  filled,
  onPress,
}: {
  title: string;
  icon?: IconName;
  filled?: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  const fg = filled ? theme.background : theme.text;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.pill,
        filled ? { backgroundColor: theme.text } : { borderWidth: 1, borderColor: theme.text },
        pressed && styles.pressed,
      ]}>
      {icon ? <Icon name={icon} size={16} color={fg} /> : null}
      <Text variant="bodyStrong" style={{ color: fg }}>
        {title}
      </Text>
    </Pressable>
  );
}

/** Rows in a box with a hairline border, a divider between each. */
function MenuGroup({ children }: { children: ReactNode }) {
  const theme = useTheme();
  const rows = Children.toArray(children);
  return (
    <View style={[styles.group, { borderColor: theme.border }]}>
      {rows.map((row, i) => (
        <Fragment key={i}>
          {i > 0 ? <View style={[styles.divider, { backgroundColor: theme.border }]} /> : null}
          {row}
        </Fragment>
      ))}
    </View>
  );
}

function MenuRow({
  title,
  value,
  icon,
  todo,
  chevron = true,
  onPress,
}: {
  title: string;
  /** What's there now, in a word or two ("12 photos", "Public"). */
  value?: string;
  icon?: IconName;
  /** Something here would make their profile stronger. */
  todo?: boolean;
  chevron?: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={[title, value, todo ? 'something to add' : null].filter(Boolean).join(', ')}
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: theme.surfaceMuted }]}>
      {icon ? <Icon name={icon} size={20} color={theme.brand} /> : null}
      <Text style={styles.flex}>{title}</Text>
      {value ? (
        <Text variant="small" color="textSecondary" numberOfLines={1} style={styles.value}>
          {value}
        </Text>
      ) : null}
      {todo ? <View style={[styles.dot, { backgroundColor: theme.brand }]} /> : null}
      {chevron ? <Icon name="chevronRight" size={14} color={theme.textMuted} /> : null}
    </Pressable>
  );
}

type MenuItem = {
  href: Href;
  title: string;
  /** Opens profile setup instead until there's a profile. */
  needsProfile?: true;
};

/** The same sections as the website's account pages, and the app's Settings. */
const MENU: { label: string; items: MenuItem[] }[] = [
  {
    label: 'Your profile',
    items: [
      { href: '/edit-profile', title: 'Basics' },
      { href: '/profile/photo', title: 'Profile photo', needsProfile: true },
      { href: '/profile/skills', title: 'Skills', needsProfile: true },
      { href: '/profile/availability', title: 'Availability and pay', needsProfile: true },
      { href: '/profile/portfolio', title: 'Portfolio', needsProfile: true },
      { href: '/profile/experience', title: 'Experience and qualifications', needsProfile: true },
      { href: '/profile/endorsements', title: 'Endorsements', needsProfile: true },
      { href: '/verification', title: 'Verification' },
    ],
  },
  {
    label: 'Account',
    items: [
      { href: '/profile/sharing', title: 'Visibility and sharing', needsProfile: true },
      { href: '/profile/contact', title: 'How salons contact you', needsProfile: true },
      { href: '/profile/security', title: 'Sign-in and security' },
      { href: '/settings', title: 'Settings' },
    ],
  },
];

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** What each menu row holds now, by the row's title: a word or two, from the profile already loaded. */
function statusOf(full: MyProfile, verification: string): Record<string, string | undefined> {
  const p = full.profile;
  const days = p.availableDays.length;
  return {
    Basics: `${p.suburb}, ${p.state}`,
    'Profile photo': p.photoUrl ? 'Added' : 'None yet',
    Skills: p.specialties.length ? `${p.specialties.length} added` : 'None yet',
    'Availability and pay': days ? count(days, 'day', 'days') : 'Not set',
    Portfolio: full.portfolio.length ? count(full.portfolio.length, 'photo', 'photos') : 'None yet',
    'Experience and qualifications': full.experience.length
      ? count(full.experience.length, 'role', 'roles')
      : 'None yet',
    Endorsements: full.endorsements.length ? `${full.endorsements.length} shown` : 'None shown',
    Verification: verification,
    'Visibility and sharing': labelFor(PROFILE_VISIBILITY, full.settings.visibility),
    'How salons contact you': labelFor(CONTACT_BY, full.settings.contactBy),
  };
}

/** From when the sheet nears the header to when it reaches it: the name slides in, the header fades. */
function titleRange(identityHeight: number) {
  'worklet';
  return [identityHeight - 90, identityHeight - 20];
}

/** The header's colour changes in this many steps (a native header can't be animated smoothly). */
const FADE_STEPS = 10;

/** `#rrggbb` colours `from` and `to`, mixed: 0 is all `from`, 1 all `to`. */
function mix(from: string, to: string, amount: number) {
  const channel = (hex: string, i: number) => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);
  const parts = [0, 1, 2].map((i) =>
    Math.round(channel(from, i) + (channel(to, i) - channel(from, i)) * amount)
      .toString(16)
      .padStart(2, '0'),
  );
  return `#${parts.join('')}`;
}

const PHOTO = 116;
/** How far the logo and name slide in the header. */
const TITLE_TRAVEL = 28;
/** White carried on below the sheet, so pulling past the end never shows the background. */
const OVERSCROLL = 1000;

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { textAlign: 'center' },
  // The logo and the name share the title's place; it clips them as they slide.
  title: { width: 220, height: 34, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  logo: { position: 'absolute', height: 30, width: 19 },
  headerName: { position: 'absolute', fontFamily: DisplayFont.regular, fontSize: 22, maxWidth: 220 },
  identity: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    alignItems: 'center',
    gap: Spacing.three,
    paddingHorizontal: Spacing.five,
    paddingTop: Spacing.two,
    paddingBottom: Spacing.seven,
  },
  ring: { padding: 5, borderWidth: 3, borderRadius: (PHOTO + 16) / 2 },
  names: { alignItems: 'center', gap: Spacing.one, alignSelf: 'stretch' },
  // Centred text too: Android gives a one-line, shrink-to-fit Text the full width.
  name: { fontFamily: DisplayFont.regular, fontSize: 40, lineHeight: 46, letterSpacing: -0.5, textAlign: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: Spacing.two },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 30,
    paddingHorizontal: Spacing.three,
    borderRadius: 15,
    borderWidth: StyleSheet.hairlineWidth,
  },
  dot: { width: 7, height: 7, borderRadius: 4 },
  sheet: {
    marginTop: -Spacing.five,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: Spacing.five,
    paddingTop: Spacing.five,
    paddingBottom: Spacing.seven,
    gap: Spacing.five + Spacing.one,
  },
  stats: {
    flexDirection: 'row',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingVertical: Spacing.four,
  },
  statsBlock: { gap: Spacing.two },
  stat: { flex: 1, alignItems: 'center', paddingHorizontal: Spacing.one },
  statLabel: { textAlign: 'center' },
  statValue: { fontFamily: DisplayFont.regular, fontSize: 32, lineHeight: 38 },
  strength: { gap: Spacing.three + 2 },
  strengthLine: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  // The italic leans out of its box (the J of "Just started" swings left and below the line):
  // room on both sides and underneath so iOS doesn't clip it.
  word: {
    fontFamily: DisplayFont.italic,
    fontSize: 30,
    lineHeight: 40,
    paddingLeft: Spacing.three,
    paddingRight: Spacing.one,
  },
  tiles: { flexDirection: 'row', gap: Spacing.three },
  actions: { flexDirection: 'row', gap: Spacing.three },
  pill: {
    flex: 1,
    height: 50,
    borderRadius: 25,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.two,
  },
  groupLabel: { paddingHorizontal: Spacing.one, paddingBottom: Spacing.two + 2 },
  group: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: Radius.lg,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    minHeight: 52,
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.two,
  },
  // Short enough to leave the title its room.
  value: { maxWidth: '45%', textAlign: 'right' },
  legend: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingHorizontal: Spacing.one,
    paddingTop: Spacing.two,
  },
  divider: { height: StyleSheet.hairlineWidth },
  photoButton: {
    position: 'absolute',
    alignSelf: 'center',
    width: PHOTO + 16,
    height: PHOTO + 16,
    borderRadius: (PHOTO + 16) / 2,
  },
  photoPressed: { backgroundColor: 'rgba(0, 0, 0, 0.08)' },
  pressed: { opacity: 0.7 },
});
