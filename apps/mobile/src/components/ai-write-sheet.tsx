import { BottomSheet } from '@expo/ui/community/bottom-sheet';
import { ABOUT_STYLES, type AboutStyle, CONTACT_LIMITS } from '@salonstaff/shared';
import { useRef } from 'react';
import { Platform, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { Icon, type IconName } from '@/components/icon';
import { ListRow } from '@/components/list-row';
import { RadioList } from '@/components/radio-list';
import { Text } from '@/components/text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { ProfileTodo } from '@/lib/profile-strength';

/** "Thu 9 Dec, 3:15 pm": when they can have the next draft. */
export function draftTime(iso: string) {
  return new Date(iso).toLocaleString('en-AU', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  });
}

type AiWriteSheetProps = {
  visible: boolean;
  style: AboutStyle;
  onStyle: (style: AboutStyle) => void;
  /** What their profile still needs before AI can write from it: empty when it's ready. */
  todo: ProfileTodo[];
  /** Goes to the screen for one of `todo`. */
  onTodo: (item: ProfileTodo) => void;
  /** They have a headline or about now, which a draft replaces. */
  replaces: boolean;
  /** When they can have the next draft: undefined while checking, null if now. */
  availableAt: string | null | undefined;
  writing: boolean;
  error: string | null;
  onWrite: () => void;
  onClose: () => void;
};

/**
 * "Write with AI" for the headline and about (D-26), in the platform's own bottom sheet: what
 * happens (what's read from the profile, that it goes to Anthropic, that it replaces both fields
 * and saves nothing, once every 24 hours), a choice of style, and the button that writes it. Until
 * the profile is complete, what's still to add instead, each a way to the screen that adds it.
 */
export function AiWriteSheet({
  visible,
  todo,
  onTodo,
  style,
  onStyle,
  replaces,
  availableAt,
  writing,
  error,
  onWrite,
  onClose,
}: AiWriteSheetProps) {
  const theme = useTheme();
  const { height } = useWindowDimensions();
  const sheet = useRef<BottomSheet>(null);
  const hours = CONTACT_LIMITS.aboutDraftEveryHours;
  // The API gives a time only while it's still to come.
  const waiting = typeof availableAt === 'string';

  const points: { icon: IconName; text: string }[] = [
    {
      icon: 'profile',
      text: 'It reads your roles, experience, skills, qualifications and what your referees wrote. Never your last name, contact details, pay or work rights.',
    },
    {
      icon: 'sparkles',
      text: 'Those details go to Anthropic, whose Claude AI writes the draft. We ask you first.',
    },
    {
      icon: 'edit',
      text: `${replaces ? 'It replaces your headline and about.' : 'It fills in your headline and about.'} Check it and change anything: nothing is saved until you save.`,
    },
    {
      icon: 'time',
      text: `Once every ${hours} hours, so choose a style you like.`,
    },
  ];

  return (
    <BottomSheet
      ref={sheet}
      index={visible ? 0 : -1}
      enablePanDownToClose={!writing}
      onClose={onClose}
      // iOS keeps the system sheet background (glass on iOS 26); Android takes the app's surface.
      backgroundStyle={Platform.OS === 'android' ? { backgroundColor: theme.surface } : undefined}>
      <ScrollView style={{ maxHeight: height * 0.85 }} contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <Text variant="heading">Write with AI</Text>
          <Text variant="small" color="textSecondary">
            {todo.length
              ? 'AI writes your headline and about from what’s on your profile, so finish these first.'
              : 'AI writes your headline and about from what’s on your profile.'}
          </Text>
        </View>

        {todo.length ? (
          <View style={styles.styles}>
            <Text variant="overline" color="textMuted">
              Still to add
            </Text>
            <Card style={styles.list}>
              {todo.map((item, i) => (
                <View key={item.part}>
                  {i > 0 ? <View style={[styles.divider, { backgroundColor: theme.border }]} /> : null}
                  <ListRow icon={item.icon} title={item.action} onPress={() => onTodo(item)} />
                </View>
              ))}
            </Card>
          </View>
        ) : (
          <>
            <View style={styles.points}>
              {points.map((point) => (
                <View key={point.icon} style={styles.point}>
                  <Icon name={point.icon} size={20} color={theme.textSecondary} />
                  <Text variant="small" style={styles.flex}>
                    {point.text}
                  </Text>
                </View>
              ))}
            </View>

            <View style={styles.styles}>
              <Text variant="overline" color="textMuted">
                Writing style
              </Text>
              <RadioList options={ABOUT_STYLES} value={style} onChange={onStyle} />
            </View>

            {waiting ? (
              <Text variant="small" color="textSecondary">
                You’ve used it in the last {hours} hours. You can use it again {draftTime(availableAt)}.
              </Text>
            ) : null}
            {error ? (
              <Text variant="small" color="danger">
                {error}
              </Text>
            ) : null}

            <Button
              title={writing ? 'Writing…' : 'Write it'}
              icon="sparkles"
              loading={writing}
              disabled={availableAt === undefined || waiting}
              onPress={onWrite}
            />
          </>
        )}
      </ScrollView>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  // The native sheet draws its own grabber, and spacing, above this.
  content: {
    gap: Spacing.four,
    paddingTop: Spacing.two,
    paddingBottom: Spacing.five,
    paddingHorizontal: Spacing.five,
  },
  header: { gap: Spacing.one },
  points: { gap: Spacing.three },
  point: { flexDirection: 'row', gap: Spacing.three, alignItems: 'flex-start' },
  flex: { flex: 1 },
  styles: { gap: Spacing.two },
  // As the Profile tab's list.
  list: { paddingVertical: Spacing.one, gap: 0 },
  divider: { height: StyleSheet.hairlineWidth, marginHorizontal: -Spacing.four },
});
