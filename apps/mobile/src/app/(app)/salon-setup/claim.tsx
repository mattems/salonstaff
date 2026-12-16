import { useRouter } from 'expo-router';
import { type ComponentRef, useRef, useState } from 'react';
import { Alert, Pressable, StyleSheet, type TextInput, View } from 'react-native';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { CodeInput, useResendCooldown } from '@/components/code-input';
import { Icon, type IconName } from '@/components/icon';
import { RadioList } from '@/components/radio-list';
import { SetupFrame } from '@/components/setup-screen';
import { ErrorBanner, ErrorView, LoadingView } from '@/components/state-views';
import { Text } from '@/components/text';
import { TextField } from '@/components/text-field';
import { Spacing } from '@/constants/theme';
import { useRequest } from '@/hooks/use-request';
import { useTheme } from '@/hooks/use-theme';
import {
  ApiProblem,
  api,
  type Claim,
  type ClaimMethod,
  type ClaimOptions,
  errorMessage,
  type StartClaim,
} from '@/lib/api';
import { useUser } from '@/lib/auth';
import { formatDate, givenName } from '@/lib/format';
import { type Listing, useSalonSetup } from '@/lib/salon-setup';
import { openSitePage } from '@/lib/site-page';

/**
 * Claiming a listed salon (D-22, D-36), as the website does it: a code to the listing's own email
 * or number (shown masked, typed in full), or Salon Staff checks. The business is told who asked,
 * by the account's name and phone. Once the code is in, the salon is theirs, or, when it already
 * has owners, one of them is asked to say yes (D-62).
 */
export default function ClaimSalonScreen() {
  const router = useRouter();
  const { listing } = useSalonSetup();
  if (!listing) {
    // Opened without a listing chosen (state lost): back to finding it.
    return (
      <ErrorView
        message="Find your salon again to claim it."
        onRetry={() => router.replace('/salon-setup/find')}
      />
    );
  }
  return <ClaimFlow listing={listing} />;
}

function ClaimFlow({ listing }: { listing: Listing }) {
  const router = useRouter();
  const { progress, finish } = useSalonSetup();
  const { data, error, loading, reload } = useRequest(() =>
    Promise.all([api.salon.claimOptions(listing.id), api.salon.myClaim(listing.id)]),
  );
  // The claim as it stands, once this screen has changed it (started, a new code, sent for checking).
  const [claim, setClaim] = useState<Claim | null | undefined>(undefined);
  const [lastStart, setLastStart] = useState<StartClaim | null>(null);
  const [startingAgain, setStartingAgain] = useState(false);

  if (loading && !data) return <LoadingView />;
  if (!data) return <ErrorView message={error ?? 'Couldn’t load this salon.'} onRetry={reload} />;
  const [options, mine] = data;
  const current = claim === undefined ? mine : claim;
  const step = progress('confirm');

  if (current?.status === 'approved') {
    return (
      <SetupFrame
        progress={step}
        title={`${listing.name} is yours`}
        subtitle="Add its logo and a cover photo next, so job seekers know it’s you."
        footer={
          <Button
            title="Continue"
            onPress={() =>
              router.replace({ pathname: '/salon-setup/pictures', params: { salonId: current.salonId } })
            }
          />
        }
      />
    );
  }
  if (current?.status === 'pending_owners') {
    return (
      <SetupFrame
        progress={step}
        back
        title={`We’ve asked ${listing.name}’s owners`}
        subtitle="It’s already managed on Salon Staff, so one of its owners needs to say yes. We’ll email you when they do. If none answers in a week, Salon Staff decide."
        footer={<Button title="Done" onPress={() => void finish()} />}
      />
    );
  }
  if (current?.status === 'pending_review') {
    return (
      <SetupFrame
        progress={step}
        back
        title="We’re checking your claim"
        subtitle={`We’re checking that you run ${listing.name}, usually within a working day, and may phone the business. We’ll email you when it’s decided.`}
        footer={<Button title="Done" onPress={() => void finish()} />}
      />
    );
  }
  if (current?.status === 'pending_email' && !startingAgain) {
    return (
      <EnterCode
        claim={current}
        listing={listing}
        codeAttempts={options.codeAttempts}
        onResend={
          lastStart
            ? async () => setClaim(await api.salon.startClaim(listing.id, lastStart))
            : undefined
        }
        onStartAgain={() => setStartingAgain(true)}
        onReview={async () => setClaim(await api.salon.reviewClaim(current.id))}
        onOwnersAsked={setClaim}
        onClaimed={(salonId) =>
          router.replace({ pathname: '/salon-setup/pictures', params: { salonId } })
        }
      />
    );
  }
  return (
    <StartClaimForm
      listing={listing}
      options={options}
      rejected={
        current?.status === 'rejected' && current.decisionNote !== 'Started again'
          ? (current.decisionNote ?? 'Check the details and try again.')
          : null
      }
      onStarted={(started, body) => {
        setClaim(started);
        setLastStart(body);
        setStartingAgain(false);
      }}
    />
  );
}

