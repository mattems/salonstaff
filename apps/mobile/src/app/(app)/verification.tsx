import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import { type CaptureResult, VericheckCapture } from '@vericheck/react-native';
import * as WebBrowser from 'expo-web-browser';
import { useRouter } from 'expo-router';
import { educationSchema } from '@salonstaff/shared';
import { Fragment, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { Icon } from '@/components/icon';
import { SegmentedControl } from '@/components/segmented-control';
import { ErrorBanner, ErrorView, LoadingView } from '@/components/state-views';
import { RowDivider } from '@/components/swipe-row';
import { Text } from '@/components/text';
import { TextField } from '@/components/text-field';
import { StatusPill, VerificationStep } from '@/components/verification-step';
import { Radius, Spacing } from '@/constants/theme';
import { useRequest } from '@/hooks/use-request';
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

const MAX_UPLOAD_BYTES = 8 * 1024 * 1024;
const UPLOAD_TYPES = ['application/pdf', 'image/jpeg', 'image/png'];

const canSubmit = (s: VerificationStatus) => s !== 'verified' && s !== 'pending';

export default function VerificationScreen() {
  const theme = useTheme();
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
      return { verification: checks.verification, education: profile?.education ?? [] };
    },
    { refetchOnFocus: true },
  );

  function update(checks: Checks) {
    setData((prev) => (prev ? { ...prev, verification: checks.verification } : prev));
    void refreshMe();
  }

  if (loading && !data) return <LoadingView />;
  if (error && !data) return <ErrorView message={error} onRetry={reload} />;
  if (!data) return null;

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 100 : 0}>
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
        <View style={[styles.why, { backgroundColor: theme.brandSoft }]}>
          <Icon name="shield" size={22} color={theme.brand} />
          <Text variant="small" color="textSecondary" style={styles.flex}>
            Salons trust verified people. Your documents are never shown to salons.
          </Text>
        </View>

        {/* Offered only while staff have it on (D-29), or for someone who already has one. */}
        {(user.features.idCheck || data.verification.identity !== 'not_started') && (
          <IdentityStep
            status={data.verification.identity}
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
          declared={user.profile?.rightToWork}
          onUpdated={update}
        />
        <QualificationStep
          status={data.verification.qualification}
          hasProfile={hasProfile}
          education={data.education}
          onUpdated={async () => {
            await reload();
            await refreshMe();
          }}
        />
      </ScrollView>
    </KeyboardAvoidingView>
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
  hasProfile,
  onUpdated,
  onDone,
}: {
  status: VerificationStatus;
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

  async function start() {
    setError(null);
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
          <Button title="Check status" variant="outline" onPress={onDone} />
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
  declared,
  onUpdated,
}: {
  status: VerificationStatus;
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

async function pickCertificate(): Promise<PickedFile | { tooBig: true } | null> {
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

const TOO_BIG = 'That file is over 8MB. Try a smaller scan or photo.';

function QualificationStep({
  status,
  hasProfile,
  education,
  onUpdated,
}: {
  status: VerificationStatus;
  hasProfile: boolean;
  education: Education[];
  onUpdated: () => Promise<void>;
}) {
  const router = useRouter();
  const [adding, setAdding] = useState(false);

  return (
    <VerificationStep
      icon="qualification"
      title="Qualifications"
      status={status}
      description={
        status === 'verified'
          ? undefined
          : status === 'pending'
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
                  <QualificationRow entry={entry} onUpdated={onUpdated} />
                </Fragment>
              ))}
              <RowDivider />
            </View>
          ) : null}
          {adding || education.length === 0 ? (
            <AddQualification
              existing={education}
              onCancel={education.length ? () => setAdding(false) : undefined}
              onUpdated={async () => {
                setAdding(false);
                await onUpdated();
              }}
            />
          ) : (
            <Button
              title="Add a qualification"
              variant="ghost"
              size="sm"
              onPress={() => setAdding(true)}
            />
          )}
        </View>
      )}
    </VerificationStep>
  );
}

