import { verificationScoreParts } from '@salonstaff/shared';
import { StyleSheet, View } from 'react-native';

import { Icon } from '@/components/icon';
import { ProgressBar } from '@/components/progress-bar';
import { Text } from '@/components/text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { Verification } from '@/lib/api';

/**
 * The verification score and what it's made of (D-52): the score out of 100, then each check with
 * its points, ticked once passed. The job seeker sees it on Verification, salons on their profile
 * and application. While the ID check isn't offered (D-29) its row says "Soon", so the points
 * still add up to 100.
 */
export function VerificationScore({
  verification: v,
  idCheckOffered,
}: {
  verification: Pick<
    Verification,
    'score' | 'mobile' | 'email' | 'identity' | 'rightToWork' | 'qualification'
  >;
  idCheckOffered: boolean;
}) {
  const theme = useTheme();
  const parts = verificationScoreParts(v);
  return (
    <View style={styles.wrap}>
      <View style={styles.top}>
        <Text variant="subheading" style={styles.flex}>
          Verification score
        </Text>
        <Text variant="heading" accessibilityLabel={`${v.score} out of 100`}>
          {v.score}
          <Text variant="small" color="textMuted">
            /100
          </Text>
        </Text>
      </View>
      {/* Red to green across the bar: how far it reaches shows in its colour. */}
      <ProgressBar
        value={v.score / 100}
        gradient={[theme.danger, theme.warning, theme.success]}
        style={styles.bar}
      />
      <View style={styles.list}>
        {parts.map((part) => {
          const soon = part.part === 'identity' && !idCheckOffered && !part.passed;
          return (
            <View
              key={part.part}
              style={styles.row}
              accessible
              accessibilityLabel={`${part.label}, ${part.points} points, ${
                part.passed ? 'verified' : soon ? 'coming soon' : 'not verified yet'
              }`}>
              <Icon
                name={part.passed ? 'done' : 'circle'}
                size={18}
                color={part.passed ? theme.success : theme.textMuted}
              />
              <Text
                variant={part.passed ? 'smallStrong' : 'small'}
                color={part.passed ? 'text' : 'textSecondary'}
                style={styles.flex}>
                {part.label}
              </Text>
              {soon ? (
                <Text variant="caption" color="textMuted">
                  Soon
                </Text>
              ) : null}
              <Text
                variant="smallStrong"
                color={part.passed ? 'success' : 'textMuted'}
                style={styles.points}>
                +{part.points}
              </Text>
            </View>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  wrap: { gap: Spacing.three },
  top: { flexDirection: 'row', alignItems: 'baseline', gap: Spacing.three },
  // Thicker than other bars, so its colour reads.
  bar: { height: 6 },
  list: { gap: Spacing.two },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  points: { minWidth: 32, textAlign: 'right', fontVariant: ['tabular-nums'] },
});
