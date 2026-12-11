import { useLocalSearchParams, useRouter } from 'expo-router';
import { useRef, useState, type ComponentRef } from 'react';
import { KeyboardAvoidingView, ScrollView, StyleSheet, type TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { CodeInput, useResendCooldown } from '@/components/code-input';
import { ErrorBanner } from '@/components/state-views';
import { Text } from '@/components/text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { ApiProblem, errorMessage, type CodeTarget } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { formatMobile } from '@/lib/format';

export default function VerifyCodeScreen() {
  const theme = useTheme();
  const router = useRouter();
  const { email, phone, recover } = useLocalSearchParams<{
    email?: string;
    phone?: string;
    recover?: '1';
  }>();
  const target: CodeTarget = phone
    ? { phone }
    : { email: email ?? '', recover: recover === '1' };
  const destination = phone ? formatMobile(phone) : (email ?? '');
  const { verifyCode, sendCode } = useAuth();
  const inputRef = useRef<ComponentRef<typeof TextInput>>(null);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);
  const { cooldown, restart } = useResendCooldown();
  const [notice, setNotice] = useState<string | null>(null);

  async function submit(value = code) {
    if (submitting) return;
    if (!/^\d{6}$/.test(value)) {
      setError('Enter the 6-digit code');
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      // On success the auth guard swaps to the signed-in app.
      await verifyCode(target, value);
    } catch (err) {
      setError(errorMessage(err));
      // A code that wasn't taken: clear it for another go. Offline, it never arrived, so it's kept
      // to try again. (Accepted, with only the account failing to load: auth.tsx's Try again screen.)
      if (!(err instanceof ApiProblem) || err.status !== 0) {
        setCode('');
        inputRef.current?.focus();
      }
      setSubmitting(false);
    }
  }

  async function resend() {
    if (resending) return;
    setError(null);
    setNotice(null);
    setResending(true);
    try {
      await sendCode(target);
      restart();
      setNotice('New code sent.');
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setResending(false);
    }
  }

  function onChange(digits: string) {
    setCode(digits);
    if (error) setError(null);
    if (digits.length === 6 && !submitting) void submit(digits);
  }

  return (
    <SafeAreaView style={[styles.flex, { backgroundColor: theme.background }]} edges={['bottom']}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior="padding">
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={styles.header}>
            <Text variant="hero" accessibilityRole="header">
              Enter the code
            </Text>
            <Text color="textSecondary">
              Sent to <Text variant="bodyStrong">{destination}</Text>.
            </Text>
          </View>

          <CodeInput
            ref={inputRef}
            value={code}
            onChangeCode={onChange}
            autoFocus
            invalid={!!error}
          />

          <ErrorBanner message={error} />
          {notice ? (
            <Text variant="small" color="success">
              {notice}
            </Text>
          ) : null}

          <Button title="Verify" onPress={() => submit()} loading={submitting} />
          <Button
            title={cooldown > 0 ? `Resend code in ${cooldown}s` : 'Resend code'}
            variant="ghost"
            size="sm"
            disabled={cooldown > 0 || submitting}
            loading={resending}
            onPress={resend}
          />
          <Button
            title={phone ? 'Change number' : 'Change email'}
            variant="ghost"
            size="sm"
            disabled={submitting}
            onPress={() => router.back()}
          />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { flexGrow: 1, padding: Spacing.five, paddingTop: Spacing.six, gap: Spacing.four },
  header: { gap: Spacing.two + 2, marginBottom: Spacing.four },
});