const METHODS: Record<
  ClaimMethod,
  { icon: IconName; title: string; detail: (sentTo: string | null) => string }
> = {
  email: {
    icon: 'mail',
    title: 'Email a code to the business',
    detail: (to) => `To ${to}, the email on the listing. You’ll type it in full.`,
  },
  phone: {
    icon: 'chat',
    title: 'Text a code to the salon’s mobile',
    detail: (to) => `To ${to}, the mobile on the listing. You’ll type it in full.`,
  },
  call: {
    icon: 'phone',
    title: 'Call the salon’s phone with a code',
    detail: (to) =>
      `We’ll ring ${to}, the number on the listing, and read out a code twice. Be by that phone.`,
  },
  review: {
    icon: 'people',
    title: 'Have Salon Staff check',
    detail: () =>
      'If you can’t get to the listing’s email or phone. It takes longer: we check that you run it, and may phone the business.',
  },
};

type StartErrors = Partial<Record<'abn' | 'contactName' | 'phone' | 'email' | 'listingPhone', string>>;

function StartClaimForm({
  listing,
  options,
  rejected,
  onStarted,
}: {
  listing: Listing;
  options: ClaimOptions;
  rejected: string | null;
  onStarted: (claim: Claim, body: StartClaim) => void;
}) {
  const theme = useTheme();
  const user = useUser();
  const { progress, businessId } = useSalonSetup();
  const [method, setMethod] = useState<ClaimMethod>(
    options.methods.find((m) => !m.unavailable)?.method ?? 'review',
  );
  const [abn, setAbn] = useState('');
  const [contactName, setContactName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [listingPhone, setListingPhone] = useState('');
  const [agreed, setAgreed] = useState(false);
  const [errors, setErrors] = useState<StartErrors>({});
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // The business is told who asked by the account's own name and phone; only what's missing is asked.
  const name = givenName(user.name);
  const knownPhone = user.contactPhone ?? '';
  const review = method === 'review';

  function explain() {
    Alert.alert(
      `Before you claim ${listing.name}`,
      [
        'Only the people who run a salon can manage it on Salon Staff.',
        '• You own or manage this business, or its owner has asked you to act for it.',
        '• The business is told it was you who asked. If it already has owners here, we email them once you’re one too.',
        '• You’re responsible for its page, its jobs and its team here, and for keeping its details right.',
        '• Claiming a business you don’t run breaks our terms: we can suspend or close your account.',
      ].join('\n\n'),
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Read the terms', onPress: () => openSitePage('/terms#hiring') },
        { text: 'I agree', onPress: () => setAgreed(true) },
      ],
    );
  }

  async function start() {
    if (busy) return;
    setProblem(null);
    if (!agreed) {
      setProblem('Confirm you run this business first.');
      return;
    }
    const body: StartClaim = {
      ...(abn.trim() ? { abn: abn.replace(/\s+/g, '') } : {}),
      ...(name ? {} : { contactName: contactName.trim() }),
      ...(knownPhone ? {} : { phone: phone.trim() }),
      ...(method === 'email' ? { email: email.trim() } : {}),
      ...(method === 'phone' || method === 'call' ? { listingPhone: listingPhone.trim() } : {}),
      // The business it joins once it's yours (D-76).
      businessId,
      method,
    };
    setErrors({});
    setBusy(true);
    try {
      onStarted(await api.salon.startClaim(listing.id, body), body);
    } catch (err) {
      if (err instanceof ApiProblem) {
        setErrors({
          abn: err.field('abn'),
          contactName: err.field('contactName'),
          phone: err.field('phone'),
          email: err.field('email'),
          listingPhone: err.field('listingPhone'),
        });
      }
      setProblem(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <SetupFrame
      progress={progress('confirm')}
      back
      title={`Claim ${listing.name}`}
      subtitle="How should we check it’s yours?"
      footer={
        <Button
          title={review ? 'Send for checking' : 'Send the code'}
          loading={busy}
          onPress={start}
        />
      }>
      {rejected ? <ErrorBanner message={`Your last claim wasn’t approved. ${rejected}`} /> : null}
      {options.claimed ? (
        <Card>
          <Text variant="bodyStrong">{listing.name} is already managed on Salon Staff</Text>
          <Text variant="small" color="textSecondary">
            Taken over the business? Claim it and its owners are asked to say yes. To join its team
            instead, ask an owner to invite you.
          </Text>
        </Card>
      ) : null}

      <RadioList
        options={options.methods.map(({ method: m, sentTo, unavailable }) => ({
          value: m,
          icon: METHODS[m].icon,
          label: METHODS[m].title,
          description: unavailable ?? METHODS[m].detail(sentTo),
          disabled: !!unavailable,
        }))}
        value={method}
        onChange={(m) => {
          setMethod(m);
          setErrors({});
        }}
      />
      {options.methods.length === 1 ? (
        <Text variant="caption" color="textMuted">
          This listing has no email or phone we can send a code to, so Salon Staff checks it.
        </Text>
      ) : null}
      {method === 'email' ? (
        <TextField
          label="The business’s email"
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="off"
          keyboardType="email-address"
          hint="Type the email on the listing in full. We send the code there."
          error={errors.email}
        />
      ) : null}
      {method === 'phone' || method === 'call' ? (
        <TextField
          key={method}
          label={method === 'phone' ? 'The salon’s mobile' : 'The salon’s phone number'}
          value={listingPhone}
          onChangeText={setListingPhone}
          keyboardType="phone-pad"
          autoComplete="off"
          hint={`Type the number on the listing in full${method === 'call' ? ', with its area code' : ''}. We ${method === 'phone' ? 'text' : 'call'} the code there.`}
          error={errors.listingPhone}
        />
      ) : null}

      <TextField
        label={review ? 'The business’s ABN' : 'The business’s ABN (optional)'}
        value={abn}
        onChangeText={setAbn}
        keyboardType="number-pad"
        maxLength={14}
        hint={
          review
            ? `Salon Staff checks it${options.abnOnFile ? ' against the one we have for this business' : ' on the Australian Business Register'}.`
            : options.abnOnFile
              ? 'It must match the one we have for this business.'
              : 'You can add it later under Salon details.'
        }
        error={errors.abn}
      />

      {name && knownPhone ? (
        <Text variant="small" color="textSecondary">
          Claiming as{' '}
          <Text variant="smallStrong">
            {name}, {knownPhone}
          </Text>
          . The business is told it was you who asked.
        </Text>
      ) : null}
      {name ? null : (
        <TextField
          label="Your name"
          value={contactName}
          onChangeText={setContactName}
          autoComplete="name"
          textContentType="name"
          hint="The business is told who asked."
          error={errors.contactName}
        />
      )}
      {knownPhone ? null : (
        <TextField
          label="Your phone"
          value={phone}
          onChangeText={setPhone}
          keyboardType="phone-pad"
          autoComplete="tel"
          textContentType="telephoneNumber"
          hint={
            name
              ? `Claiming as ${name}. The business is told who asked; Salon Staff may need to reach you.`
              : 'In case Salon Staff needs to reach you.'
          }
          error={errors.phone}
        />
      )}

      <View style={styles.notice}>
        <Icon name="shield" size={18} color={theme.textMuted} />
        <Text variant="caption" color="textMuted" style={styles.flex}>
          To keep salons safe, codes only go to the email and phone already on the listing, and the
          message says who asked.
        </Text>
      </View>

      <Pressable
        onPress={agreed ? () => setAgreed(false) : explain}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: agreed }}
        style={({ pressed }) => [styles.agree, { opacity: pressed ? 0.6 : 1 }]}>
        <Icon
          name={agreed ? 'done' : 'circle'}
          size={22}
          color={agreed ? theme.brand : theme.textMuted}
        />
        <Text variant="small" style={styles.flex}>
          I own or manage this business, or act for it
        </Text>
      </Pressable>
      <ErrorBanner message={problem} />
    </SetupFrame>
  );
}