/** One qualification on the profile, with its check and a way to send its certificate. */
function QualificationRow({ entry, onUpdated }: { entry: Education; onUpdated: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const check = entry.verification;
  // Where and when, or that there's nothing sent yet (the pill says the rest).
  const meta =
    [entry.institution, entry.year].filter(Boolean).join(' · ') ||
    (check ? null : 'No certificate sent');

  async function send() {
    setError(null);
    const picked = await pickCertificate();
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
      {check?.reference ? (
        <Text variant="caption" color="textMuted">
          Verification ID {check.reference}
        </Text>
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

/** A new qualification (an education entry) and its certificate, sent together. */
function AddQualification({
  existing,
  onCancel,
  onUpdated,
}: {
  existing: Education[];
  onCancel?: () => void;
  onUpdated: () => Promise<void>;
}) {
  const theme = useTheme();
  const [title, setTitle] = useState('');
  const [institution, setInstitution] = useState('');
  const [year, setYear] = useState('');
  const [file, setFile] = useState<PickedFile | null>(null);
  const [errors, setErrors] = useState<{ title?: string; year?: string; file?: string }>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function pick() {
    setErrors((e) => ({ ...e, file: undefined }));
    const picked = await pickCertificate();
    if (!picked) return;
    if ('tooBig' in picked) setErrors((e) => ({ ...e, file: TOO_BIG }));
    else setFile(picked);
  }

  async function save() {
    setError(null);
    const next: typeof errors = {};
    const parsed = educationSchema.safeParse({ qualification: title, institution, year });
    if (!title.trim()) next.title = 'Add its name, e.g. Cert III in Hairdressing';
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        if (issue.path[0] === 'year') next.year ??= issue.message;
      }
    }
    if (!file) next.file = 'Choose a PDF, JPG or PNG';
    setErrors(next);
    if (next.title || next.year || next.file || !file || !parsed.success) return;

    setBusy(true);
    try {
      const before = new Set(existing.map((e) => e.id));
      const profile = await api.addEducation(parsed.data);
      const added = profile.education.find((e) => !before.has(e.id));
      if (added) {
        await api.uploadQualification({ blob: new File(file.uri), name: file.name }, added.id);
      }
      await onUpdated();
    } catch (err) {
      if (err instanceof ApiProblem && err.errors.length) {
        setErrors({
          title: err.field('qualification'),
          year: err.field('year'),
          file: err.field('file'),
        });
      }
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={styles.form}>
      <TextField
        label="Qualification or course"
        value={title}
        onChangeText={(t) => {
          setTitle(t);
          setErrors((e) => ({ ...e, title: undefined }));
        }}
        placeholder="e.g. Cert III in Hairdressing"
        maxLength={120}
        error={errors.title}
      />
      <View style={styles.row}>
        <View style={styles.grow2}>
          <TextField
            label="Where (optional)"
            value={institution}
            onChangeText={setInstitution}
            placeholder="TAFE NSW"
            maxLength={120}
          />
        </View>
        <View style={styles.flex}>
          <TextField
            label="Year"
            value={year}
            onChangeText={(v) => {
              setYear(v.replace(/\D/g, ''));
              setErrors((e) => ({ ...e, year: undefined }));
            }}
            keyboardType="number-pad"
            maxLength={4}
            error={errors.year}
          />
        </View>
      </View>
      <View
        style={[
          styles.file,
          { borderColor: errors.file ? theme.danger : theme.border, backgroundColor: theme.surfaceMuted },
        ]}>
        <Icon name="upload" size={20} color={theme.textSecondary} />
        <View style={styles.flex}>
          <Text variant="smallStrong" numberOfLines={1}>
            {file ? file.name : 'No certificate chosen'}
          </Text>
          <Text variant="caption" color={errors.file ? 'danger' : 'textMuted'}>
            {errors.file ??
              (file?.size ? `${(file.size / 1024 / 1024).toFixed(1)} MB` : 'PDF, JPG or PNG')}
          </Text>
        </View>
        <Button title={file ? 'Change' : 'Choose'} size="sm" variant="outline" onPress={pick} />
      </View>
      <ErrorBanner message={error} />
      <Button title="Add and send" onPress={save} loading={busy} />
      {onCancel ? <Button title="Cancel" variant="ghost" size="sm" onPress={onCancel} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { padding: Spacing.four, gap: Spacing.four, paddingBottom: Spacing.seven },
  why: {
    flexDirection: 'row',
    gap: Spacing.three,
    padding: Spacing.four,
    borderRadius: Radius.lg,
  },
  grow2: { flex: 2 },
  row: { flexDirection: 'row', gap: Spacing.three },
  form: { gap: Spacing.three },
  rows: { marginHorizontal: -Spacing.four },
  entry: { gap: Spacing.two, paddingHorizontal: Spacing.four, paddingVertical: Spacing.three },
  entryRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  file: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    padding: Spacing.three,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderStyle: 'dashed',
  },
});
