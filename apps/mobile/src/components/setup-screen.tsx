import { useFocusEffect, useRouter } from 'expo-router';
import { type ReactNode, useCallback, useEffect, useState } from 'react';
import {
  Alert,
  BackHandler,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/icon';
import { Text } from '@/components/text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth';
import { useDeleteAccount } from '@/lib/delete-account';
import { formatMobile } from '@/lib/format';
import { type SetupStep, useSetup } from '@/lib/setup';

/** The steps once their profile is saved: each can be skipped, and Settings has the ways out. */
const AFTER_SAVING: SetupStep[] = ['photo', 'notifications', 'face-id'];

/**
 * One step of setting up a job seeker (D-24): back, a bar per step filled in ink up to this one and
 * "3 of 8", the question in the display serif, what they answer it with, and the buttons kept at
 * the bottom (above the keyboard). Until their profile is saved, each step also says who is signed
 * in, with the ways out (sign out, or delete the account): the wrong number, or someone who changed
 * their mind, would otherwise be stuck here (setup can't be swiped away).
 */
export function SetupScreen({
  step,
  ...rest
}: {
  step: SetupStep;
  title: string;
  subtitle?: string;
  children?: ReactNode;
  footer: ReactNode;
  /** Back within this step (the email's code, back to its address) instead of to the step before. */
  onBack?: () => void;
}) {
  const { steps } = useSetup();
  const index = steps.indexOf(step);
  return (
    <SetupFrame
      progress={{ index, total: steps.length }}
      back={index > 0}
      exit={!AFTER_SAVING.includes(step)}
      {...rest}
    />
  );
}

/**
 * The look of a setup step, for any of them: a salon's setup (D-61) and adding a mobile use it too.
 * `progress` draws the bars ("2 of 4"); `back` shows Back (`onBack`, or back a screen); `exit` says
 * who is signed in, with "Not you? Sign out" and "Delete account".
 */
export function SetupFrame({
  progress,
  title,
  subtitle,
  children,
  footer,
  onBack,
  back = false,
  exit = false,
}: {
  progress?: { index: number; total: number } | null;
  title: string;
  subtitle?: string;
  children?: ReactNode;
  footer: ReactNode;
  onBack?: () => void;
  back?: boolean;
  exit?: boolean;
}) {
  const theme = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user, signOut } = useAuth();
  const { deleting, confirmDelete } = useDeleteAccount();
  const signedInAs = user?.phoneNumber ? formatMobile(user.phoneNumber) : (user?.email ?? null);
  const other = user?.phoneNumber ? 'number' : 'account';

  // Android's back button does what the Back on screen does.
  useFocusEffect(
    useCallback(() => {
      if (!onBack) return;
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        onBack();
        return true;
      });
      return () => sub.remove();
    }, [onBack]),
  );

  function confirmSignOut() {
    Alert.alert(
      'Sign out?',
      signedInAs
        ? `You’re signed in as ${signedInAs}. Sign out to use a different ${other}.`
        : `Sign out to use a different ${other}.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Sign out', style: 'destructive', onPress: () => void signOut() },
      ],
    );
  }
  const [keyboardUp, setKeyboardUp] = useState(false);

  // With the keyboard up, the home indicator's gap is under it: no need for it twice. (Android
  // has no "will" events.)
  useEffect(() => {
    const ios = Platform.OS === 'ios';
    const show = Keyboard.addListener(ios ? 'keyboardWillShow' : 'keyboardDidShow', () =>
      setKeyboardUp(true),
    );
    const hide = Keyboard.addListener(ios ? 'keyboardWillHide' : 'keyboardDidHide', () =>
      setKeyboardUp(false),
    );
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  return (
    // Edge to edge on Android, the window doesn't shrink for the keyboard: pad on both platforms.
    <KeyboardAvoidingView
      style={[styles.flex, { backgroundColor: theme.background }]}
      behavior="padding">
      <View style={[styles.top, { paddingTop: insets.top + Spacing.two }]}>
        {back || onBack ? (
          <Pressable
            onPress={onBack ?? (() => router.back())}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel="Back"
            style={({ pressed }) => [
              styles.back,
              { backgroundColor: theme.surface, borderColor: theme.border, opacity: pressed ? 0.7 : 1 },
            ]}>
            <Icon name="chevronLeft" size={16} color={theme.text} />
          </Pressable>
        ) : (
          // No Back (a first step), but its room is kept so the bars don't move.
          <View style={styles.backSize} />
        )}
        {progress ? (
          <>
            <View
              style={styles.bars}
              accessible
              accessibilityLabel={`Step ${progress.index + 1} of ${progress.total}`}>
              {Array.from({ length: progress.total }, (_, i) => (
                <View
                  key={i}
                  style={[
                    styles.bar,
                    { backgroundColor: i <= progress.index ? theme.text : theme.border },
                  ]}
                />
              ))}
            </View>
            <Text
              variant="small"
              color="textSecondary"
              importantForAccessibility="no"
              accessibilityElementsHidden>
              {progress.index + 1} of {progress.total}
            </Text>
          </>
        ) : (
          <View style={styles.bars} />
        )}
      </View>

      <ScrollView
        style={styles.flex}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled">
        <View style={styles.intro}>
          <Text variant="hero" accessibilityRole="header">
            {title}
          </Text>
          {subtitle ? <Text color="textSecondary">{subtitle}</Text> : null}
        </View>
        {children}
        {exit ? (
          <View style={styles.exits}>
            <Pressable
              onPress={confirmSignOut}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={
                signedInAs ? `Signed in as ${signedInAs}. Not you? Sign out` : 'Not you? Sign out'
              }
              style={({ pressed }) => [styles.exit, { opacity: pressed ? 0.6 : 1 }]}>
              <Text variant="small" color="textSecondary">
                {signedInAs ? `Signed in as ${signedInAs}. ` : null}
                <Text variant="smallStrong" color="brand">
                  Not you? Sign out
                </Text>
              </Text>
            </Pressable>
            <Pressable
              onPress={confirmDelete}
              disabled={deleting}
              hitSlop={8}
              accessibilityRole="button"
              style={({ pressed }) => [styles.exit, { opacity: pressed || deleting ? 0.6 : 1 }]}>
              <Text variant="smallStrong" color="danger">
                {deleting ? 'Deleting…' : 'Delete account'}
              </Text>
            </Pressable>
          </View>
        ) : null}
      </ScrollView>

      <View
        style={[
          styles.footer,
          { paddingBottom: keyboardUp ? Spacing.three : Math.max(insets.bottom, Spacing.four) },
        ]}>
        {footer}
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    paddingHorizontal: Spacing.five,
    paddingBottom: Spacing.three,
  },
  backSize: { width: 36, height: 36 },
  back: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bars: { flex: 1, flexDirection: 'row', gap: Spacing.one, minHeight: 36, alignItems: 'center' },
  bar: { flex: 1, height: 3, borderRadius: Radius.pill },
  content: { padding: Spacing.five, paddingTop: Spacing.six, gap: Spacing.four },
  intro: { gap: Spacing.two + 2, marginBottom: Spacing.three },
  exits: { gap: Spacing.one },
  exit: { alignSelf: 'flex-start', justifyContent: 'center', minHeight: 32 },
  footer: { paddingHorizontal: Spacing.five, paddingTop: Spacing.three, gap: Spacing.two },
});
