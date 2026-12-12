import { requestCodeSchema } from '@salonstaff/shared';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { LinkLine } from '@/components/auth-links';
import { Button } from '@/components/button';
import { ErrorBanner } from '@/components/state-views';
import { Text } from '@/components/text';
import { TextField } from '@/components/text-field';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { errorMessage } from '@/lib/api';
import { useAuth } from '@/lib/auth';

/**
 * "Lost your number?" (D-41), for job seekers' accounts only (D-61). A job seeker signs in with a
 * code to the email on their account; the lost mobile comes off it and every other device is
 * signed out. The app then asks for a mobile before anything else (`add-mobile`).
 */
export default function LostNumberScreen() {
  const theme = useTheme();
  const router = useRouter();
  const { sendCode } = useAuth();
  const [email, setEmail] = useState('');
  const [emailError, setEmailError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  async function emailCode() {
    // The keyboard's Go key gets here too.
    if (sending) return;
    setError(null);
    const parsed = requestCodeSchema.safeParse({ email: email.trim() });
    const address = parsed.success ? parsed.data.email : undefined;
    if (!address) {
      setEmailError('Enter a valid email');
      return;
    }
    setEmailError(null);
    setSending(true);
    try {
      await sendCode({ email: address });
      router.push({ pathname: '/verify-code', params: { email: address, recover: '1' } });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSending(false);
    }
  }

  return (
    <SafeAreaView style={[styles.flex, { backgroundColor: theme.background }]} edges={['bottom']}>
      <KeyboardAvoidingView style={styles.flex} behavior="padding">
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={styles.intro}>
            <Text variant="hero" accessibilityRole="header">
              Lost your number?
            </Text>
            <Text color="textSecondary">
              Sign in with a code to the email on your account. We’ll take your old mobile off it
              and sign it out everywhere else. Then add your new number to keep looking for work.
            </Text>
          </View>
          <TextField
            label="Email"
            value={email}
            onChangeText={(t) => {
              setEmail(t);
              if (emailError) setEmailError(null);
            }}
            placeholder="you@example.com"
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="email"
            keyboardType="email-address"
            textContentType="emailAddress"
            returnKeyType="go"
            onSubmitEditing={emailCode}
            autoFocus
            error={emailError}
          />
          <ErrorBanner message={error} />
          <Button title="Email me a code" onPress={emailCode} loading={sending} />
          <LinkLine
            lead="A salon account?"
            link="Salon sign in"
            onPress={() => router.replace({ pathname: '/for-salons', params: { intent: 'signin' } })}
          />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { flexGrow: 1, padding: Spacing.five, gap: Spacing.four },
  intro: { gap: Spacing.two, marginBottom: Spacing.two },
});
