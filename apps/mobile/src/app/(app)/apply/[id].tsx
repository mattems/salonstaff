import { applySchema } from '@salonstaff/shared';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { HeaderTextButton } from '@/components/header-items';
import { Icon } from '@/components/icon';
import { CoverScrollView, SalonCover } from '@/components/salon-cover';
import { ErrorBanner } from '@/components/state-views';
import { Switch } from '@/components/switch';
import { Text } from '@/components/text';
import { TextField } from '@/components/text-field';
import { ProfileNudge } from '@/components/profile-strength';
import { VerificationBadge } from '@/components/verification-badge';
import { Spacing } from '@/constants/theme';
import { useKeyboardOffset } from '@/hooks/use-keyboard-offset';
import { useTheme } from '@/hooks/use-theme';
import { ApiProblem, api, errorMessage } from '@/lib/api';
import { useUser } from '@/lib/auth';

const MAX_NOTE = 1500;

export default function ApplyScreen() {
  const theme = useTheme();
  const keyboardOffset = useKeyboardOffset();
  const router = useRouter();
  const user = useUser();
  const { id, title, salon, cover, logo } = useLocalSearchParams<{
    id: string;
    title?: string;
    salon?: string;
    /** The salon's cover picture (`heroUrl`) and logo, from the job's page. */
    cover?: string;
    logo?: string;
  }>();
  const [coverNote, setCoverNote] = useState('');
  const [confirmsWorkRights, setConfirmsWorkRights] = useState(false);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);

  async function submit() {
    setError(null);
    setFieldError(null);
    const parsed = applySchema.safeParse({ coverNote, confirmsWorkRights });
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      if (issue?.path[0] === 'confirmsWorkRights') setError(issue.message);
      else setFieldError(issue?.message ?? 'Check your cover note');
      return;
    }
    setSubmitting(true);
    try {
      await api.apply(id, parsed.data);
      setDone(true);
    } catch (err) {
      const field = err instanceof ApiProblem ? err.field('coverNote') : undefined;
      if (field) setFieldError(field);
      setError(errorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  if (done) {
    return (
      <View style={[styles.done, { backgroundColor: theme.background }]}>
        <Stack.Screen options={{ title: 'Application sent' }} />
        <View style={[styles.doneIcon, { backgroundColor: theme.successSoft }]}>
          <Icon name="done" size={36} color={theme.success} />
        </View>
        <Text variant="hero" style={styles.center}>
          Application sent
        </Text>
        <Text color="textSecondary" style={styles.center}>
          Track it in Applications.
        </Text>
        <Button title="Done" onPress={() => router.back()} style={styles.stretch} />
      </View>
    );
  }

  return (
    // iOS keeps the note clear of the keyboard with the scroll view's own inset; Android (edge to
    // edge, so the window doesn't shrink) needs the padding.
    <KeyboardAvoidingView
      style={styles.flex}
      behavior="padding"
      keyboardVerticalOffset={keyboardOffset}
      enabled={Platform.OS === 'android'}>
    <CoverScrollView
      cover={cover}
      height={220}
      style={styles.flex}
      contentContainerStyle={styles.scroll}
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets>
      <HeaderTextButton
        placement="left"
        title="Cancel"
        onPress={() => router.back()}
        disabled={submitting}
      />
      {/* On a cover, the header's title would sit on the picture: the job's title says it below. */}
      {cover ? <Stack.Screen options={{ title: '' }} /> : null}
      {salon ? <SalonCover cover={cover} logo={logo} name={salon} /> : null}
      <View style={styles.content}>
        <View style={styles.header}>
          <Text variant="small" color="textSecondary">
            Applying for
          </Text>
          <Text variant="heading">{title ?? 'This job'}</Text>
        </View>

        <VerificationBadge
          verification={user.verification}
          idCheckOffered={user.features.idCheck}
          compact
        />
        <ProfileNudge where="apply" />

        <TextField
          label="Cover note (optional)"
          value={coverNote}
          onChangeText={setCoverNote}
          placeholder="Say hello and when you can start."
          multiline
          maxLength={MAX_NOTE}
          error={fieldError}
          hint={`${coverNote.length}/${MAX_NOTE}`}
        />

        <Card style={styles.toggleCard}>
          <View style={styles.toggle}>
            <Text style={styles.flex}>I live in Australia and have the right to work here</Text>
            <Switch
              value={confirmsWorkRights}
              onValueChange={(value) => {
                setConfirmsWorkRights(value);
                if (value) setError(null);
              }}
              accessibilityLabel="I live in Australia and have the right to work here"
            />
          </View>
        </Card>

        <ErrorBanner message={error} />

        <Button title="Send application" onPress={submit} loading={submitting} />
      </View>
    </CoverScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  scroll: { paddingBottom: Spacing.five },
  content: { paddingHorizontal: Spacing.five, paddingVertical: Spacing.four, gap: Spacing.four },
  header: { gap: Spacing.half },
  toggleCard: { padding: 0 },
  toggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.three,
  },
  done: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.four,
    gap: Spacing.three,
  },
  doneIcon: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.two,
  },
  center: { textAlign: 'center' },
  stretch: { alignSelf: 'stretch', marginTop: Spacing.four },
});
