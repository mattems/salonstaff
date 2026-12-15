import { useRouter } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Icon, type IconName } from '@/components/icon';
import { Text } from '@/components/text';
import { Radius, Spacing, type ThemeColor } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/**
 * After "Get started": what brings them, as two soft tiles with no heading (the style guide's rose
 * and pale teal). Each kind of account has its own way in (D-61): job seekers sign up with their
 * mobile; salons with an email code, Google or Apple, then find and claim their salon, or add it.
 * "Already have an account?" opens the job seeker's sign-in, which links to the salon's.
 */
export default function WhoScreen() {
  const router = useRouter();
  const theme = useTheme();

  return (
    <SafeAreaView style={[styles.flex, { backgroundColor: theme.background }]} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.choices}>
          <Choice
            tone="tileRose"
            icon="scissors"
            title="Looking for work"
            body="Find salon jobs near you and apply in a tap."
            onPress={() => router.push({ pathname: '/sign-in', params: { intent: 'signup' } })}
          />
          <Choice
            tone="tileTeal"
            icon="store"
            title="Hiring for a salon"
            body="Post jobs and meet stylists, barbers and therapists."
            onPress={() => router.push({ pathname: '/for-salons', params: { intent: 'signup' } })}
          />
        </View>
      </ScrollView>

      <Pressable
        onPress={() => router.push('/sign-in')}
        hitSlop={8}
        accessibilityRole="button"
        style={styles.signIn}>
        <Text variant="small" color="textSecondary">
          Already have an account?{' '}
          <Text variant="smallStrong" color="brand">
            Sign in
          </Text>
        </Text>
      </Pressable>
    </SafeAreaView>
  );
}

function Choice({
  tone,
  icon,
  title,
  body,
  onPress,
}: {
  tone: ThemeColor;
  icon: IconName;
  title: string;
  body: string;
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityHint={body}
      style={({ pressed }) => [styles.choice, { backgroundColor: theme[tone], opacity: pressed ? 0.75 : 1 }]}>
      <Icon name={icon} size={26} color={theme.text} />
      <View style={styles.words}>
        <Text style={styles.choiceTitle}>{title}</Text>
        <Text variant="small" color="textSecondary">
          {body}
        </Text>
      </View>
      <View style={[styles.go, { backgroundColor: theme.text }]}>
        <Icon name="arrowRight" size={15} color={theme.background} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { padding: Spacing.five, paddingTop: Spacing.four },
  choices: { gap: Spacing.three },
  choice: {
    minHeight: 172,
    padding: Spacing.five - Spacing.one,
    borderRadius: Radius.lg + 4,
    justifyContent: 'space-between',
    gap: Spacing.five,
  },
  // Room on the right for the arrow.
  words: { gap: Spacing.one, paddingRight: 52 },
  choiceTitle: { fontSize: 19, lineHeight: 24, fontWeight: '600' },
  go: {
    position: 'absolute',
    right: 18,
    bottom: 18,
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  signIn: { alignSelf: 'center', paddingVertical: Spacing.four },
});
