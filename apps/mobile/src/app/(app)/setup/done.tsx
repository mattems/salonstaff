import { strengthLevel } from '@salonstaff/shared';
import { type Href, useRouter } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { Icon } from '@/components/icon';
import { StrengthBar } from '@/components/profile-strength';
import { Text } from '@/components/text';
import { Spacing } from '@/constants/theme';
import { useMyProfile } from '@/hooks/use-my-profile';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth';
import { strengthOfMyProfile } from '@/lib/profile-strength';

/**
 * The end of setting up (D-24): they're in, and how complete their profile is. The push is to
 * finish it ("Finish my profile" opens Profile, with what to add next); jobs can wait. A to-do opens
 * Profile too, then that part of it.
 */
export default function SetupDoneScreen() {
  const theme = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { data } = useMyProfile();
  const { user } = useAuth();
  const strength = data ? strengthOfMyProfile(data, !!user?.features.idCheck) : null;

  function finish(href?: Href) {
    router.dismissTo('/profile');
    if (href) router.push(href);
  }

  return (
    <View
      style={[
        styles.screen,
        {
          backgroundColor: theme.background,
          paddingTop: insets.top + Spacing.seven,
          paddingBottom: Math.max(insets.bottom, Spacing.four),
        },
      ]}>
      <View style={styles.body}>
        <View style={[styles.badge, { backgroundColor: theme.successSoft }]}>
          <Icon name="done" size={36} color={theme.success} />
        </View>
        <Text variant="title" accessibilityRole="header">
          {data ? `You’re in, ${data.profile.firstName}` : 'You’re in'}
        </Text>
        {strength ? (
          <>
            <Text color="textSecondary">
              Profile strength: {strengthLevel(strength.score).word}. Finish it so you’re ready when
              salons near you start hiring.
            </Text>
            <StrengthBar score={strength.score} />
            <View>
              {strength.todo.slice(0, 3).map((t) => (
                <Pressable
                  key={t.part}
                  onPress={() => finish(t.href)}
                  accessibilityRole="button"
                  style={({ pressed }) => [styles.row, pressed && { opacity: 0.6 }]}>
                  <Icon name={t.icon} size={18} color={theme.brand} />
                  <Text style={styles.flex}>{t.action}</Text>
                  <Text variant="smallStrong" color="textMuted">
                    +{t.points}%
                  </Text>
                  <Icon name="chevronRight" size={12} color={theme.textMuted} />
                </Pressable>
              ))}
            </View>
          </>
        ) : null}
      </View>

      <View style={styles.actions}>
        <Button title="Finish my profile" onPress={() => finish()} />
        <Button title="Look at jobs" variant="ghost" onPress={() => router.dismissTo('/')} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  screen: { flex: 1, paddingHorizontal: Spacing.five },
  body: { flex: 1, gap: Spacing.four },
  badge: { width: 72, height: 72, borderRadius: 36, alignItems: 'center', justifyContent: 'center' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    paddingVertical: Spacing.three,
  },
  actions: { gap: Spacing.two },
});
