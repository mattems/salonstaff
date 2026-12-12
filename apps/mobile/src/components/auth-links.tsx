/** The quiet links on the sign-in screens (D-24, D-61), shared by the job seeker's and the salon's. */
import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components/text';
import { openSitePage } from '@/lib/site-page';

/**
 * A line with a link in it ("New to Salon Staff? Create an account"). The whole line is the link,
 * so VoiceOver and TalkBack reach it and it's a full-height target.
 */
export function LinkLine({
  lead,
  link,
  onPress,
}: {
  lead?: string;
  link: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      hitSlop={8}
      accessibilityRole="link"
      style={({ pressed }) => [styles.linkLine, pressed && styles.pressed]}>
      <Text variant="small" color="textSecondary" style={styles.center}>
        {lead ? `${lead} ` : null}
        <Text variant="smallStrong" color="brand">
          {link}
        </Text>
      </Text>
    </Pressable>
  );
}

/** "By continuing you agree to our Terms of use and Privacy policy", each a link of its own. */
export function TermsLine() {
  return (
    <View style={styles.terms}>
      <Text variant="caption" color="textMuted">
        By continuing you agree to our{' '}
      </Text>
      <TermsLink title="Terms of use" page="/terms" />
      <Text variant="caption" color="textMuted">
        {' '}
        and{' '}
      </Text>
      <TermsLink title="Privacy policy" page="/privacy" />
    </View>
  );
}

/** Its own element rather than text inside the sentence, so screen readers can open it. */
function TermsLink({ title, page }: { title: string; page: '/terms' | '/privacy' }) {
  return (
    <Pressable
      onPress={() => openSitePage(page)}
      hitSlop={{ top: 14, bottom: 14, left: 4, right: 4 }}
      accessibilityRole="link"
      style={({ pressed }) => pressed && styles.pressed}>
      <Text variant="caption" color="brand">
        {title}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  center: { textAlign: 'center' },
  linkLine: { alignSelf: 'center', justifyContent: 'center', minHeight: 32 },
  pressed: { opacity: 0.6 },
  terms: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
