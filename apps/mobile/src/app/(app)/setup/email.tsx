import { emailChangeSchema } from '@salonstaff/shared';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { SetupScreen } from '@/components/setup-screen';
import { ErrorBanner } from '@/components/state-views';
import { Text } from '@/components/text';
import { TextField } from '@/components/text-field';
import { Spacing } from '@/constants/theme';
import { ApiProblem, api, errorMessage } from '@/lib/api';
import { useSetup } from '@/lib/setup';

/**
 * Step 2: their email, and a code to it (D-41). Required: it's how notices reach them, and how they
 * get back in if they lose their number. Shown only to an account with no email yet.
 */
export default function SetupEmailScreen() {
  const { draft, update, next } = useSetup();
  const [value, setValue] = useState(draft.email);
  const [code, setCode] = useState('');
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // Back from a later step: the address they already confirmed.
  const confirmed = draft.email !== '' && value.trim().toLowerCase() === draft.email;

  async function send(to?: string) {
    setProblem(null);
    let target = to;
    if (!target) {
      const parsed = emailChangeSchema.safeParse({ email: value.trim() });
      if (!parsed.success) {
        setFieldError('Enter a valid email');
        return;
      }
      target = parsed.data.email;
    }
    setFieldError(null);
    setBusy(true);
    try {
      await api.changeEmail(target);
      setSentTo(target);
      setCode('');
    } catch (err) {
      if (err instanceof ApiProblem && err.field('email')) setFieldError(err.field('email') ?? null);
      else setProblem(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function confirm() {
    if (!sentTo) return;
    if (!/^\d{6}$/.test(code)) {
      setFieldError('Enter the 6-digit code');
      return;
    }
    setFieldError(null);
    setProblem(null);
    setBusy(true);
    try {
      await api.confirmEmail(sentTo, code);
      update({ email: sentTo });
      setValue(sentTo);
      setSentTo(null);
      next('email');
    } catch (err) {
      if (err instanceof ApiProblem && err.field('code')) setFieldError(err.field('code') ?? null);
      else setProblem(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  if (sentTo !== null) {
    return (
      <SetupScreen
        step="email"
        title="Check your email"
        subtitle={`We sent a 6-digit code to ${sentTo}. It lasts 10 minutes.`}
        footer={
          <Button title="Continue" disabled={code.length !== 6} loading={busy} onPress={confirm} />
        }>
        <TextField
          label="Code"
          value={code}
          onChangeText={(v) => {
            setCode(v.replace(/\D/g, '').slice(0, 6));
            setFieldError(null);
          }}
          keyboardType="number-pad"
          textContentType="oneTimeCode"
          autoComplete="one-time-code"
          maxLength={6}
          autoFocus
          returnKeyType="go"
          onSubmitEditing={confirm}
          error={fieldError}
        />
        <ErrorBanner message={problem} />
        <Text variant="small" color="textSecondary">
          Not there? Check your spam. If that address is already on another account, we’ve emailed
          it how to sign in there instead.
        </Text>
        <View style={styles.row}>
          <Button
            title="Send a new code"
            variant="ghost"
            size="sm"
            disabled={busy}
            onPress={() => send(sentTo)}
          />
          <Button
            title="Different email"
            variant="ghost"
            size="sm"
            disabled={busy}
            onPress={() => {
              setSentTo(null);
              setFieldError(null);
              setProblem(null);
            }}
          />
        </View>
      </SetupScreen>
    );
  }

  return (
    <SetupScreen
      step="email"
      title="What’s your email?"
      subtitle="For notices, and to get back in if you lose your number. We’ll send a code to check it’s yours."
      footer={
        confirmed ? (
          <Button title="Continue" onPress={() => next('email')} />
        ) : (
          <Button
            title="Email me a code"
            disabled={value.trim() === ''}
            loading={busy}
            onPress={() => send()}
          />
        )
      }>
      <TextField
        label="Email"
        value={value}
        onChangeText={(v) => {
          setValue(v);
          setFieldError(null);
        }}
        placeholder="you@example.com"
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="email"
        keyboardType="email-address"
        textContentType="emailAddress"
        returnKeyType="go"
        onSubmitEditing={() => (confirmed ? next('email') : send())}
        autoFocus
        error={fieldError}
      />
      <ErrorBanner message={problem} />
    </SetupScreen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
});
