import {
  BRAND,
  CONTACT_FORM_LIMITS,
  CONTACT_PREFERENCES,
  CONTACT_SUBJECT_VALUES,
  CONTACT_SUBJECTS,
  type ContactPreference,
  type ContactSubject,
  contactMessageSchema,
} from '@salonstaff/shared';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  type ScrollViewInstance,
  StyleSheet,
  View,
} from 'react-native';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { FormToolbar } from '@/components/form-toolbar';
import { Icon } from '@/components/icon';
import { PickerField } from '@/components/picker-field';
import { SegmentedControl } from '@/components/segmented-control';
import { ErrorBanner } from '@/components/state-views';
import { Text } from '@/components/text';
import { TextField } from '@/components/text-field';
import { Spacing } from '@/constants/theme';
import { useDiscardPrompt } from '@/hooks/use-discard-prompt';
import { useKeyboardOffset } from '@/hooks/use-keyboard-offset';
import { useTheme } from '@/hooks/use-theme';
import { ApiProblem, api, errorWithHint } from '@/lib/api';
import { useUser } from '@/lib/auth';
import { issuesOf, type FieldErrors } from '@/lib/form-errors';
import { formatAuMobile } from '@/lib/format';
import { countHint } from '@/lib/profile-details';

const isSubject = (value: unknown): value is ContactSubject =>
  typeof value === 'string' && (CONTACT_SUBJECT_VALUES as readonly string[]).includes(value);

/** +61412345678 as 0412 345 678, and a landline as 03 9876 5432, for the field (as the website). */
function localPhone(phone: string | null | undefined): string {
  if (!phone) return '';
  const landline = phone.match(/^\+61([2378])(\d{4})(\d{4})$/);
  return landline ? `0${landline[1]} ${landline[2]} ${landline[3]}` : formatAuMobile(phone);
}

const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? '';

/** A number or address that shouldn't break across lines at its spaces or hyphens. */
const unbroken = (text: string) => text.replace(/ /g, '\u00a0').replace(/-/g, '\u2011');

/** Who it was from and how we'll reply, for the sent screen. */
interface Sent {
  name: string;
  by: ContactPreference;
  to: string;
}

/**
 * The contact form (D-66), as a sheet: a message to our support inbox through POST /v1/contact,
 * the website's form too. Name, email and phone come from the account. The app sends no Origin, so
 * there's no Turnstile; the API caps each account instead. `subject` chooses what it's about, and
 * `from` names the screen it was opened from (`page`, for support: `app:settings`).
 */
