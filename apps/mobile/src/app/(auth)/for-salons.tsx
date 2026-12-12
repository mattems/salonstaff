import { requestCodeSchema } from '@salonstaff/shared';
import * as AppleAuthentication from 'expo-apple-authentication';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Keyboard, KeyboardAvoidingView, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { LinkLine, TermsLine } from '@/components/auth-links';
import { Button } from '@/components/button';
import { SocialButton } from '@/components/social-button';
import { ErrorBanner } from '@/components/state-views';
import { Text } from '@/components/text';
import { TextField } from '@/components/text-field';
import { Radius, Spacing } from '@/constants/theme';
import { useIsDark, useTheme } from '@/hooks/use-theme';
import { errorMessage, type OAuthProvider } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import {
  isAppleAvailable,
  isGoogleConfigured,
  ProviderUnavailableError,
  signInWithApple,
  signInWithGoogle,
} from '@/lib/social-auth';

/**
 * A salon's account (D-61): owners and managers sign up and sign in here with an email code,
 * Google or Apple, never a mobile. A first sign-in makes a salon's account, which then finds its
 * salon and claims it, or adds it (`salon-setup`). "Hiring for a salon" opens it to sign up; "Salon
 * sign in" to sign in: the same ways, worded for each. Job seekers' screen is linked quietly.
 */
export default function ForSalonsScreen() {
  const theme = useTheme();
  const dark = useIsDark();
  const router = useRouter();
  const { sendCode, signInWithOAuth, devLogin } = useAuth();
  const { intent } = useLocalSearchParams<{ intent?: 'signup' | 'signin' }>();
  const signingUp = intent === 'signup';

  const [email, setEmail] = useState('');
  const [emailError, setEmailError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [busy, setBusy] = useState<OAuthProvider | 'dev' | 'dev-new' | null>(null);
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

  async function emailCode() {
    // The keyboard's Go key and a second tap get here too.
    if (sending) return;
    setError(null);
    // The keyboard often leaves a space at the end; the shared rule checks before it trims.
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
      router.push({ pathname: '/verify-code', params: { email: address } });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSending(false);
    }
  }

  async function withProvider(provider: OAuthProvider) {
    setError(null);
    setBusy(provider);
    try {
      const credential = provider === 'apple' ? await signInWithApple() : await signInWithGoogle();
      // On success the auth guard swaps to the signed-in app.
      if (credential) await signInWithOAuth(provider, credential.idToken, credential.name);
    } catch (err) {
      setError(err instanceof ProviderUnavailableError ? err.message : errorMessage(err));
    } finally {
      setBusy(null);
    }
  }

  async function onDevLogin(fresh = false) {
    setError(null);
    setBusy(fresh ? 'dev-new' : 'dev');
    try {
      // A brand-new salon account each time, to walk its setup without a code.
      await devLogin('salon', fresh ? `salon-${Date.now().toString(36)}@salonstaff.test` : undefined);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(null);
    }
  }

  /** The job seeker's screen in place of this one, so going back and forth doesn't pile them up. */
  function toJobSeekers() {
    Keyboard.dismiss();
    router.replace({ pathname: '/sign-in', params: { intent: signingUp ? 'signup' : 'signin' } });
  }

  return (
    <SafeAreaView style={[styles.flex, { backgroundColor: theme.background }]} edges={['bottom']}>
      <KeyboardAvoidingView style={styles.flex} behavior="padding">
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={styles.intro}>
            <Text variant="hero" accessibilityRole="header">
              {signingUp ? 'Hiring for your salon' : 'Salon sign in'}
            </Text>
            <Text color="textSecondary">
              {signingUp
                ? 'Sign up with your email, Google or Apple. Then find your salon and claim it, or add it.'
                : 'For salon owners and managers: your email, Google or Apple.'}
            </Text>
          </View>

          <View style={styles.ways}>
            {showApple ? (
              <AppleAuthentication.AppleAuthenticationButton
                buttonType={
                  signingUp
                    ? AppleAuthentication.AppleAuthenticationButtonType.SIGN_UP
                    : AppleAuthentication.AppleAuthenticationButtonType.SIGN_IN
                }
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
                label={signingUp ? 'Continue with Google' : 'Sign in with Google'}
                onPress={() => void withProvider('google')}
                loading={busy === 'google'}
                disabled={busy === 'apple'}
              />
            ) : null}
            <TextField
              label="Email"
              value={email}
              onChangeText={(t) => {
                setEmail(t);
                if (emailError) setEmailError(null);
              }}
              placeholder="you@yoursalon.com.au"
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="email"
              keyboardType="email-address"
              textContentType="emailAddress"
              returnKeyType="go"
              onSubmitEditing={emailCode}
              error={emailError}
            />
            <ErrorBanner message={error} />
            <Button
              title="Email me a code"
              variant={showApple || showGoogle ? 'outline' : 'primary'}
              onPress={emailCode}
              loading={sending}
            />
          </View>

          <View style={styles.footer}>
            <LinkLine
              lead="Looking for work?"
              link={signingUp ? 'Sign up with your mobile' : 'Sign in with your mobile'}
              onPress={toJobSeekers}
            />
            <Text variant="caption" color="textMuted" style={styles.center}>
              Invited to help run a salon? Sign in here, then open the link in your invite.
            </Text>
          </View>

          {/* An email, Google or Apple account we don't know gets a new salon account. */}
          <TermsLine />

          {__DEV__ ? (
            <View style={[styles.dev, { borderColor: theme.border }]}>
              <Text variant="caption" color="textMuted">
                Development only: works against a local API.
              </Text>
              <Button
                title="Demo salon owner"
                variant="outline"
                size="sm"
                loading={busy === 'dev'}
                onPress={() => onDevLogin()}
              />
              <Button
                title="New salon account (setup)"
                variant="outline"
                size="sm"
                loading={busy === 'dev-new'}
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
  ways: { gap: Spacing.three },
  footer: { gap: Spacing.four, marginTop: Spacing.three },
  center: { textAlign: 'center' },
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
