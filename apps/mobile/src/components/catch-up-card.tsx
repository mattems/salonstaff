import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { Icon } from '@/components/icon';
import { Text } from '@/components/text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { ConversationSummary } from '@/lib/api';

/**
 * The salon's catch-up of a conversation, written with AI, in the thread below the message that
 * was newest when they asked. Only they see it, and it's gone when they leave: it isn't saved or
 * sent to the job seeker. While it's being written (`summary` null), it says so.
 */
export function CatchUpCard({
  summary,
  onClose,
}: {
  summary: ConversationSummary | null;
  onClose: () => void;
}) {
  const theme = useTheme();
  return (
    <View
      accessibilityLiveRegion="polite"
      style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
      <View style={styles.title}>
        <Icon name="sparkles" size={16} color={theme.brand} />
        <Text variant="smallStrong" style={styles.flex}>
          {summary ? 'Catch-up by AI' : 'Catching you up…'}
        </Text>
        {summary ? (
          <Pressable
            onPress={onClose}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel="Close the catch-up">
            <Icon name="close" size={14} color={theme.textMuted} />
          </Pressable>
        ) : (
          <ActivityIndicator size="small" color={theme.textMuted} />
        )}
      </View>
      {summary ? (
        <>
          <Text variant="small">{summary.summary}</Text>
          {summary.points.map((point) => (
            <View key={point} style={styles.point}>
              <Text variant="small" color="textSecondary">
                •
              </Text>
              <Text variant="small" style={styles.flex}>
                {point}
              </Text>
            </View>
          ))}
          <Text variant="caption" color="textMuted">
            Only you can see this. AI can get things wrong: check the messages before you rely on it.
          </Text>
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  card: {
    marginTop: Spacing.three,
    padding: Spacing.three,
    gap: Spacing.two,
    borderRadius: Radius.md,
    borderWidth: StyleSheet.hairlineWidth * 2,
  },
  title: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  point: { flexDirection: 'row', gap: Spacing.two, paddingLeft: Spacing.one },
});
