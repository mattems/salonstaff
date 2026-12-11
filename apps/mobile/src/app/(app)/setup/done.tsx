import { strengthLevel } from '@salonstaff/shared';
import { type Href, useRouter } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { ProfilePhoto } from '@/components/profile-photo';
import { TONE, UpNextTile } from '@/components/profile-strength';
import { Text } from '@/components/text';
import { DisplayFont, Radius, Spacing } from '@/constants/theme';
import { useMyProfile } from '@/hooks/use-my-profile';
import { useIsDark, useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth';
import { strengthOfMyProfile } from '@/lib/profile-strength';

const PHOTO = 116;

/**
 * The end of setting up (D-24): they're in, with their photo in a ring the colour of their profile
 * strength, the strength word and the two most valuable things to add, as on the Profile tab (D-43).
 * The push is to finish it ("Finish my profile" opens Profile); jobs can wait. A tile opens Profile
 * too, then that part of it. Someone who just said "Not now" to a photo isn't asked for one again
 * straight away: it goes to the end of the list. It also says they're shown as open to work (setup
 * turns that on without a step of its own) and where to change it.
 */
export default function SetupDoneScreen() {
  const theme = useTheme();
  const dark = useIsDark();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { data } = useMyProfile();
  const { user } = useAuth();
  const strength = data ? strengthOfMyProfile(data, !!user?.features.idCheck) : null;
  const level = strength ? strengthLevel(strength.score) : null;
  const tone = level ? theme[TONE[level.tone]] : theme.border;
  // No photo here means they skipped the photo step a moment ago.
  const todo = strength
    ? [...strength.todo].sort((a, b) => Number(a.part === 'photo') - Number(b.part === 'photo'))
    : [];

  function finish(href?: Href) {
    router.dismissTo('/profile');
    if (href) router.push(href);
  }

  return (
    <View style={[styles.screen, { backgroundColor: theme.background }]}>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingTop: insets.top + Spacing.six }]}
        showsVerticalScrollIndicator={false}>
        <View style={styles.identity}>
          <View style={[styles.ring, { borderColor: tone }]}>
            <ProfilePhoto
              photoUrl={data?.profile.photoUrl}
              firstName={data?.profile.firstName}
              lastName={data?.profile.lastName}
              size={PHOTO}
            />
          </View>
          <Text variant="hero" accessibilityRole="header" style={styles.center}>
            {data ? `You’re in, ${data.profile.firstName}` : 'You’re in'}
          </Text>
          <Text color="textSecondary" style={styles.center}>
            Finish your profile so salons can see what you do when you apply.
          </Text>
        </View>

        {strength && level ? (
          <View style={[styles.card, { backgroundColor: theme.surface }, !dark && styles.lift]}>
            <View style={styles.strength}>
              <Text variant="overline" color="textMuted">
                Profile strength
              </Text>
              <Text style={[styles.word, { color: tone }]}>{level.word}</Text>
            </View>
            {todo.length > 0 ? (
              <View style={styles.tiles}>
                {todo.slice(0, 2).map((item, i) => (
                  <UpNextTile
                    key={item.part}
                    todo={item}
                    tone={i === 0 ? 'tileRose' : 'tileSage'}
                    onPress={() => finish(item.href)}
                  />
                ))}
              </View>
            ) : null}
          </View>
        ) : null}

        {data?.profile.openToWork ? (
          <Text variant="small" color="textSecondary" style={styles.center}>
            Salons see you as open to work. You can change that in Basics, on your Profile tab.
          </Text>
        ) : null}
      </ScrollView>

      <View style={[styles.actions, { paddingBottom: Math.max(insets.bottom, Spacing.four) }]}>
        <Button title="Finish my profile" onPress={() => finish()} />
        <Button title="Look at jobs" variant="ghost" onPress={() => router.dismissTo('/')} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingHorizontal: Spacing.five, paddingBottom: Spacing.five, gap: Spacing.six - Spacing.one },
  identity: { alignItems: 'center', gap: Spacing.four + 2 },
  ring: { padding: 5, borderWidth: 3, borderRadius: (PHOTO + 16) / 2 },
  center: { textAlign: 'center' },
  card: {
    padding: Spacing.five - Spacing.one,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderBottomLeftRadius: Radius.lg + 4,
    borderBottomRightRadius: Radius.lg + 4,
    gap: Spacing.four,
  },
  // The style guide's sheet shadow; none in dark.
  lift: { boxShadow: '0 -6px 24px rgba(28, 25, 23, 0.06)' },
  strength: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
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
  actions: { paddingHorizontal: Spacing.five, paddingTop: Spacing.three, gap: Spacing.one },
});
