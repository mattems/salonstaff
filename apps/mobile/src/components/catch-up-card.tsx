import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { Icon } from '@/components/icon';
import { Text } from '@/components/text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { ConversationSummary } from '@/lib/api';

/**
 * The salon's catch-up of a conversation, written with AI, in the thread below the message that
 * was newest when they asked. Only they see it, and it's gone when they leave: it isn't saved or
 * sent to the job seeker. While it's being written (`summary` null), it says so. Tapping its title
 * folds it away to one line and back; Delete takes it out of the thread.
 */
export function CatchUpCard({
  summary,
  onDelete,
}: {
  summary: ConversationSummary | null;
  onDelete: () => void;
}) {
  const theme = useTheme();
  const [open, setOpen] = useState(true);
  return (
    <View
      accessibilityLiveRegion="polite"
      style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
      <View style={styles.title}>
        <Pressable
          onPress={() => setOpen((now) => !now)}
          disabled={!summary}
          hitSlop={6}
          accessibilityRole="button"
          accessibilityState={{ expanded: open }}
          accessibilityLabel={open ? 'Fold the catch-up away' : 'Show the catch-up'}
          style={styles.toggle}>
          <Icon name="sparkles" size={16} color={theme.brand} />
          <Text variant="smallStrong" style={styles.flex} numberOfLines={1}>
            {summary ? 'Catch-up by AI' : 'Catching you up…'}
          </Text>
          {summary ? (
            <Icon name={open ? 'chevronDown' : 'chevronRight'} size={14} color={theme.textMuted} />
          ) : null}
        </Pressable>
        {summary ? (
          <Pressable
            onPress={onDelete}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel="Delete the catch-up">
            <Icon name="trash" size={15} color={theme.textMuted} />
          </Pressable>
        ) : (
          <ActivityIndicator size="small" color={theme.textMuted} />
        )}
      </View>
      {summary && open ? (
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
  title: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  toggle: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  point: { flexDirection: 'row', gap: Spacing.two, paddingLeft: Spacing.one },
});