/** "The code lasts 10 minutes." from when it was sent and when it stops working. */
function lasts(sentAt: string, expiresAt: string | null): string {
  if (!expiresAt) return '';
  const minutes = Math.round((Date.parse(expiresAt) - Date.parse(sentAt)) / 60_000);
  const span =
    minutes >= 120 ? `${Math.round(minutes / 60)} hours` : `${minutes} minute${minutes === 1 ? '' : 's'}`;
  return `The code lasts ${span}.`;
}

function EnterCode({
  claim,
  listing,
  codeAttempts,
  onResend,
  onStartAgain,
  onReview,
  onOwnersAsked,
  onClaimed,
}: {
  claim: Claim;
  listing: Listing;
  codeAttempts: number;
  /** Only when this screen started the claim (it knows what was sent). */
  onResend?: () => Promise<void>;
  onStartAgain: () => void;
  onReview: () => Promise<void>;
  /** The code was right, and the salon's owners are asked to say yes (D-62). */
  onOwnersAsked: (claim: Claim) => void;
  onClaimed: (salonId: string) => void;
}) {
  const { progress } = useSalonSetup();
  const [code, setCode] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState<'code' | 'resend' | 'review' | null>(null);
  const { cooldown, restart } = useResendCooldown();
  const codeRef = useRef<ComponentRef<typeof TextInput>>(null);
  const where =
    claim.sentTo ??
    (claim.via === 'phone'
      ? 'the salon’s mobile'
      : claim.via === 'call'
        ? 'the salon’s phone'
        : 'the business’s email');
  const title =
    claim.via === 'phone'
      ? `We’ve texted a code to ${where}`
      : claim.via === 'call'
        ? `We’re calling ${where} now`
        : `We’ve emailed a code to ${where}`;
  const help =
    claim.via === 'phone'
      ? 'Ask whoever has that phone for it if it isn’t yours.'
      : claim.via === 'call'
        ? 'Answer it: a recording reads out a 6-digit code, more than once.'
        : 'Check the spam folder too.';

  async function confirm(entered = code) {
    if (busy) return;
    if (!/^\d{6}$/.test(entered)) {
      setProblem('Enter the 6-digit code');
      return;
    }
    setProblem(null);
    setNotice(null);
    setBusy('code');
    try {
      const done = await api.salon.confirmClaim(claim.id, entered);
      if (done.salon) onClaimed(done.salon.id);
      else onOwnersAsked(done.claim);
    } catch (err) {
      const message =
        err instanceof ApiProblem
          ? [err.field('code') ?? err.message, err.hint].filter(Boolean).join('. ')
          : errorMessage(err);
      setProblem(message);
      if (!(err instanceof ApiProblem) || err.status !== 0) {
        setCode('');
        codeRef.current?.focus();
      }
      setBusy(null);
    }
  }

  async function other(kind: 'resend' | 'review', run: () => Promise<void>) {
    if (busy) return;
    setProblem(null);
    setNotice(null);
    setBusy(kind);
    try {
      await run();
      if (kind === 'resend') {
        restart();
        setNotice(claim.via === 'call' ? 'We’re calling again.' : 'We’ve sent a new code.');
      }
    } catch (err) {
      setProblem(errorMessage(err));
    } finally {
      setBusy(null);
    }
  }

  return (
    <SetupFrame
      progress={progress('confirm')}
      back
      title="Enter the code"
      subtitle={`${title}. Sent ${formatDate(claim.createdAt)}. ${help} ${lasts(claim.createdAt, claim.codeExpiresAt)}`.trim()}
      footer={
        <Button title={`Confirm ${listing.name}`} loading={busy === 'code'} onPress={() => confirm()} />
      }>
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
      <Text variant="caption" color="textMuted">
        {codeAttempts} tries, then start again.
      </Text>
      <ErrorBanner message={problem} />
      {notice ? (
        <Text variant="small" color="success">
          {notice}
        </Text>
      ) : null}
      <Text variant="small" color="textSecondary">
        Didn’t get it?
      </Text>
      {onResend ? (
        <Button
          title={
            cooldown > 0
              ? `${claim.via === 'call' ? 'Call again' : 'Send a new code'} in ${cooldown}s`
              : claim.via === 'call'
                ? 'Call again'
                : 'Send a new code'
          }
          variant="ghost"
          size="sm"
          disabled={cooldown > 0 || busy !== null}
          loading={busy === 'resend'}
          onPress={() => void other('resend', onResend)}
        />
      ) : (
        <Button
          title="Start again"
          variant="ghost"
          size="sm"
          disabled={busy !== null}
          onPress={onStartAgain}
        />
      )}
      <Button
        title="Ask Salon Staff to check instead"
        variant="ghost"
        size="sm"
        disabled={busy !== null}
        loading={busy === 'review'}
        onPress={() => void other('review', onReview)}
      />
    </SetupFrame>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  notice: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.two },
  agree: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    minHeight: 44,
  },
});
