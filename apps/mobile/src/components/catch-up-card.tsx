import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { Icon } from '@/components/icon';
import { Text } from '@/components/text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { CatchUp } from '@/lib/api';
import { timeAgoInline } from '@/lib/format';

/**
 * A catch-up of the conversation written with AI (D-30), in the thread after the last message it
 * covers, as a note from the AI assistant. The salon's whole team sees it; the job seeker never
 * does. Tapping its title folds it to one line for you only (`onToggle`); Delete removes it for
 * the team. While one is being written (`catchUp` null), it says so.
 */
export function CatchUpCard({
  catchUp,
  onToggle,
  onDelete,
}: {
  catchUp: CatchUp | null;
  onToggle?: () => void;
  onDelete?: () => void;
}) {
  const theme = useTheme();
  const open = catchUp ? !catchUp.hidden : true;
  const byline = catchUp
    ? `${catchUp.askedBy ? `Asked by ${catchUp.askedBy.split(' ')[0]}, ` : ''}${timeAgoInline(catchUp.createdAt)}`
    : null;
  return (
    <View
      accessibilityLiveRegion="polite"
      style={[styles.card, { backgroundColor: theme.surfaceMuted, borderColor: theme.border }]}>
      <View style={styles.title}>
        <Pressable
          onPress={onToggle}
          disabled={!catchUp || !onToggle}
          hitSlop={6}
          accessibilityRole="button"
          accessibilityState={{ expanded: open }}
          accessibilityLabel={open ? 'Fold the AI catch-up away' : 'Show the AI catch-up'}
          style={styles.toggle}>
          <Icon name="sparkles" size={16} color={theme.brand} />
          <View style={styles.flex}>
            <Text variant="smallStrong" numberOfLines={1}>
              {catchUp ? 'AI catch-up' : 'Catching you up…'}
            </Text>
            {byline ? (
              <Text variant="caption" color="textMuted" numberOfLines={1}>
                {byline}
              </Text>
            ) : null}
          </View>
          {catchUp ? (
            <Icon name={open ? 'chevronDown' : 'chevronRight'} size={14} color={theme.textMuted} />
          ) : null}
        </Pressable>
        {catchUp ? (
          onDelete ? (
            <Pressable
              onPress={onDelete}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel="Delete the AI catch-up">
              <Icon name="trash" size={15} color={theme.textMuted} />
            </Pressable>
          ) : null
        ) : (
          <ActivityIndicator size="small" color={theme.textMuted} />
        )}
      </View>
      {catchUp && open ? (
        <>
          <Text variant="small">{catchUp.summary}</Text>
          {catchUp.points.map((point) => (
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
            Only your salon&apos;s team sees this, not the job seeker. AI can get things wrong: check
            the messages before you rely on it.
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
    borderStyle: 'dashed',
  },
  title: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  toggle: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  point: { flexDirection: 'row', gap: Spacing.two, paddingLeft: Spacing.one },
});
