import { type ReportAbout, type ReportReason, reportReasonsFor } from '@salonstaff/shared';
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
import { useUser } from '@/lib/auth';

/** What we say we'll see, for each thing that can be reported. */
const INTRO: Record<ReportAbout, (name: string) => string> = {
  messages: (name) =>
    `Tell us what’s wrong with ${name}’s messages. We’ll see your last messages with them. They won’t know it was you.`,
  job: (name) => `Tell us what’s wrong with this job ad from ${name}. They won’t know it was you.`,
  salon: (name) =>
    `Tell us what’s wrong with ${name}’s page, its words or its photos. They won’t know it was you.`,
  job_seeker: (name) =>
    `Tell us what’s wrong. We’ll see your salon’s last messages with ${name}, and their profile. They won’t know it was you.`,
};

const BLOCK_SALON =
  'They won’t be able to see your profile, message you or see your number, even if you applied. You won’t be able to message them either.';
const BLOCK_JOB_SEEKER =
  'They won’t be able to write to your salon or apply for its jobs. Your team won’t be able to write to them either.';

/**
 * A sheet for reporting something to Salon Staff: a salon's messages (D-28), a job ad, a salon's
 * page, or a job seeker (D-81). Opened with what it's `about` (messages when missing), its `id`
 * (the conversation, ad, salon or job seeker) and the `name` of who it's from; a job seeker needs
 * the reporting `salonId` too. Blocking is on by default where someone wrote to you.
 */
export default function ReportScreen() {
  const params = useLocalSearchParams<{
    about?: ReportAbout;
    id: string;
    name: string;
    salonId?: string;
    blocked?: string;
  }>();
  const { id, name, salonId } = params;
  const about = params.about ?? 'messages';
  const router = useRouter();
  const seeker = useUser().kind === 'seeker';
  // Only a job seeker blocks a salon; a salon blocks a job seeker.
  const canBlock = params.blocked !== '1' && (about === 'job_seeker' || seeker);
  const [reason, setReason] = useState<ReportReason>();
  const [note, setNote] = useState('');
  const [block, setBlock] = useState(about === 'messages' || about === 'job_seeker');
  const [problem, setProblem] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const leave = useDiscardPrompt(reason !== undefined || note.trim() !== '');
  const needsNote = reason === 'other' && note.trim().length < 3;

  async function send() {
    if (!reason || needsNote) return;
    setProblem(null);
    setSending(true);
    try {
      const result = await api.report(
        { about, id, salonId },
        { reason, note: note.trim(), block: canBlock && block },
      );
      leave();
      router.back();
      Alert.alert(
        'Thanks for telling us',
        !result.blocked
          ? 'We’ll look into it within 24 hours.'
          : about === 'job_seeker'
            ? `We’ll look into it within 24 hours. ${name} is blocked: they can’t write to your salon or apply for its jobs.`
            : `We’ll look into it within 24 hours. ${name} is blocked: they can’t see your profile, message you or see your number, and you can’t message them.`,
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
        {INTRO[about](name)}
      </Text>
      <ErrorBanner message={problem} />
      <SectionHeader title="What’s wrong?" />
      <RadioList
        options={reportReasonsFor(about).map((r) => ({ value: r.value, label: r.label }))}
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
      {canBlock ? (
        <Card style={styles.toggleCard}>
          <View style={styles.toggle}>
            <View style={styles.flex}>
              <Text>{`Block ${name}`}</Text>
              <Text variant="small" color="textSecondary">
                {about === 'job_seeker' ? BLOCK_JOB_SEEKER : BLOCK_SALON}
              </Text>
            </View>
            <Switch
              value={block}
              onValueChange={setBlock}
              accessibilityLabel={`Block ${name}`}
            />
          </View>
        </Card>
      ) : null}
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
