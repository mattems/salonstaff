import { BRAND, VEVO_HELP_URL } from '@salonstaff/shared';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import { File } from 'expo-file-system';
import { type CaptureResult, VericheckCapture } from '@vericheck/react-native';
import { Image } from 'expo-image';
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
import { VerificationScore } from '@/components/verification-score';
import { StatusPill, StepCard, VerificationStep } from '@/components/verification-step';
import { Radius, Spacing } from '@/constants/theme';
import { useRequest } from '@/hooks/use-request';
import { useKeyboardOffset } from '@/hooks/use-keyboard-offset';
import { useTheme } from '@/hooks/use-theme';
import {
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
        myVevoAddress: checks.myVevoAddress,
        education: profile?.education ?? [],
      };
    },
    { refetchOnFocus: true },
  );

  function update(checks: Checks) {
    setData((prev) =>
      prev
        ? {
            ...prev,
            verification: checks.verification,
            checks: checks.checks,
            myVevoAddress: checks.myVevoAddress,
          }
        : prev,
    );
    void refreshMe();
  }

  // Offered only while staff have it on (D-29), or for someone who already has one.
  const showIdentity =
    !!data && (user.features.idCheck || data.verification.identity !== 'not_started');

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
        {/* The score and its points, one line on what salons see, and the how (D-52). */}
        <StepCard>
          <VerificationScore
            verification={data.verification}
            idCheckOffered={user.features.idCheck}
          />
          <Text variant="small" color="textSecondary">
            Salons see your score, never your documents.
          </Text>
          <Pressable
            accessibilityRole="link"
            onPress={() => router.push('/how-we-verify')}
            hitSlop={8}
            style={({ pressed }) => [styles.link, pressed && styles.pressed]}>
            <Text variant="smallStrong" color="brand">
              How we verify
            </Text>
            <Icon name="arrowRight" size={14} color={theme.brand} />
          </Pressable>
        </StepCard>

        {/* Offered only while staff have it on (D-29), or for someone who already has one. */}
        {showIdentity && user.features.idCheckMethod === 'manual' ? (
          <IdentityPhotosStep
            status={data.verification.identity}
            reference={data.verification.references.identity}
            verifiedAt={data.verification.identityVerifiedAt}
            hasProfile={hasProfile}
            failedReason={failureReason(data.checks, (c) => c.kind === 'identity')}
            onUpdated={update}
          />
        ) : showIdentity ? (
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
        ) : null}
        <RightToWorkStep
          status={data.verification.rightToWork}
          reference={data.verification.references.rightToWork}
          verifiedAt={
            data.checks.find((c) => c.kind === 'right_to_work' && c.status === 'verified')
              ?.decidedAt ?? null
          }
          failedReason={failureReason(data.checks, (c) => c.kind === 'right_to_work')}
          declared={user.profile?.rightToWork}
          name={user.profile ? `${user.profile.firstName} ${user.profile.lastName}` : null}
          myVevoAddress={data.myVevoAddress}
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
          We couldn’t verify your ID. Check your name in Basics matches it, then try again in good
          light.
        </FailedHelp>
      ) : null}
      <ErrorBanner message={error} />
      {checking ? (
        <Button title="Getting your result" variant="outline" loading onPress={() => {}} />
      ) : canStart && !hasProfile ? (
        <>
          <Text variant="small" color="textSecondary">
            Set up your profile first.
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

// ---------- (a) Identity, by photos (D-80) ----------

type IdPhotoKind = 'front' | 'selfie';
type IdPhoto = { uri: string; name: string };

const ID_PHOTOS: Record<IdPhotoKind, { title: string; hint: string; name: string }> = {
  front: {
    title: 'Your ID',
    hint: 'The front of a driver licence, passport or photo card, all of it in the photo. Cover the number with a finger if you like.',
    name: 'id.jpg',
  },
  selfie: {
    title: 'A selfie holding it',
    hint: 'The same ID next to your face, both clear.',
    name: 'selfie.jpg',
  },
};

/** Where an ID photo comes from: the camera (the front one for the selfie), or their photos. */
function askIdPhotoSource(kind: IdPhotoKind): Promise<'camera' | 'photos' | null> {
  const title = kind === 'front' ? 'A photo of your ID' : 'A selfie holding your ID';
  return new Promise((resolve) => {
    if (Platform.OS === 'ios') {
      ActionSheetIOS.showActionSheetWithOptions(
        { title, options: ['Take a photo', 'Choose from photos', 'Cancel'], cancelButtonIndex: 2 },
        (i) => resolve((['camera', 'photos'] as const)[i] ?? null),
      );
      return;
    }
    Alert.alert(
      title,
      undefined,
      [
        { text: 'Cancel', style: 'cancel', onPress: () => resolve(null) },
        { text: 'Choose from photos', onPress: () => resolve('photos') },
        { text: 'Take a photo', onPress: () => resolve('camera') },
      ],
      { cancelable: true, onDismiss: () => resolve(null) },
    );
  });
}

/** An ID photo, which the picker saves as a JPEG (the API takes JPG, PNG or WebP, not HEIC). */
async function pickIdPhoto(kind: IdPhotoKind): Promise<IdPhoto | { tooBig: true } | null> {
  const source = await askIdPhotoSource(kind);
  if (!source) return null;
  const options: ImagePicker.ImagePickerOptions = {
    mediaTypes: ['images'],
    quality: 0.85,
    ...(kind === 'selfie' ? { cameraType: ImagePicker.CameraType.front } : {}),
  };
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
  return { uri: asset.uri, name: ID_PHOTOS[kind].name };
}

/**
 * The ID check while it's done by photos (D-80): a photo of their ID and a selfie holding it,
 * sent together for our team to check. Both are deleted on the server once they decide.
 */
function IdentityPhotosStep({
  status,
  reference,
  verifiedAt,
  hasProfile,
  failedReason,
  onUpdated,
}: {
  status: VerificationStatus;
  reference?: string;
  verifiedAt: string | null;
  hasProfile: boolean;
  failedReason: string | null;
  onUpdated: (checks: Checks) => void;
}) {
  const theme = useTheme();
  const router = useRouter();
  const [photos, setPhotos] = useState<Partial<Record<IdPhotoKind, IdPhoto>>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function choose(kind: IdPhotoKind) {
    setError(null);
    try {
      const picked = await pickIdPhoto(kind);
      if (!picked) return;
      if ('tooBig' in picked) {
        setError('That photo is over 8MB. Take it again, or choose a smaller one.');
        return;
      }
      setPhotos((prev) => ({ ...prev, [kind]: picked }));
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function send() {
    const { front, selfie } = photos;
    if (!front || !selfie) return;
    setError(null);
    setBusy(true);
    try {
      const checks = await api.uploadIdentityPhotos(
        { blob: new File(front.uri), name: front.name },
        { blob: new File(selfie.uri), name: selfie.name },
      );
      setPhotos({});
      onUpdated(checks);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  const canSend = status !== 'verified' && status !== 'pending';
  return (
    <VerificationStep
      icon="identity"
      title="Identity"
      status={status}
      description={
        status === 'verified'
          ? undefined
          : status === 'pending'
            ? 'We’re checking your photos, usually within two business days.'
            : status === 'expired'
              ? 'Your name changed. Verify again with ID in your new name.'
              : 'A photo of your ID and a selfie holding it, checked by our team.'
      }>
      {status === 'verified' ? <Passed reference={reference} at={verifiedAt} /> : null}
      {status === 'failed' ? (
        <FailedHelp reason={failedReason} brief="You can send them again.">
          We couldn’t verify your ID. Check your name in Basics matches it, then take the photos
          again in good light.
        </FailedHelp>
      ) : null}
      <ErrorBanner message={error} />
      {canSend && !hasProfile ? (
        <>
          <Text variant="small" color="textSecondary">
            Set up your profile first.
          </Text>
          <Button title="Set up profile" onPress={() => router.push('/edit-profile')} />
        </>
      ) : canSend ? (
        <View style={styles.form}>
          {/* Rows the full width of the card, through its padding, like qualifications. */}
          <View style={styles.rows}>
            {(['front', 'selfie'] as const).map((kind) => {
              const photo = photos[kind];
              return (
                <Fragment key={kind}>
                  <RowDivider />
                  <View style={[styles.entry, styles.entryRow]}>
                    {photo ? (
                      <Image
                        source={{ uri: photo.uri }}
                        style={styles.thumb}
                        contentFit="cover"
                        accessibilityLabel={ID_PHOTOS[kind].title}
                      />
                    ) : (
                      <View style={[styles.thumb, { backgroundColor: theme.surfaceMuted }]}>
                        <Icon
                          name={kind === 'front' ? 'identity' : 'camera'}
                          size={20}
                          color={theme.textMuted}
                        />
                      </View>
                    )}
                    <View style={styles.flex}>
                      <Text variant="smallStrong">{ID_PHOTOS[kind].title}</Text>
                      <Text variant="caption" color="textMuted">
                        {ID_PHOTOS[kind].hint}
                      </Text>
                    </View>
                    <Button
                      title={photo ? 'Retake' : 'Add'}
                      size="sm"
                      variant="outline"
                      disabled={busy}
                      onPress={() => choose(kind)}
                    />
                  </View>
                </Fragment>
              );
            })}
            <RowDivider />
          </View>
          <Text variant="caption" color="textMuted">
            Only our team sees them. Both are deleted once we’ve decided, and salons never see them.
          </Text>
          <Button
            title="Send for checking"
            icon="upload"
            loading={busy}
            disabled={!photos.front || !photos.selfie}
            onPress={send}
          />
        </View>
      ) : null}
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

/**
 * Citizens and permanent residents send their basis for staff to check. A visa holder gets an
 * address of their own and emails their visa details to it from VEVO (D-08): no visa or passport
 * numbers here.
 */
function RightToWorkStep({
  status,
  reference,
  verifiedAt,
  failedReason,
  declared,
  name,
  myVevoAddress,
  onUpdated,
}: {
  status: VerificationStatus;
  reference?: string;
  verifiedAt: string | null;
  failedReason: string | null;
  declared: SeekerProfile['rightToWork'] | undefined;
  /** Their profile's name, which the VEVO email's must match (D-08). */
  name: string | null;
  myVevoAddress: string | null;
  onUpdated: (checks: Checks) => void;
}) {
  const [basis, setBasis] = useState<Basis>(() => basisOf(declared));
  const [changing, setChanging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const waiting = myVevoAddress !== null && status === 'requires_input';

  async function submit() {
    setError(null);
    setBusy(true);
    try {
      onUpdated(basis === 'visa' ? await api.startMyVevo() : await api.rightToWork({ basis }));
      setChanging(false);
    } catch (err) {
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
      pill={waiting ? { label: 'Waiting for your email', tone: 'warning' } : undefined}
      description={
        status === 'verified'
          ? undefined
          : status === 'pending'
            ? 'Being checked.'
            : waiting && !changing
              ? undefined
              : 'On a visa, you email your work rights to us from VEVO, the Australian Government’s visa check.'
      }>
      {status === 'verified' ? <Passed reference={reference} at={verifiedAt} /> : null}
      {status === 'failed' ? (
        <FailedHelp reason={failedReason} brief="You can send it again.">
          We couldn’t confirm your work rights. You can send it again.
        </FailedHelp>
      ) : null}
      {waiting && !changing ? (
        <MyVevoSteps
          address={myVevoAddress}
          name={name}
          onNotVisa={() => {
            setBasis('citizen');
            setChanging(true);
          }}
        />
      ) : canSubmit(status) ? (
        <View style={styles.form}>
          <SegmentedControl
            segments={BASIS_OPTIONS}
            value={basis}
            onChange={setBasis}
            accessibilityLabel="Your work rights"
          />
          {basis === 'visa' ? (
            <Text variant="small" color="textSecondary">
              We’ll give you an email address of your own. You send your visa details to it from
              the myVEVO app. We never ask for your visa or passport number.
            </Text>
          ) : null}
          <ErrorBanner message={error} />
          <Button
            title={basis === 'visa' ? 'Get my address' : 'Check my work rights'}
            onPress={submit}
            loading={busy}
          />
        </View>
      ) : null}
    </VerificationStep>
  );
}

/**
 * Where to send the VEVO email, and how. The name in it is matched with their profile's (D-08), so
 * they're told which name before they send.
 */
function MyVevoSteps({
  address,
  name,
  onNotVisa,
}: {
  address: string;
  name: string | null;
  onNotVisa: () => void;
}) {
  const theme = useTheme();
  const router = useRouter();
  const [copied, setCopied] = useState(false);

  async function copy() {
    await Clipboard.setStringAsync(address);
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setCopied(true);
  }

  return (
    <View style={styles.form}>
      <Text variant="small">Send your visa details to this address. It’s yours alone.</Text>
      <View style={[styles.address, { borderColor: theme.border, backgroundColor: theme.surface }]}>
        <Text variant="bodyStrong" selectable>
          {address}
        </Text>
      </View>
      <Button
        title={copied ? 'Copied' : 'Copy the address'}
        icon="copy"
        variant="outline"
        onPress={copy}
      />
      <Text variant="small">
        We’ll match the name in VEVO with the name on your profile
        {name ? (
          <>
            , <Text variant="smallStrong">{name}</Text>
          </>
        ) : null}
        . If they’re different (a nickname, say), change your profile to the name on your visa
        before you send it. A middle name can be left out.
      </Text>
      <Button
        title="Change my name"
        variant="ghost"
        size="sm"
        style={styles.start}
        onPress={() => router.push('/edit-profile')}
      />
      <View style={styles.help}>
        <Text variant="small">1. Open the myVEVO app and look up your visa.</Text>
        <Text variant="small">2. Tap Send Email, and paste this address as the recipient.</Text>
        <Text variant="small">3. We check your work rights. We’ll let you know when it’s done.</Text>
      </View>
      <Text variant="small" color="textSecondary">
        We only take emails sent from VEVO by the Department of Home Affairs, and delete yours once
        we’ve checked it.
      </Text>
      <Button
        title="How to email it from VEVO"
        icon="globe"
        variant="ghost"
        size="sm"
        style={styles.start}
        onPress={() => WebBrowser.openBrowserAsync(VEVO_HELP_URL)}
      />
      <Button
        title="Not on a visa?"
        variant="ghost"
        size="sm"
        style={styles.start}
        onPress={onNotVisa}
      />
    </View>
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
          brief="Then send a clear photo or PDF of it.">
          We couldn’t verify this certificate. Send a clear photo or PDF showing your name and the
          qualification.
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
  link: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one, alignSelf: 'flex-start' },
  pressed: { opacity: 0.6 },
  form: { gap: Spacing.three },
  address: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.three,
  },
  help: { gap: Spacing.one },
  start: { alignSelf: 'flex-start' },
  // Rows the card's full width, through its padding (Spacing.four + 2, verification-step.tsx).
  rows: { marginHorizontal: -(Spacing.four + 2) },
  entry: { gap: Spacing.two, paddingHorizontal: Spacing.four + 2, paddingVertical: Spacing.three },
  entryRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  thumb: {
    width: 56,
    height: 56,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
});
