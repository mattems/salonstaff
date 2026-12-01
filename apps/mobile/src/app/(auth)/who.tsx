import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Icon, type IconName } from '@/components/icon';
import { Text } from '@/components/text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/**
 * After "Get started": who they are. Job seekers go on to sign up with their mobile; salons are told
 * hiring is set up on the website, and can sign in if they're already on a salon's team. Signing in
 * doesn't ask this: the account already knows which side it's on.
 */
export default function WhoScreen() {
  const router = useRouter();
  const theme = useTheme();

  return (
    <SafeAreaView style={[styles.flex, { backgroundColor: theme.background }]} edges={['bottom']}>
      <View style={styles.content}>
        <Text variant="title" accessibilityRole="header" style={styles.intro}>
          What brings you to Salon Staff?
        </Text>

        <Choice
          icon="scissors"
          title="I’m looking for work"
          onPress={() => router.push({ pathname: '/sign-in', params: { intent: 'signup' } })}
        />
        <Choice
          icon="store"
          title="I’m hiring for a salon"
          onPress={() => router.push('/for-salons')}
        />
      </View>
    </SafeAreaView>
  );
}

function Choice({ icon, title, onPress }: { icon: IconName; title: string; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={title}
      style={({ pressed }) => [
        styles.choice,
        { backgroundColor: theme.surface, borderColor: theme.border, opacity: pressed ? 0.75 : 1 },
      ]}>
      <View style={[styles.badge, { backgroundColor: theme.brandSoft }]}>
        <Icon name={icon} size={24} color={theme.brand} />
      </View>
      <Text variant="subheading" style={styles.flex}>
        {title}
      </Text>
      <Icon name="chevronRight" size={16} color={theme.textMuted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { flex: 1, padding: Spacing.five, gap: Spacing.four },
  intro: { marginBottom: Spacing.three },
  choice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.four,
    padding: Spacing.five,
    borderRadius: Radius.lg,
    borderWidth: 1,
  },
  badge: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
});
