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
import { Radius, Spacing } from '@/constants/theme';
import { useDiscardPrompt } from '@/hooks/use-discard-prompt';
import { useKeyboardOffset } from '@/hooks/use-keyboard-offset';
import { useTheme } from '@/hooks/use-theme';
import { ApiProblem, api, errorMessage } from '@/lib/api';
import { useUser } from '@/lib/auth';
import { noteJob } from '@/lib/job-marks';
import { markApplicationSeen } from '@/lib/seen-applications';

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
  /** The switch left off: said under it, so the Send button stays where it is. */
  const [rightsError, setRightsError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);
  // Leaving with a note written (Cancel, back, or a link out of the form) asks first.
  useDiscardPrompt(coverNote.trim() !== '' && !done);
  // The declaration is asked of everyone on every application (D-08). Someone whose right to
  // work is already checked is asked to confirm it still holds, so it doesn't read as doubting
  // the check; someone whose profile says they need sponsorship is told what salons will see.
  const rightsChecked = user.verification.rightToWork === 'verified';
  const needsSponsorship = user.profile?.rightToWork === 'needs_sponsorship';
  const declaration = rightsChecked
    ? 'I still live in Australia and have the right to work here'
    : 'I live in Australia and have the right to work here';

  async function submit() {
    setError(null);
    setFieldError(null);
    setRightsError(null);
    const parsed = applySchema.safeParse({ coverNote, confirmsWorkRights });
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      if (issue?.path[0] === 'confirmsWorkRights') setRightsError('Turn this on to send your application.');
      else setFieldError(issue?.message ?? 'Check your cover note');
      return;
    }
    setSubmitting(true);
    try {
      const created = await api.apply(id, parsed.data);
      // The job's page and cards say so at once, and the application counts as seen as it is.
      noteJob(user.id, id, { applied: created.id });
      markApplicationSeen(user.id, { id: created.id, statusChangedAt: null });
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
        {/* The headline says it: no title too, and no Cancel left in Android's header. */}
        <Stack.Screen
          options={{ title: '', ...(Platform.OS === 'android' ? { headerLeft: () => null } : null) }}
        />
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

        {needsSponsorship ? (
          <View style={[styles.notice, { backgroundColor: theme.warningSoft }]}>
            <Icon name="info" size={18} color={theme.warning} />
            <Text variant="small" style={styles.flex}>
              Your profile says you need sponsorship to work in Australia, and salons see that on
              your application. If that’s changed, update it first in Basics, on your Profile tab.
            </Text>
          </View>
        ) : null}

        <Card style={styles.toggleCard}>
          <View style={styles.toggle}>
            <View style={styles.declaration}>
              <Text>{declaration}</Text>
              {rightsChecked ? (
                <Text variant="caption" color="textMuted">
                  Your right to work is checked. Salons ask everyone to confirm it with each
                  application.
                </Text>
              ) : null}
            </View>
            <Switch
              value={confirmsWorkRights}
              onValueChange={(value) => {
                setConfirmsWorkRights(value);
                if (value) setRightsError(null);
              }}
              accessibilityLabel={declaration}
            />
          </View>
          {rightsError ? (
            <Text variant="small" color="danger" accessibilityRole="alert" style={styles.toggleError}>
              {rightsError}
            </Text>
          ) : null}
        </Card>

        <Button title="Send application" onPress={submit} loading={submitting} />
        {/* Below the button, so it stays where it was tapped. */}
        <ErrorBanner message={error} />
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
  toggleCard: { padding: 0, gap: 0 },
  declaration: { flex: 1, gap: Spacing.half },
  toggleError: { paddingHorizontal: Spacing.four, paddingBottom: Spacing.three },
  notice: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.two,
    padding: Spacing.three,
    borderRadius: Radius.md,
  },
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
