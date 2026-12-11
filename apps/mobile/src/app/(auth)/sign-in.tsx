import { requestCodeSchema } from '@salonstaff/shared';
import * as AppleAuthentication from 'expo-apple-authentication';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  Keyboard,
  KeyboardAvoidingView,
  LayoutAnimation,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { type MobileCountry, mobileE164, PhoneField } from '@/components/phone-field';
import { SocialButton } from '@/components/social-button';
import { ErrorBanner } from '@/components/state-views';
import { Text } from '@/components/text';
import { TextField } from '@/components/text-field';
import { Radius, Spacing } from '@/constants/theme';
import { useIsDark, useTheme } from '@/hooks/use-theme';
import { errorMessage, type OAuthProvider } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { openSitePage } from '@/lib/site-page';
import {
  isAppleAvailable,
  isGoogleConfigured,
  ProviderUnavailableError,
  signInWithApple,
  signInWithGoogle,
} from '@/lib/social-auth';

/**
 * Signing up and signing in (D-24). Job seekers use a code texted to their mobile (Australian, or
 * NZ from the flag) and nothing else (D-41): the number is the whole screen. "I'm looking for work"
 * opens it to sign up; "Sign in" opens it to sign in. `as=salon` is the salon sign-in, for salon
 * teams: the mobile, then Apple, Google and an email code.
 * The code screen is the same for all: an existing number signs in, a new one gets an account.
 */
