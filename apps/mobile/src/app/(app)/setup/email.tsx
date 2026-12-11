import { emailChangeSchema } from '@salonstaff/shared';
import { type ComponentRef, useRef, useState } from 'react';
import type { TextInput } from 'react-native';

import { Button } from '@/components/button';
import { CodeInput, useResendCooldown } from '@/components/code-input';
import { SetupScreen } from '@/components/setup-screen';
import { ErrorBanner } from '@/components/state-views';
import { Text } from '@/components/text';
import { TextField } from '@/components/text-field';
import { ApiProblem, api, errorMessage } from '@/lib/api';
import { useSetup } from '@/lib/setup';

/**
 * Step 2: their email, and a code to it (D-41). Required: it's how notices reach them, and how they
 * get back in if they lose their number. Shown only to an account with no email yet. The code is
 * entered as it is when signing in (`verify-code.tsx`): six digits, sent off at the sixth.
 */
export default function SetupEmailScreen() {
  const { draft, update, next } = useSetup();
  const [value, setValue] = useState(draft.email);
  const [code, setCode] = useState('');
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [resending, setResending] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const { cooldown, restart } = useResendCooldown();
  const codeRef = useRef<ComponentRef<typeof TextInput>>(null);
  // Back from a later step: the address they already confirmed.
  const confirmed = draft.email !== '' && value.trim().toLowerCase() === draft.email;

  async function send() {
    // The keyboard's Go key gets here too.
    if (busy) return;
    setProblem(null);
    const parsed = emailChangeSchema.safeParse({ email: value.trim() });
    if (!parsed.success) {
      setFieldError('Enter a valid email');
      return;
    }
    const target = parsed.data.email;
    setFieldError(null);
    setBusy(true);
    try {
      await api.changeEmail(target);
      setSentTo(target);
      setCode('');
      setNotice(null);
      restart();
    } catch (err) {
      if (err instanceof ApiProblem && err.field('email')) setFieldError(err.field('email') ?? null);
      else setProblem(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function resend() {
    if (!sentTo || resending) return;
    setProblem(null);
    setNotice(null);
    setResending(true);
    try {
      await api.changeEmail(sentTo);
      restart();
      setNotice('New code sent.');
    } catch (err) {
      setProblem(errorMessage(err));
    } finally {
      setResending(false);
    }
  }

  async function confirm(entered = code) {
    if (!sentTo || busy) return;
    if (!/^\d{6}$/.test(entered)) {
      setProblem('Enter the 6-digit code');
      return;
    }
    setProblem(null);
    setNotice(null);
    setBusy(true);
    try {
      await api.confirmEmail(sentTo, entered);
    } catch (err) {
      setProblem(
        (err instanceof ApiProblem ? err.field('code') : undefined) ?? errorMessage(err),
      );
      // A code that wasn't taken: clear it for another go. (Offline, it's kept to try again.)
      if (!(err instanceof ApiProblem) || err.status !== 0) {
        setCode('');
        codeRef.current?.focus();
      }
      setBusy(false);
      return;
    }
    update({ email: sentTo });
    setValue(sentTo);
    setSentTo(null);
    setCode('');
    setBusy(false);
    next('email');
  }

  function changeEmail() {
    setSentTo(null);
    setCode('');
    setProblem(null);
    setNotice(null);
  }

  if (sentTo !== null) {
    return (
      <SetupScreen
        step="email"
        title="Enter the code"
        subtitle={`Sent to ${sentTo}. It lasts 10 minutes.`}
        // Back to the address, not out of the email step.
        onBack={changeEmail}
        footer={<Button title="Verify" loading={busy} onPress={() => confirm()} />}>
        <CodeInput
          ref={codeRef}
          value={code}
          onChangeCode={(digits) => {
            setCode(digits);
            if (problem) setProblem(null);
            if (digits.length === 6 && !busy) void confirm(digits);
          }}
          autoFocus
          invalid={!!problem}
        />
        <ErrorBanner message={problem} />
        {notice ? (
          <Text variant="small" color="success">
            {notice}
          </Text>
        ) : null}
        <Text variant="small" color="textSecondary">
          Not there? Check your spam. If that address is already on another account, we’ve emailed
          it how to sign in there instead.
        </Text>
        <Button
          title={cooldown > 0 ? `Resend code in ${cooldown}s` : 'Resend code'}
          variant="ghost"
          size="sm"
          disabled={cooldown > 0 || busy}
          loading={resending}
          onPress={resend}
        />
        <Button
          title="Change email"
          variant="ghost"
          size="sm"
          disabled={busy}
          onPress={changeEmail}
        />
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
            onPress={send}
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
