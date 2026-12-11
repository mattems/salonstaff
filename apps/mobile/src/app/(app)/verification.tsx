import { BRAND } from '@salonstaff/shared';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import { File } from 'expo-file-system';
import { type CaptureResult, VericheckCapture } from '@vericheck/react-native';
import * as WebBrowser from 'expo-web-browser';
import { useNavigation, useRouter } from 'expo-router';
import { Fragment, useState } from 'react';
import {
  ActionSheetIOS,
  Alert,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { Icon } from '@/components/icon';
import { SegmentedControl } from '@/components/segmented-control';
import { ErrorBanner, ErrorView, LoadingView, StaleBanner } from '@/components/state-views';
import { RowDivider } from '@/components/swipe-row';
import { Text } from '@/components/text';
import { TextField } from '@/components/text-field';
import { VerificationBadge } from '@/components/verification-badge';
import { StatusPill, VerificationStep } from '@/components/verification-step';
import { DisplayFont, Spacing } from '@/constants/theme';
import { useRequest } from '@/hooks/use-request';
import { useKeyboardOffset } from '@/hooks/use-keyboard-offset';
import { useTheme } from '@/hooks/use-theme';
import {
  ApiProblem,
  api,
  errorMessage,
  type Checks,
  type Education,
  type IdentityTestOutcome,
  type RightToWorkInput,
  type SeekerProfile,
  type VerificationStatus,
} from '@/lib/api';
import { useAuth, useUser } from '@/lib/auth';
import { captureFetch } from '@/lib/capture-fetch';
import { VERIFY_RETURN_URL, vericheckCaptureBase } from '@/lib/config';
import { formatDate } from '@/lib/format';

const MAX_UPLOAD_BYTES = 8 * 1024 * 1024;
const UPLOAD_TYPES = ['application/pdf', 'image/jpeg', 'image/png'];

const canSubmit = (s: VerificationStatus) => s !== 'verified' && s !== 'pending';

export default function VerificationScreen() {
  const theme = useTheme();
  const router = useRouter();
  const keyboardOffset = useKeyboardOffset();
  const { refresh: refreshMe } = useAuth();
  const user = useUser();
  const hasProfile = !!user.profile;
  // Qualifications are the profile's education entries, each checked on its own.
  const { data, error, loading, refreshing, reload, refresh, setData } = useRequest(
    async () => {
      const [checks, profile] = await Promise.all([
        api.checks(),
        hasProfile ? api.profile() : Promise.resolve(null),
      ]);
      return {
        verification: checks.verification,
        checks: checks.checks,
        education: profile?.education ?? [],
      };
    },
    { refetchOnFocus: true },
  );

  function update(checks: Checks) {
    setData((prev) =>
      prev ? { ...prev, verification: checks.verification, checks: checks.checks } : prev,
    );
    void refreshMe();
  }

  // The checks this screen offers, for the count at the top.
  const showIdentity =
    !!data && (user.features.idCheck || data.verification.identity !== 'not_started');
  // Qualifications count only for someone who has any: without one there's nothing to verify, and
  // the count would sit one short for good.
  const hasQualifications =
    !!data && (data.education.length > 0 || data.verification.qualification !== 'not_started');
  const qualificationsDone = data
    ? data.education.length
      ? data.education.every((entry) => entry.verification?.status === 'verified')
      : data.verification.qualification === 'verified'
    : false;
  const steps = data
    ? [
        ...(showIdentity ? [data.verification.identity === 'verified'] : []),
        data.verification.rightToWork === 'verified',
        ...(hasQualifications ? [qualificationsDone] : []),
      ]
    : [];
  const done = steps.filter(Boolean).length;
  const allDone = steps.length > 0 && done === steps.length;

  if (loading && !data) return <LoadingView />;
  if (error && !data) return <ErrorView message={error} onRetry={reload} />;
  if (!data) return null;

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior="padding"
      keyboardVerticalOffset={keyboardOffset}>
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        contentInsetAdjustmentBehavior="automatic"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={refresh}
            tintColor={theme.brand}
            colors={[theme.brand]}
          />
        }>
        <StaleBanner message={error} onRetry={reload} />
        {/* How far along they are, in the serif, and what salons get to see (D-46). */}
        <View style={styles.intro}>
          {/* "Verified" is a check's status here; the badge below carries the one name for where
              they stand (Not verified yet, ID verified, Work-ready), as on Apply and the profile. */}
          {allDone ? (
            <Text variant="name">
              All checks{' '}
              <Text variant="name" style={styles.italic}>
                verified
              </Text>
            </Text>
          ) : (
            <Text variant="name">
              {done} of {steps.length} {steps.length === 1 ? 'check' : 'checks'} verified
            </Text>
          )}
          <VerificationBadge
            verification={data.verification}
            idCheckOffered={user.features.idCheck}
            compact
          />
          <Text color="textSecondary">
            {showIdentity
              ? 'That’s your badge: “Work-ready” once your ID and right to work are both verified. '
              : ''}
            Salons see your badge and each check’s verification ID, never your documents.
          </Text>
          <Text variant="small" color="textSecondary">
            Verification score{' '}
            <Text variant="smallStrong">{data.verification.score}/100</Text>: points for what’s
            verified, which salons see on your profile. Mobile 20, email 15, ID 30, right to work
            25, a qualification 10.
          </Text>
          <Pressable
            accessibilityRole="link"
            onPress={() => router.push('/how-we-verify')}
            hitSlop={8}
            style={({ pressed }) => [styles.link, pressed && styles.pressed]}>
            <Text variant="bodyStrong" color="brand">
              How we verify documents
            </Text>
            <Icon name="arrowRight" size={16} color={theme.brand} />
          </Pressable>
        </View>

        {/* Offered only while staff have it on (D-29), or for someone who already has one. */}
        {showIdentity && (
          <IdentityStep
            status={data.verification.identity}
            reference={data.verification.references.identity}
            verifiedAt={data.verification.identityVerifiedAt}
            hasProfile={hasProfile}
            onUpdated={update}
            onDone={async () => {
              await reload();
              await refreshMe();
            }}
          />
        )}
        <RightToWorkStep
          status={data.verification.rightToWork}
          reference={data.verification.references.rightToWork}
          verifiedAt={
            data.checks.find((c) => c.kind === 'right_to_work' && c.status === 'verified')
              ?.decidedAt ?? null
          }
          failedReason={failureReason(data.checks, (c) => c.kind === 'right_to_work')}
          declared={user.profile?.rightToWork}
          onUpdated={update}
        />
        <QualificationStep
          status={data.verification.qualification}
          hasProfile={hasProfile}
          education={data.education}
          checks={data.checks}
          onUpdated={async () => {
            await reload();
            await refreshMe();
          }}
        />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

/** A passed check: the verification ID salons see, and when it was verified. */
function Passed({ reference, at }: { reference?: string | null; at?: string | null }) {
  const parts = [
    reference ? `Verification ID ${reference}` : null,
    at ? `Verified ${formatDate(at)}` : null,
  ].filter(Boolean);
  if (!parts.length) return null;
  return (
    <Text variant="caption" color="textMuted" selectable>
      {parts.join(' · ')}
    </Text>
  );
}

/** Why the newest failed check among these didn't pass, as the person was told; null if not said. */
function failureReason(checks: Checks['checks'], fits: (check: Checks['checks'][number]) => boolean) {
  const failed = checks
    .filter((check) => check.status === 'failed' && fits(check))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return failed[0]?.message ?? null;
}

/**
 * A check that didn't pass: why, when the API says (it doesn't for an ID check), then what to try
 * (`brief` once the reason is there, else the usual causes), and how to reach a person.
 */
function FailedHelp({
  reason,
  brief,
  children,
}: {
  reason?: string | null;
  brief?: string;
  children: string;
}) {
  async function emailSupport() {
    try {
      await Linking.openURL(`mailto:${BRAND.supportEmail}`);
    } catch {
      Alert.alert('Email us', `Write to ${BRAND.supportEmail} and we’ll get back to you.`);
    }
  }
  return (
    <View style={styles.help}>
      {reason ? <Text variant="smallStrong">{reason}</Text> : null}
      <Text variant="small" color="textSecondary">
        {reason && brief ? brief : children}
      </Text>
      <Button
        title="Email support"
        icon="mail"
        variant="ghost"
        size="sm"
        onPress={emailSupport}
        style={styles.start}
      />
    </View>
  );
}

// ---------- (a) Identity ----------

/** Behind Vericheck's screens, which always use Vericheck's own colours. */
const CAPTURE_BACKGROUND = '#f6f7f9';
/** The webhook can take a moment: re-read the checks this often, this many times. */
const RESULT_POLL_MS = 2000;
const RESULT_POLLS = 5;

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Development builds only: how the check should end. The API's Vericheck test key passes every
 * photo and lets the app choose (`undefined` is its default, approved), or runs Vericheck's real
 * checks on the photos (`real`, still a test session). `null`: they cancelled.
 */
function chooseTestOutcome(): Promise<IdentityTestOutcome | undefined | null> {
  return new Promise((resolve) => {
    Alert.alert(
      'Test outcome',
      'Development build: how should this check end? (Needs the API’s Vericheck test key.)',
      [
        { text: 'Approved', onPress: () => resolve(undefined) },
        { text: 'Rejected', onPress: () => resolve('rejected') },
        { text: 'Retry once, then approved', onPress: () => resolve('retry') },
        { text: 'Real check', onPress: () => resolve('real') },
        { text: 'Cancel', style: 'cancel', onPress: () => resolve(null) },
      ],
      { cancelable: true, onDismiss: () => resolve(null) },
    );
  });
}

function IdentityStep({
  status,
  reference,
  verifiedAt,
  hasProfile,
  onUpdated,
  onDone,
}: {
  status: VerificationStatus;
  reference?: string;
  verifiedAt: string | null;
  hasProfile: boolean;
  onUpdated: (checks: Checks) => void;
  onDone: () => Promise<void>;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // This attempt's capture session. The token lives here only: never in route params, storage or
  // logs. Another try starts a new check.
  const [capture, setCapture] = useState<{
    baseUrl: string;
    token: string;
    fetch: typeof fetch;
  } | null>(null);
  // They left Vericheck's screens part way: the check stays pending on the server until that
  // session expires, but they can start again.
  const [left, setLeft] = useState(false);
  // "Check status" asked and it's still being checked: say so, or the tap seems to do nothing.
  const [asking, setAsking] = useState(false);
  const [stillPending, setStillPending] = useState(false);

  async function checkStatus() {
    setError(null);
    setStillPending(false);
    setAsking(true);
    try {
      const checks = await api.checks();
      onUpdated(checks);
      if (checks.verification.identity === 'pending') setStillPending(true);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setAsking(false);
    }
  }

  async function start() {
    setError(null);
    setStillPending(false);
    let testOutcome: IdentityTestOutcome | undefined;
    if (__DEV__) {
      const chosen = await chooseTestOutcome();
      if (chosen === null) return;
      testOutcome = chosen;
    }
    setBusy(true);
    try {
      const { url, captureToken } = await api.startIdentity(VERIFY_RETURN_URL, testOutcome);
      if (captureToken) {
        const baseUrl = vericheckCaptureBase(url);
        setCapture({ baseUrl, token: captureToken, fetch: captureFetch(baseUrl) });
        return;
      }
      // No Vericheck here (locally without a key): the mock page, in the browser.
      await WebBrowser.openAuthSessionAsync(url, VERIFY_RETURN_URL);
      // Whatever the browser result, the server is the source of truth.
      await onDone();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  /**
   * Vericheck's screens are done. What they say isn't the result (the app isn't trusted with it):
   * the server's answer is, once the webhook has arrived.
   */
  async function finished({ outcome }: CaptureResult) {
    setCapture(null);
    if (outcome === 'cancelled') {
      setLeft(true);
      return;
    }
    setLeft(false);
    setChecking(true);
    try {
      for (let i = 0; i < RESULT_POLLS; i++) {
        if (i > 0) await wait(RESULT_POLL_MS);
        const checks = await api.checks();
        onUpdated(checks);
        if (checks.verification.identity !== 'pending') break;
      }
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setChecking(false);
    }
  }

  const canStart = status !== 'verified' && (status !== 'pending' || left);
  const label =
    status === 'failed'
      ? 'Try again'
      : status === 'requires_input' || left
        ? 'Continue verification'
        : 'Verify my identity';

  return (
    <VerificationStep
      icon="identity"
      title="Identity"
      status={status}
      description={
        status === 'verified'
          ? undefined
          : checking
            ? 'Getting your result…'
            : left
              ? 'You left before it finished.'
              : status === 'pending'
                ? 'Usually takes a few minutes.'
                : status === 'expired'
                  ? 'Your name changed. Verify again with ID in your new name.'
                  : 'Driver licence or passport, plus a selfie. About 2 minutes.'
      }>
      {status === 'verified' ? <Passed reference={reference} at={verifiedAt} /> : null}
      {status === 'failed' && !checking ? (
        <FailedHelp>
          We couldn’t verify your ID. It’s usually a blurry or cropped photo, glare, an expired
          document, or a name that doesn’t match your profile. Check your name in Basics, then try
          again in good light.
        </FailedHelp>
      ) : null}
      <ErrorBanner message={error} />
      {checking ? (
        <Button title="Getting your result" variant="outline" loading onPress={() => {}} />
      ) : canStart && !hasProfile ? (
        <>
          <Text variant="small" color="textSecondary">
            Set up your profile first: we check the name on your ID against it.
          </Text>
          <Button title="Set up profile" onPress={() => router.push('/edit-profile')} />
        </>
      ) : canStart ? (
        <Button title={label} icon="shield" loading={busy} onPress={start} />
      ) : status === 'pending' ? (
        <>
          {stillPending ? (
            <Text variant="small" color="textSecondary" accessibilityLiveRegion="polite">
              Still being checked. We’ll let you know when it’s done.
            </Text>
          ) : null}
          <Button title="Check status" variant="outline" loading={asking} onPress={checkStatus} />
          {/* Closed part way (the app quit, say): a new check replaces it. */}
          <Button title="Start again" variant="ghost" size="sm" loading={busy} onPress={start} />
        </>
      ) : null}

      <Modal
        visible={capture !== null}
        animationType="slide"
        presentationStyle="fullScreen"
        onRequestClose={() => finished({ outcome: 'cancelled' })}>
        {capture ? (
          <SafeAreaView style={[styles.flex, { backgroundColor: CAPTURE_BACKGROUND }]}>
            <VericheckCapture
              baseUrl={capture.baseUrl}
              token={capture.token}
              fetch={capture.fetch}
              onFinish={finished}
            />
          </SafeAreaView>
        ) : null}
      </Modal>
    </VerificationStep>
  );
}

// ---------- (b) Right to work ----------

type Basis = RightToWorkInput['basis'];

const BASIS_OPTIONS: { value: Basis; label: string }[] = [
  { value: 'citizen', label: 'Citizen' },
  { value: 'permanent_resident', label: 'Resident' },
  { value: 'visa', label: 'Visa' },
];

/** What they told us on their profile, as the basis to check. */
function basisOf(declared: SeekerProfile['rightToWork'] | undefined): Basis {
  if (declared === 'permanent_resident') return 'permanent_resident';
  if (declared === 'visa_full' || declared === 'visa_limited') return 'visa';
  return 'citizen';
}

function RightToWorkStep({
  status,
  reference,
  verifiedAt,
  failedReason,
  declared,
  onUpdated,
}: {
  status: VerificationStatus;
  reference?: string;
  verifiedAt: string | null;
  failedReason: string | null;
  declared: SeekerProfile['rightToWork'] | undefined;
  onUpdated: (checks: Checks) => void;
}) {
  const [basis, setBasis] = useState<Basis>(() => basisOf(declared));
  const [visaGrantNumber, setVisaGrantNumber] = useState('');
  const [passportCountry, setPassportCountry] = useState('');
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    setError(null);
    const next: Record<string, string> = {};
    if (basis === 'visa') {
      if (!visaGrantNumber.trim()) next.visaGrantNumber = 'Enter your visa grant number';
      if (!passportCountry.trim()) next.passportCountry = 'Enter your passport country';
    }
    setErrors(next);
    if (Object.keys(next).length) return;

    const input: RightToWorkInput =
      basis === 'visa'
        ? { basis, visaGrantNumber: visaGrantNumber.trim(), passportCountry: passportCountry.trim() }
        : { basis };

    setBusy(true);
    try {
      onUpdated(await api.rightToWork(input));
    } catch (err) {
      if (err instanceof ApiProblem && err.errors.length) {
        setErrors(Object.fromEntries(err.errors.map((e) => [e.path, e.message])));
      }
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <VerificationStep
      icon="rightToWork"
      title="Right to work"
      status={status}
      description={
        status === 'verified'
          ? undefined
          : status === 'pending'
            ? 'Being checked. Your badge updates when it’s done.'
            : 'Visa holders are checked against VEVO.'
      }>
      {status === 'verified' ? <Passed reference={reference} at={verifiedAt} /> : null}
      {status === 'failed' ? (
        <FailedHelp
          reason={failedReason}
          brief="On a visa, check your details against your visa grant notice, then send them again.">
          We couldn’t confirm your work rights. On a visa, check the grant number and passport
          country against your visa grant notice, and that the visa lets you work, then send them
          again.
        </FailedHelp>
      ) : null}
      {canSubmit(status) ? (
        <View style={styles.form}>
          <SegmentedControl
            segments={BASIS_OPTIONS}
            value={basis}
            onChange={(next) => {
              setBasis(next);
              setErrors({});
            }}
            accessibilityLabel="Your work rights"
          />
          {errors.basis ? (
            <Text variant="caption" color="danger">
              {errors.basis}
            </Text>
          ) : null}
          {basis === 'visa' ? (
            <>
              <TextField
                label="Visa grant number"
                value={visaGrantNumber}
                onChangeText={setVisaGrantNumber}
                keyboardType="number-pad"
                hint="On your visa grant notice (13 digits)."
                error={errors.visaGrantNumber}
              />
              <TextField
                label="Passport country"
                value={passportCountry}
                onChangeText={setPassportCountry}
                placeholder="e.g. United Kingdom"
                autoComplete="country"
                error={errors.passportCountry}
              />
            </>
          ) : null}
          <ErrorBanner message={error} />
          <Button title="Check my work rights" onPress={submit} loading={busy} />
        </View>
      ) : null}
    </VerificationStep>
  );
}

// ---------- (c) Qualifications ----------

type PickedFile = { uri: string; name: string; size?: number };

/** A certificate can be sent for an entry that has none, or whose check needs another go. */
const canSendCertificate = (entry: Education) =>
  !entry.verification || canSubmit(entry.verification.status);

type CertificateSource = 'camera' | 'photos' | 'files';

/** Where the certificate comes from: a photo of it, one in their photos, or a file (a PDF). */
function askCertificateSource(): Promise<CertificateSource | null> {
  return new Promise((resolve) => {
    if (Platform.OS === 'ios') {
      ActionSheetIOS.showActionSheetWithOptions(
        {
          options: ['Take a photo', 'Choose from photos', 'Choose a file', 'Cancel'],
          cancelButtonIndex: 3,
        },
        (i) => resolve((['camera', 'photos', 'files'] as const)[i] ?? null),
      );
      return;
    }
    // Android's alert has room for three buttons, and one must be Cancel: its file chooser offers
    // photos as well as files (JPG and PNG are in UPLOAD_TYPES), so the two share a button.
    Alert.alert(
      'Send your certificate',
      'A clear photo or a PDF of the certificate.',
      [
        { text: 'Cancel', style: 'cancel', onPress: () => resolve(null) },
        { text: 'Choose a photo or file', onPress: () => resolve('files') },
        { text: 'Take a photo', onPress: () => resolve('camera') },
      ],
      { cancelable: true, onDismiss: () => resolve(null) },
    );
  });
}

async function pickCertificate(): Promise<PickedFile | { tooBig: true } | null> {
  const source = await askCertificateSource();
  if (!source) return null;
  if (source === 'files') {
    const result = await DocumentPicker.getDocumentAsync({
      type: UPLOAD_TYPES,
      copyToCacheDirectory: true,
      multiple: false,
    });
    if (result.canceled) return null;
    const asset = result.assets[0];
    if (!asset) return null;
    if (asset.size && asset.size > MAX_UPLOAD_BYTES) return { tooBig: true };
    return { uri: asset.uri, name: asset.name, size: asset.size };
  }
  // A photo, which the picker saves as a JPEG (the API takes JPG, PNG, WebP or HEIC too).
  const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.85 };
  let result: ImagePicker.ImagePickerResult;
  if (source === 'camera') {
    const { granted } = await ImagePicker.requestCameraPermissionsAsync();
    if (!granted) {
      throw new Error('Salon Staff can’t use the camera. Allow it in Settings, or choose a photo.');
    }
    result = await ImagePicker.launchCameraAsync(options);
  } else {
    result = await ImagePicker.launchImageLibraryAsync(options);
  }
  if (result.canceled) return null;
  const asset = result.assets[0];
  if (!asset) return null;
  if (asset.fileSize && asset.fileSize > MAX_UPLOAD_BYTES) return { tooBig: true };
  return { uri: asset.uri, name: asset.fileName ?? 'certificate.jpg', size: asset.fileSize };
}

const TOO_BIG = 'That file is over 8MB. Try a smaller scan or photo.';

function QualificationStep({
  status,
  hasProfile,
  education,
  checks,
  onUpdated,
}: {
  status: VerificationStatus;
  hasProfile: boolean;
  education: Education[];
  checks: Checks['checks'];
  onUpdated: () => Promise<void>;
}) {
  const router = useRouter();
  const navigation = useNavigation();

  // Each qualification is checked on its own, so the card says how many are verified rather than
  // "Verified" while one of them isn't.
  const verified = education.filter((entry) => entry.verification?.status === 'verified').length;
  const partly = verified > 0 && verified < education.length;
  const shown: VerificationStatus =
    education.length > 0 && verified === education.length
      ? 'verified'
      : partly
        ? education.some((entry) => entry.verification?.status === 'pending')
          ? 'pending'
          : 'not_started'
        : status === 'verified' && education.length > 0
          ? 'not_started'
          : status;

  /** Qualifications are added and deleted in Experience: back to it if that's where they came from. */
  function openExperience() {
    const state = navigation.getState();
    const previous = state ? state.routes[state.index - 1] : undefined;
    // Experience → Verify → here → back, rather than a second Experience on top of the first.
    if (previous?.name === 'profile/experience') router.back();
    else router.push('/profile/experience');
  }

  return (
    <VerificationStep
      icon="qualification"
      title="Qualifications"
      status={shown}
      pill={partly ? { label: `${verified} of ${education.length} verified`, tone: 'info' } : undefined}
      description={
        shown === 'verified'
          ? undefined
          : partly
            ? 'Send a certificate for each one you want verified.'
            : shown === 'pending'
              ? 'In review.'
              : 'Some jobs need a verified qualification.'
      }>
      {!hasProfile ? (
        <>
          <Text variant="small" color="textSecondary">
            Set up your profile first, then add your qualifications.
          </Text>
          <Button title="Set up profile" onPress={() => router.push('/edit-profile')} />
        </>
      ) : (
        <View style={styles.form}>
          {education.length ? (
            // Rows the full width of the card, through its padding.
            <View style={styles.rows}>
              {education.map((entry) => (
                <Fragment key={entry.id}>
                  <RowDivider />
                  <QualificationRow
                    entry={entry}
                    failedReason={failureReason(checks, (c) => c.educationId === entry.id)}
                    verifiedAt={
                      checks.find((c) => c.educationId === entry.id && c.status === 'verified')
                        ?.decidedAt ?? null
                    }
                    onUpdated={onUpdated}
                  />
                </Fragment>
              ))}
              <RowDivider />
            </View>
          ) : (
            <Text variant="small" color="textSecondary">
              No qualifications on your profile yet.
            </Text>
          )}
          {/* Added and deleted in one place, the profile; sent for checking here. */}
          <Button
            title={education.length ? 'Add or delete qualifications' : 'Add a qualification'}
            variant="outline"
            size="sm"
            onPress={openExperience}
          />
        </View>
      )}
    </VerificationStep>
  );
}

/** One qualification on the profile, with its check and a way to send its certificate. */
function QualificationRow({
  entry,
  verifiedAt,
  failedReason,
  onUpdated,
}: {
  entry: Education;
  verifiedAt: string | null;
  failedReason: string | null;
  onUpdated: () => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const check = entry.verification;
  // Where and when, or that there's nothing sent yet (the pill says the rest).
  const meta =
    [entry.institution, entry.year].filter(Boolean).join(' · ') ||
    (check ? null : 'No certificate sent');

  async function send() {
    setError(null);
    let picked: Awaited<ReturnType<typeof pickCertificate>>;
    try {
      picked = await pickCertificate();
    } catch (err) {
      setError(errorMessage(err));
      return;
    }
    if (!picked) return;
    if ('tooBig' in picked) {
      setError(TOO_BIG);
      return;
    }
    setBusy(true);
    try {
      await api.uploadQualification({ blob: new File(picked.uri), name: picked.name }, entry.id);
      await onUpdated();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={styles.entry}>
      <View style={styles.entryRow}>
        <View style={styles.flex}>
          <Text variant="smallStrong">{entry.qualification}</Text>
          {meta ? (
            <Text variant="caption" color="textMuted">
              {meta}
            </Text>
          ) : null}
        </View>
        {check ? <StatusPill status={check.status} /> : null}
      </View>
      {check?.status === 'verified' ? <Passed reference={check.reference} at={verifiedAt} /> : null}
      {check?.status === 'failed' ? (
        <FailedHelp
          reason={failedReason}
          brief="Once that’s sorted, send a clear, complete photo or PDF of the certificate.">
          We couldn’t verify this certificate. Send a clear, complete photo or PDF that shows your
          name, the qualification, who issued it and the year, matching what’s on your profile.
        </FailedHelp>
      ) : null}
      <ErrorBanner message={error} />
      {canSendCertificate(entry) ? (
        <Button
          title={check ? 'Send a new certificate' : 'Send certificate'}
          icon="upload"
          size="sm"
          variant="outline"
          loading={busy}
          onPress={send}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { paddingHorizontal: Spacing.five, paddingTop: Spacing.four, gap: Spacing.four, paddingBottom: Spacing.seven },
  intro: { gap: Spacing.two, marginBottom: Spacing.two },
  italic: { fontFamily: DisplayFont.italic },
  link: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one, alignSelf: 'flex-start', marginTop: Spacing.one },
  pressed: { opacity: 0.6 },
  form: { gap: Spacing.three },
  help: { gap: Spacing.one },
  start: { alignSelf: 'flex-start' },
  // Rows the card's full width, through its padding (Spacing.four + 2, verification-step.tsx).
  rows: { marginHorizontal: -(Spacing.four + 2) },
  entry: { gap: Spacing.two, paddingHorizontal: Spacing.four + 2, paddingVertical: Spacing.three },
  entryRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
});
