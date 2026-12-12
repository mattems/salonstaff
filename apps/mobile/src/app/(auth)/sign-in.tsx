import { requestCodeSchema } from '@salonstaff/shared';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Keyboard, KeyboardAvoidingView, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { LinkLine, TermsLine } from '@/components/auth-links';
import { Button } from '@/components/button';
import { type MobileCountry, mobileE164, PhoneField } from '@/components/phone-field';
import { ErrorBanner } from '@/components/state-views';
import { Text } from '@/components/text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { errorMessage } from '@/lib/api';
import { useAuth } from '@/lib/auth';

/**
 * A job seeker signs up and signs in (D-24) with a code texted to their mobile (Australian, or NZ
 * from the flag) and nothing else (D-61): the number is the whole screen. "Looking for work" opens
 * it to sign up; "Sign in" opens it to sign in. A new number gets a job seeker's account. Salons
 * have their own screen (`for-salons`), linked quietly from here.
 */
export default function SignInScreen() {
  const theme = useTheme();
  const router = useRouter();
  const { sendCode, devLogin } = useAuth();
  const { intent } = useLocalSearchParams<{ intent?: 'signup' | 'signin' }>();
  const signingUp = intent === 'signup';

  const [digits, setDigits] = useState('');
  const [country, setCountry] = useState<MobileCountry>('au');
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [busyDev, setBusyDev] = useState<'dev' | 'dev-new' | null>(null);

  async function textCode() {
    // The keyboard's Go key and a second tap get here too.
    if (sending) return;
    setError(null);
    const parsed = requestCodeSchema.safeParse({ phone: mobileE164(digits, country) });
    const phone = parsed.success ? parsed.data.phone : undefined;
    if (!phone) {
      setPhoneError(
        country === 'au'
          ? 'Enter an Australian mobile number, like 0412 345 678'
          : 'Enter a New Zealand mobile number, like 021 123 4567',
      );
      return;
    }
    setPhoneError(null);
    setSending(true);
    try {
      await sendCode({ phone });
      router.push({ pathname: '/verify-code', params: { phone } });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSending(false);
    }
  }

  async function onDevLogin(fresh = false) {
    setError(null);
    setBusyDev(fresh ? 'dev-new' : 'dev');
    try {
      // A brand-new job seeker each time, to walk the setup without a text.
      await devLogin('seeker', fresh ? `new-${Date.now().toString(36)}@salonstaff.test` : undefined);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusyDev(null);
    }
  }

  function switchTo(next: 'signup' | 'signin') {
    setError(null);
    setPhoneError(null);
    router.setParams({ intent: next });
  }

  /** The salon's screen in place of this one, so going back and forth doesn't pile them up. */
  function toSalons() {
    Keyboard.dismiss();
    router.replace({ pathname: '/for-salons', params: { intent: signingUp ? 'signup' : 'signin' } });
  }

  return (
    <SafeAreaView style={[styles.flex, { backgroundColor: theme.background }]} edges={['bottom']}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior="padding">
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={styles.intro}>
            <Text variant="hero" accessibilityRole="header">
              {signingUp ? 'What’s your mobile number?' : 'Welcome back'}
            </Text>
            <Text color="textSecondary">
              Job seekers sign in with their mobile. We’ll text you a code.
            </Text>
          </View>

          <PhoneField
            digits={digits}
            onChangeDigits={(d) => {
              setDigits(d);
              if (phoneError) setPhoneError(null);
            }}
            country={country}
            onChangeCountry={setCountry}
            autoFocus
            returnKeyType="go"
            onSubmitEditing={textCode}
            hint="With or without the 0 at the start."
            error={phoneError}
          />
          <ErrorBanner message={error} />
          <Button title="Text me a code" onPress={textCode} loading={sending} />

          {signingUp ? (
            <View style={styles.footer}>
              <LinkLine lead="Already have an account?" link="Sign in" onPress={() => switchTo('signin')} />
              <LinkLine lead="Hiring for a salon?" link="Salon sign up" onPress={toSalons} />
            </View>
          ) : (
            <View style={styles.footer}>
              <LinkLine
                lead="New to Salon Staff?"
                link="Create an account"
                onPress={() => switchTo('signup')}
              />
              <LinkLine
                link="Lost your number?"
                onPress={() => {
                  Keyboard.dismiss();
                  router.push('/lost-number');
                }}
              />
              <LinkLine lead="Hiring?" link="Salon sign in" onPress={toSalons} />
            </View>
          )}

          {/* A number we don't know gets a new account. */}
          <TermsLine />

          {__DEV__ ? (
            <View style={[styles.dev, { borderColor: theme.border }]}>
              <Text variant="caption" color="textMuted">
                Development only: works against a local API.
              </Text>
              <Button
                title="Demo job seeker"
                variant="outline"
                size="sm"
                loading={busyDev === 'dev'}
                onPress={() => onDevLogin()}
              />
              <Button
                title="New job seeker (setup)"
                variant="outline"
                size="sm"
                loading={busyDev === 'dev-new'}
                onPress={() => onDevLogin(true)}
              />
            </View>
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { flexGrow: 1, padding: Spacing.five, paddingTop: Spacing.six, gap: Spacing.four },
  intro: { gap: Spacing.two + 2, marginBottom: Spacing.four },
  footer: { gap: Spacing.four, marginTop: Spacing.three },
  dev: {
    gap: Spacing.two,
    padding: Spacing.three,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderStyle: 'dashed',
    marginTop: Spacing.four,
  },
});