export default function ContactScreen() {
  const params = useLocalSearchParams<{ subject?: string; from?: string }>();
  const router = useRouter();
  const theme = useTheme();
  const keyboardOffset = useKeyboardOffset();
  const user = useUser();
  const [initial] = useState(() => ({
    subject: isSubject(params.subject) ? params.subject : undefined,
    name: user.name,
    email: user.email ?? '',
    phone: localPhone(user.phoneNumber ?? user.contactPhone),
  }));
  const [subject, setSubject] = useState<ContactSubject | undefined>(initial.subject);
  const [name, setName] = useState(initial.name);
  const [email, setEmail] = useState(initial.email);
  const [phone, setPhone] = useState(initial.phone);
  // A job seeker's account made with a mobile has no email until they add one.
  const [by, setBy] = useState<ContactPreference>(
    !initial.email && initial.phone ? 'phone' : 'email',
  );
  const [message, setMessage] = useState('');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [problem, setProblem] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState<Sent | null>(null);
  const scroller = useRef<ScrollViewInstance>(null);
  const changed =
    !!message.trim() ||
    subject !== initial.subject ||
    name !== initial.name ||
    email !== initial.email ||
    phone !== initial.phone;
  useDiscardPrompt(changed && !sending && !sent);

  async function send() {
    setProblem(null);
    const parsed = contactMessageSchema.safeParse({
      subject,
      name,
      email,
      phone,
      preferredContact: by,
      message,
      page: `app:${params.from ?? 'settings'}`,
    });
    if (!parsed.success) {
      setErrors(issuesOf(parsed.error.issues));
      return;
    }
    setErrors({});
    setSending(true);
    try {
      await api.sendContactMessage(parsed.data);
      const body = parsed.data;
      setSent({
        name: body.name,
        by: body.preferredContact,
        to: unbroken(
          (body.preferredContact === 'phone' ? localPhone(body.phone) : body.email) ?? '',
        ),
      });
    } catch (err) {
      if (err instanceof ApiProblem && err.errors.length) {
        setErrors(Object.fromEntries(err.errors.map((e) => [e.path, e.message])));
      }
      // Too many messages (429) or the email couldn't go (502): the API's hint says what to do.
      setProblem(errorWithHint(err));
    } finally {
      setSending(false);
    }
  }

  // As the Apply sheet's: a big tick, what happened, and Done.
  if (sent) {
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
          Message sent
        </Text>
        <Text color="textSecondary" style={styles.center}>
          {`Thanks${sent.name ? `, ${firstName(sent.name)}` : ''}. We’ll ${
            sent.by === 'phone' ? `call or text you on ${sent.to}` : `reply by email to ${sent.to}`
          }.`}
        </Text>
        <Button title="Done" onPress={() => router.back()} style={styles.stretch} />
      </View>
    );
  }

  return (
    // As the Apply sheet: iOS keeps the message clear of the keyboard with the scroll view's own
    // inset (it's the last field, and the inset scrolls it into view); Android needs the padding.
    <KeyboardAvoidingView
      style={styles.flex}
      behavior="padding"
      keyboardVerticalOffset={keyboardOffset}
      enabled={Platform.OS === 'android'}>
      <ScrollView
        ref={scroller}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        contentInsetAdjustmentBehavior="automatic"
        automaticallyAdjustKeyboardInsets>
        <FormToolbar
          title="Send"
          cancel
          ready={!!subject && !!message.trim()}
          busy={sending}
          onSave={() => void send()}
        />
        <Text variant="small" color="textSecondary">
          {`Questions, problems or ideas: write to the ${BRAND.name} team.`}
        </Text>
        <ErrorBanner message={problem} />
        <Card>
          <PickerField
            label="What’s it about?"
            value={subject}
            options={CONTACT_SUBJECTS}
            onChange={setSubject}
            placeholder="Choose one"
            error={errors.subject}
          />
          <TextField
            label="Your name"
            value={name}
            onChangeText={setName}
            autoComplete="name"
            textContentType="name"
            maxLength={100}
            error={errors.name}
          />
          <TextField
            label="Email"
            value={email}
            onChangeText={setEmail}
            keyboardType="email-address"
            autoComplete="email"
            textContentType="emailAddress"
            autoCapitalize="none"
            autoCorrect={false}
            maxLength={254}
            error={errors.email}
          />
          <TextField
            label="Phone"
            value={phone}
            onChangeText={setPhone}
            keyboardType="phone-pad"
            autoComplete="tel"
            textContentType="telephoneNumber"
            maxLength={30}
            error={errors.phone}
          />
          <View style={styles.choice}>
            <Text variant="smallStrong" color="textSecondary">
              How should we get back to you?
            </Text>
            <SegmentedControl
              segments={CONTACT_PREFERENCES}
              value={by}
              onChange={setBy}
              accessibilityLabel="How should we get back to you?"
            />
          </View>
          <TextField
            label="Message"
            value={message}
            onChangeText={(text) => {
              setMessage(text);
              // The message is the last field: as it's written, keep the end of the form above the
              // keyboard (the scroll view's inset only brings the field into view when it's focused).
              requestAnimationFrame(() => scroller.current?.scrollToEnd());
            }}
            multiline
            maxLength={CONTACT_FORM_LIMITS.messageMax}
            hint={countHint(message, CONTACT_FORM_LIMITS.messageMax)}
            error={errors.message}
          />
        </Card>
        <Text variant="caption" color="textMuted">
          {`It goes to our support inbox, with your account so we know who wrote. Or email ${BRAND.supportEmail}.`}
        </Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  // As `Screen`: the style guide's 24px side margins.
  content: {
    paddingHorizontal: Spacing.five,
    paddingTop: Spacing.four,
    gap: Spacing.four,
    paddingBottom: Spacing.seven,
  },
  choice: { gap: Spacing.two },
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
