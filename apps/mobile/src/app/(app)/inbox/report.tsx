import { REPORT_REASONS, type ReportReason } from '@salonstaff/shared';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';

import { Card } from '@/components/card';
import { FormToolbar } from '@/components/form-toolbar';
import { RadioList } from '@/components/radio-list';
import { Screen } from '@/components/screen';
import { SectionHeader } from '@/components/section-header';
import { ErrorBanner } from '@/components/state-views';
import { Switch } from '@/components/switch';
import { Text } from '@/components/text';
import { TextField } from '@/components/text-field';
import { Spacing } from '@/constants/theme';
import { useDiscardPrompt } from '@/hooks/use-discard-prompt';
import { api, errorMessage } from '@/lib/api';

/**
 * A sheet for reporting a salon's messages to Salon Staff (D-28). Blocking the salon is on by
 * default. Opened from a conversation's menu with its `id` and the salon's `name`.
 */
export default function ReportScreen() {
  const { id, name, blocked } = useLocalSearchParams<{
    id: string;
    name: string;
    blocked?: string;
  }>();
  const router = useRouter();
  const alreadyBlocked = blocked === '1';
  const [reason, setReason] = useState<ReportReason>();
  const [note, setNote] = useState('');
  const [block, setBlock] = useState(true);
  const [problem, setProblem] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const leave = useDiscardPrompt(reason !== undefined || note.trim() !== '');
  const needsNote = reason === 'other' && note.trim().length < 3;

  async function send() {
    if (!reason || needsNote) return;
    setProblem(null);
    setSending(true);
    try {
      const result = await api.reportConversation(id, { reason, note: note.trim(), block });
      leave();
      router.back();
      Alert.alert(
        'Thanks for telling us',
        result.blocked
          ? `We’ll look into it. ${name} is blocked: they can’t see your profile, message you or see your number, and you can’t message them.`
          : 'We’ll look into it.',
      );
    } catch (err) {
      setProblem(errorMessage(err));
    } finally {
      setSending(false);
    }
  }

  return (
    <Screen>
      <FormToolbar title="Send" cancel ready={!!reason && !needsNote} busy={sending} onSave={send} />
      <Text variant="small" color="textSecondary">
        {`Tell us what’s wrong with ${name}’s messages. We’ll see your last messages with them. They won’t know it was you.`}
      </Text>
      <ErrorBanner message={problem} />
      <SectionHeader title="What’s wrong?" />
      <RadioList
        options={REPORT_REASONS.map((r) => ({ value: r.value, label: r.label }))}
        value={reason}
        onChange={setReason}
      />
      <Card>
        <TextField
          label={reason === 'other' ? 'What happened' : 'What happened (optional)'}
          value={note}
          onChangeText={setNote}
          multiline
          maxLength={1000}
        />
      </Card>
      {alreadyBlocked ? null : (
        <Card style={styles.toggleCard}>
          <View style={styles.toggle}>
            <View style={styles.flex}>
              <Text>{`Block ${name}`}</Text>
              <Text variant="small" color="textSecondary">
                They won’t be able to see your profile, message you or see your number, even if you
                applied. You won’t be able to message them either.
              </Text>
            </View>
            <Switch
              value={block}
              onValueChange={setBlock}
              accessibilityLabel={`Block ${name}`}
            />
          </View>
        </Card>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, gap: Spacing.half },
  toggleCard: { padding: 0 },
  toggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.three,
  },
});