export default function SignInScreen() {
  const theme = useTheme();
  const dark = useIsDark();
  const router = useRouter();
  const { sendCode, signInWithOAuth, devLogin } = useAuth();
  const { intent, as } = useLocalSearchParams<{ intent?: 'signup' | 'signin'; as?: 'salon' }>();
  const salon = as === 'salon';
  const signingUp = intent === 'signup' && !salon;

  const [digits, setDigits] = useState('');
  const [country, setCountry] = useState<MobileCountry>('au');
  const [email, setEmail] = useState('');
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState<'phone' | 'email' | null>(null);
  const [busyProvider, setBusyProvider] = useState<
    OAuthProvider | 'dev' | 'dev-salon' | 'dev-new' | null
  >(null);
  const [appleNative, setAppleNative] = useState(false);

  useEffect(() => {
    let alive = true;
    void isAppleAvailable().then((ok) => {
      if (alive) setAppleNative(ok);
    });
    return () => {
      alive = false;
    };
  }, []);

  // Only offer providers this build can actually use.
  const showApple = appleNative;
  const showGoogle = isGoogleConfigured();

  async function textCode() {
    // The keyboard's Go key and a second tap get here too.
    if (sending) return;
    setError(null);
    const parsed = requestCodeSchema.safeParse({
      phone: mobileE164(digits, country),
      role: 'seeker',
    });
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
    setSending('phone');
    try {
      await sendCode({ phone });
      router.push({ pathname: '/verify-code', params: { phone } });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSending(null);
    }
  }

  async function emailCode() {
    if (sending) return;
    setError(null);
    // The keyboard often leaves a space at the end; the shared rule checks before it trims.
    const parsed = requestCodeSchema.safeParse({ email: email.trim(), role: 'seeker' });
    const address = parsed.success ? parsed.data.email : undefined;
    if (!address) {
      setEmailError('Enter a valid email');
      return;
    }
    setEmailError(null);
    setSending('email');
    try {
      await sendCode({ email: address });
      router.push({ pathname: '/verify-code', params: { email: address } });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSending(null);
    }
  }

  async function withProvider(provider: OAuthProvider) {
    setError(null);
    setBusyProvider(provider);
    try {
      const credential = provider === 'apple' ? await signInWithApple() : await signInWithGoogle();
      // On success the auth guard swaps to the signed-in app.
      if (credential) await signInWithOAuth(provider, credential.idToken, credential.name);
    } catch (err) {
      setError(err instanceof ProviderUnavailableError ? err.message : errorMessage(err));
    } finally {
      setBusyProvider(null);
    }
  }

  async function onDevLogin(role: 'seeker' | 'employer', fresh = false) {
    setError(null);
    setBusyProvider(fresh ? 'dev-new' : role === 'employer' ? 'dev-salon' : 'dev');
    try {
      // A brand-new job seeker each time, to walk the setup without a text.
      await devLogin(role, fresh ? `new-${Date.now().toString(36)}@salonstaff.test` : undefined);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusyProvider(null);
    }
  }

  function switchTo(next: 'signup' | 'signin') {
    setError(null);
    setPhoneError(null);
    router.setParams({ intent: next, as: undefined });
  }

  function toSalon(on: boolean) {
    setError(null);
    setPhoneError(null);
    LayoutAnimation.easeInEaseOut();
    router.setParams({ as: on ? 'salon' : undefined, intent: undefined });
  }

  return (
    <SafeAreaView style={[styles.flex, { backgroundColor: theme.background }]} edges={['bottom']}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior="padding">
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={styles.intro}>
            <Text variant="hero" accessibilityRole="header">
              {salon ? 'Salon sign in' : signingUp ? 'What’s your mobile number?' : 'Welcome back'}
            </Text>
            <Text color="textSecondary">
              {salon
                ? 'For salon owners and their teams. We’ll text you a code, or use another way below.'
                : 'We’ll text you a code.'}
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
          <Button
            title="Text me a code"
            onPress={textCode}
            loading={sending === 'phone'}
            disabled={sending === 'email'}
          />

          {signingUp ? (
            <View style={styles.footer}>
              <LinkLine lead="Already have an account?" link="Sign in" onPress={() => switchTo('signin')} />
            </View>
          ) : salon ? (
            <View style={styles.footer}>
              <View style={styles.other}>
                {showApple ? (
                  <AppleAuthentication.AppleAuthenticationButton
                    buttonType={AppleAuthentication.AppleAuthenticationButtonType.SIGN_IN}
                    buttonStyle={
                      dark
                        ? AppleAuthentication.AppleAuthenticationButtonStyle.WHITE
                        : AppleAuthentication.AppleAuthenticationButtonStyle.BLACK
                    }
                    cornerRadius={25}
                    style={styles.appleButton}
                    onPress={() => void withProvider('apple')}
                  />
                ) : null}
                {showGoogle ? (
                  <SocialButton
                    label="Sign in with Google"
                    onPress={() => void withProvider('google')}
                    loading={busyProvider === 'google'}
                    disabled={busyProvider === 'apple'}
                  />
                ) : null}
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
                  error={emailError}
                />
                <Button
                  title="Email me a code"
                  variant="outline"
                  onPress={emailCode}
                  loading={sending === 'email'}
                  disabled={sending === 'phone'}
                />
              </View>
              <LinkLine
                lead="Looking for work?"
                link="Sign in with your mobile"
                onPress={() => toSalon(false)}
              />
              <Text variant="caption" color="textMuted" style={styles.center}>
                New salons are set up at salonstaff.com.au.
              </Text>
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
              <LinkLine
                link="Salon sign in"
                onPress={() => {
                  Keyboard.dismiss();
                  toSalon(true);
                }}
              />
            </View>
          )}

          {/* In every mode: a number (or email, Apple, Google) we don't know gets a new account. */}
          <View style={styles.terms}>
            <Text variant="caption" color="textMuted">
              By continuing you agree to our{' '}
            </Text>
            <TermsLink title="Terms of use" page="/terms" />
            <Text variant="caption" color="textMuted">
              {' '}
              and{' '}
            </Text>
            <TermsLink title="Privacy policy" page="/privacy" />
          </View>

          {__DEV__ ? (
            <View style={[styles.dev, { borderColor: theme.border }]}>
              <Text variant="caption" color="textMuted">
                Development only: works against a local API.
              </Text>
              <Button
                title="Demo job seeker"
                variant="outline"
                size="sm"
                loading={busyProvider === 'dev'}
                onPress={() => onDevLogin('seeker')}
              />
              <Button
                title="Demo salon owner"
                variant="outline"
                size="sm"
                loading={busyProvider === 'dev-salon'}
                onPress={() => onDevLogin('employer')}
              />
              <Button
                title="New job seeker (setup)"
                variant="outline"
                size="sm"
                loading={busyProvider === 'dev-new'}
                onPress={() => onDevLogin('seeker', true)}
              />
            </View>
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

/**
 * A line with a link in it ("New to Salon Staff? Create an account"). The whole line is the link,
 * so VoiceOver and TalkBack reach it and it's a full-height target.
 */
function LinkLine({ lead, link, onPress }: { lead?: string; link: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      hitSlop={8}
      accessibilityRole="link"
      style={({ pressed }) => [styles.linkLine, pressed && styles.pressed]}>
      <Text variant="small" color="textSecondary" style={styles.center}>
        {lead ? `${lead} ` : null}
        <Text variant="smallStrong" color="brand">
          {link}
        </Text>
      </Text>
    </Pressable>
  );
}

/** Its own element rather than text inside the sentence, so screen readers can open it. */
function TermsLink({ title, page }: { title: string; page: '/terms' | '/privacy' }) {
  return (
    <Pressable
      onPress={() => openSitePage(page)}
      hitSlop={{ top: 14, bottom: 14, left: 4, right: 4 }}
      accessibilityRole="link"
      style={({ pressed }) => pressed && styles.pressed}>
      <Text variant="caption" color="brand">
        {title}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { flexGrow: 1, padding: Spacing.five, paddingTop: Spacing.six, gap: Spacing.four },
  intro: { gap: Spacing.two + 2, marginBottom: Spacing.four },
  footer: { gap: Spacing.four, marginTop: Spacing.three },
  center: { textAlign: 'center' },
  linkLine: { alignSelf: 'center', justifyContent: 'center', minHeight: 32 },
  pressed: { opacity: 0.6 },
  terms: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'center',
  },
  other: { gap: Spacing.three },
  appleButton: { height: 50, width: '100%' },
  dev: {
    gap: Spacing.two,
    padding: Spacing.three,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderStyle: 'dashed',
    marginTop: Spacing.four,
  },
});
