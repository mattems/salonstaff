import { mobileChangeSchema } from '@salonstaff/shared';
import { useRouter } from 'expo-router';
import { type ComponentRef, useRef, useState } from 'react';
import type { TextInput } from 'react-native';

import { Button } from '@/components/button';
import { CodeInput, useResendCooldown } from '@/components/code-input';
import { type MobileCountry, mobileE164, PhoneField } from '@/components/phone-field';
import { SetupFrame } from '@/components/setup-screen';
import { ErrorBanner } from '@/components/state-views';
import { Text } from '@/components/text';
import { ApiProblem, api, errorMessage } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { formatMobile } from '@/lib/format';

/**
 * A job seeker's account without a verified mobile (after "Lost your number?", D-41) adds one
 * before anything else (D-61): job seekers sign in with it, and nothing a job seeker does opens
 * until it's verified. The number, then a code to it, as when signing up.
 */
export default function AddMobileScreen() {
  const router = useRouter();
  const { refresh } = useAuth();
  const [digits, setDigits] = useState('');
  const [country, setCountry] = useState<MobileCountry>('au');
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [resending, setResending] = useState(false);
  const { cooldown, restart } = useResendCooldown();
  const codeRef = useRef<ComponentRef<typeof TextInput>>(null);

  async function send() {
    if (busy) return;
    setProblem(null);
    const parsed = mobileChangeSchema.safeParse({ phoneNumber: mobileE164(digits, country) });
    if (!parsed.success) {
      setFieldError(
        country === 'au'
          ? 'Enter an Australian mobile number, like 0412 345 678'
          : 'Enter a New Zealand mobile number, like 021 123 4567',
      );
      return;
    }
    setFieldError(null);
    setBusy(true);
    try {
      await api.changeMobile(parsed.data.phoneNumber);
      setSentTo(parsed.data.phoneNumber);
      setCode('');
      setNotice(null);
      restart();
    } catch (err) {
      setProblem(errorMessage(err));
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
      await api.changeMobile(sentTo);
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
    setBusy(true);
    try {
      await api.confirmMobile(sentTo, entered);
    } catch (err) {
      setProblem((err instanceof ApiProblem ? err.field('code') : undefined) ?? errorMessage(err));
      // A code that wasn't taken: clear it for another go. (Offline, it's kept to try again.)
      if (!(err instanceof ApiProblem) || err.status !== 0) {
        setCode('');
        codeRef.current?.focus();
      }
      setBusy(false);
      return;
    }
    // Their account has its mobile now: setting up (if they have no profile yet) follows.
    await refresh();
    router.back();
  }

  function changeNumber() {
    setSentTo(null);
    setCode('');
    setProblem(null);
    setNotice(null);
  }

  if (sentTo !== null) {
    return (
      <SetupFrame
        title="Enter the code"
        subtitle={`Sent to ${formatMobile(sentTo)}. It lasts 10 minutes.`}
        onBack={changeNumber}
        footer={<Button title="Verify" loading={busy} onPress={() => confirm()} />}>
        <CodeInput
          ref={codeRef}
          value={code}
          onChangeCode={(entered) => {
            setCode(entered);
            if (problem) setProblem(null);
            if (entered.length === 6 && !busy) void confirm(entered);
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
        <Button
          title={cooldown > 0 ? `Resend code in ${cooldown}s` : 'Resend code'}
          variant="ghost"
          size="sm"
          disabled={cooldown > 0 || busy}
          loading={resending}
          onPress={resend}
        />
        <Button title="Change number" variant="ghost" size="sm" disabled={busy} onPress={changeNumber} />
      </SetupFrame>
    );
  }

  return (
    <SetupFrame
      title="Add your mobile"
      subtitle="Job seekers sign in with a code to their mobile, and salons see it only if you let them. We’ll text you a code."
      exit
      footer={
        <Button
          title="Text me a code"
          disabled={digits === ''}
          loading={busy}
          onPress={send}
        />
      }>
      <PhoneField
        digits={digits}
        onChangeDigits={(d) => {
          setDigits(d);
          if (fieldError) setFieldError(null);
        }}
        country={country}
        onChangeCountry={setCountry}
        autoFocus
        returnKeyType="go"
        onSubmitEditing={send}
        hint="With or without the 0 at the start."
        error={fieldError}
      />
      <ErrorBanner message={problem} />
    </SetupFrame>
  );
}
