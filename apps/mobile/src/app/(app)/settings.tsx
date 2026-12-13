import {
  BRAND,
  HELP_PATH,
  NOTIFICATION_TOPICS,
  PUSH_ONLY_TOPICS,
  type NotificationTopic,
} from '@salonstaff/shared';
import * as Application from 'expo-application';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import * as Device from 'expo-device';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  Platform,
  Pressable,
  Share,
  StyleSheet,
  View,
} from 'react-native';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { Icon } from '@/components/icon';
import { ListRow } from '@/components/list-row';
import { Screen } from '@/components/screen';
import { SegmentedControl } from '@/components/segmented-control';
import { ErrorBanner, StaleBanner } from '@/components/state-views';
import { RowDivider } from '@/components/swipe-row';
import { Switch } from '@/components/switch';
import { Text } from '@/components/text';
import { Spacing } from '@/constants/theme';
import { usePushStatus } from '@/hooks/use-push-status';
import { useRequest } from '@/hooks/use-request';
import { useTheme } from '@/hooks/use-theme';
import { api, errorMessage, type Me, type NotificationPreferences } from '@/lib/api';
import {
  APPEARANCE_CHOICES,
  type AppearanceChoice,
  savedAppearance,
  setAppearance,
} from '@/lib/appearance';
import { useAuth, useUser } from '@/lib/auth';
import { API_URL, SITE_URL } from '@/lib/config';
import { useBiometricLock } from '@/lib/biometric-lock';
import {
  PHONE_SETTINGS,
  type PushStatus,
  turnPushOff,
  turnPushOn,
} from '@/lib/push-notifications';
import { openSitePage } from '@/lib/site-page';

/**
 * Notifications, Face ID, light or dark, and which version this is (plus debug details in
 * development).
 */
export default function SettingsScreen() {
  const push = usePushStatus();
  return (
    <Screen>
      <PushCard {...push} />
      <NotificationsCard push={push.status} />
      <LockCard />
      <AppearanceCard />
      <HelpCard />
      <AboutCard />
      <DeleteAccountCard />
      {__DEV__ ? <DeveloperCard /> : null}
    </Screen>
  );
}

// ---------- Notifications ----------

/** Running in Expo Go rather than this app's own build. */
const isExpoGo = Constants.executionEnvironment === ExecutionEnvironment.StoreClient;

/**
 * Push notifications on this phone, on or off, above the topics. On asks iOS if it never has; once
 * someone has said no there the app can't ask again, so it opens the phone's settings. Off has the
 * API forget this phone, whatever the phone allows.
 */
function PushCard({ status, check }: { status: PushStatus | null; check: () => void }) {
  const { kind } = useUser();
  const [busy, setBusy] = useState(false);
  if (!status || status === 'unavailable') return null;

  async function change(on: boolean) {
    setBusy(true);
    try {
      if (on) await turnPushOn();
      else await turnPushOff();
    } catch (err) {
      Alert.alert('Couldn’t change that', errorMessage(err));
    } finally {
      setBusy(false);
      check();
    }
  }

  const why =
    kind === 'salon'
      ? 'Turn them on to hear the moment someone applies or writes back to your salon.'
      : 'Turn them on to hear the moment a salon writes to you.';
  // The main switch wins: the topics' Push switches only work while it's on.
  const caption = {
    on: 'The main switch for this phone. Each Push switch below works only while this is on.',
    off: `Off on this phone, so the Push switches below are off too. ${why}`,
    not_asked: why,
    blocked: `Turned off in ${PHONE_SETTINGS}. Turning this on opens them.`,
  }[status];

  return (
    <View style={styles.section}>
      <Card style={styles.list}>
        <Toggle label="Push notifications" value={status === 'on'} disabled={busy} onChange={change} />
      </Card>
      {caption ? (
        <Text variant="caption" color="textMuted">
          {caption}
        </Text>
      ) : null}
    </View>
  );
}

/** The topics of your kind of account (D-61): a job seeker's, or a salon's. */
function NotificationsCard({ push }: { push: PushStatus | null }) {
  const theme = useTheme();
  const user = useUser();
  const topics = NOTIFICATION_TOPICS.filter((topic) => topic.side === user.kind);
  const { data, error, loading, reload, setData } = useRequest(api.notificationPreferences);
  const [saving, setSaving] = useState(false);
  const router = useRouter();
  // An account made with a mobile has no email: nothing for the email switches to send to (D-24).
  const hasEmail = !!user.email;

  async function change(topic: NotificationTopic, channel: 'push' | 'email', on: boolean) {
    if (!data) return;
    const before = data;
    const next: NotificationPreferences = { ...data, [topic]: { ...data[topic], [channel]: on } };
    setData(() => next);
    setSaving(true);
    try {
      const saved = await api.saveNotificationPreferences(next);
      setData(() => saved);
    } catch (err) {
      setData(() => before);
      Alert.alert('Couldn’t save that', errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      {push === 'unavailable' ? (
        <Text variant="caption" color="textMuted">
          {Platform.OS === 'android' && !isExpoGo
            ? 'This build can’t receive pushes: it was made without Firebase’s google-services.json. Emails still come.'
            : 'Pushes need the installed app: Expo Go can’t receive them. Emails still come.'}
        </Text>
      ) : null}

      <StaleBanner message={data ? error : null} onRetry={reload} />
      {data ? (
        topics.map((topic) => (
          <View key={topic.value} style={styles.section}>
            <Text variant="overline" color="textMuted">
              {topic.label}
            </Text>
            <Card style={styles.list}>
              {/* With push notifications off on this phone, its switches can't send anything. */}
              <Toggle
                label="Push"
                accessibilityLabel={`${topic.label}: push notifications`}
                description={
                  push === 'on'
                    ? undefined
                    : push === 'unavailable'
                      ? 'This build can’t receive push notifications'
                      : 'Off: push notifications are off on this phone'
                }
                value={push === 'on' && data[topic.value].push}
                disabled={saving || push !== 'on'}
                onChange={(on) => change(topic.value, 'push', on)}
              />
              {/* Some only ever go by push (D-48): no email to switch. */}
              {PUSH_ONLY_TOPICS.includes(topic.value) ? null : (
                <>
                  <RowDivider />
                  <Toggle
                    label="Email"
                    accessibilityLabel={`${topic.label}: email`}
                    description={hasEmail ? undefined : 'Off: no email on your account yet'}
                    value={hasEmail && data[topic.value].email}
                    disabled={saving || !hasEmail}
                    onChange={(on) => change(topic.value, 'email', on)}
                  />
                </>
              )}
            </Card>
            {topic.value === 'new_jobs' ? (
              <Text variant="caption" color="textMuted">
                Uses the roles and travel distance on your profile.
              </Text>
            ) : null}
          </View>
        ))
      ) : (
        <View style={styles.section}>
          <Text variant="overline" color="textMuted">
            Notifications
          </Text>
          <Card>
            {error && !loading ? (
              <>
                <ErrorBanner message={error} />
                <Button title="Try again" size="sm" variant="outline" onPress={reload} />
              </>
            ) : (
              <ActivityIndicator color={theme.brand} />
            )}
          </Card>
        </View>
      )}
      {data && !hasEmail ? (
        <View style={styles.notice}>
          <Text variant="small" color="textSecondary">
            No email on your account yet.
          </Text>
          <Button
            title="Add an email"
            size="sm"
            variant="outline"
            onPress={() => router.push('/profile/security')}
          />
        </View>
      ) : null}
      <Text variant="caption" color="textMuted">
        {user.kind === 'salon'
          ? 'Team and claim notices, sign-in codes and security emails always come. Each job chooses who hears about its applicants.'
          : 'Sign-in codes and security emails always come.'}
      </Text>
    </>
  );
}

function Toggle({
  label,
  accessibilityLabel,
  description,
  value,
  disabled,
  onChange,
}: {
  label: string;
  /** What VoiceOver calls the switch, when the label alone ("Push") doesn't say what it's for. */
  accessibilityLabel?: string;
  /** Under the label: why the switch can't be used, say. */
  description?: string;
  value: boolean;
  disabled?: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <View style={styles.toggle}>
      <View style={styles.flex}>
        <Text>{label}</Text>
        {description ? (
          <Text variant="caption" color="textMuted">
            {description}
          </Text>
        ) : null}
      </View>
      <Switch
        value={value}
        disabled={disabled}
        onValueChange={onChange}
        accessibilityLabel={accessibilityLabel ?? label}
        accessibilityHint={description}
      />
    </View>
  );
}

// ---------- Face ID (D-21) ----------

function LockCard() {
  const { kind, enabled, setEnabled } = useBiometricLock();
  const [busy, setBusy] = useState(false);
  // They cancelled or it didn't recognise them: it stays off, and says so.
  const [notConfirmed, setNotConfirmed] = useState(false);
  if (!kind) return null;
  async function change(on: boolean) {
    setBusy(true);
    setNotConfirmed(false);
    try {
      const changed = await setEnabled(on);
      if (on && !changed) setNotConfirmed(true);
    } catch {
      if (on) setNotConfirmed(true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <View style={styles.section}>
      <Text variant="overline" color="textMuted">
        {kind}
      </Text>
      <Card style={styles.list}>
        <Toggle label={`Require ${kind}`} value={enabled} disabled={busy} onChange={change} />
      </Card>
      <Text variant="caption" color="textMuted">
        When you open the app, and after 5 minutes away.
      </Text>
      {notConfirmed ? (
        <Text variant="caption" color="danger" accessibilityLiveRegion="polite">
          {kind} wasn’t confirmed, so it’s still off. Turn it on to try again.
        </Text>
      ) : null}
    </View>
  );
}

// ---------- Appearance ----------

function AppearanceCard() {
  const [choice, setChoice] = useState<AppearanceChoice | null>(null);
  useEffect(() => {
    void savedAppearance().then(setChoice);
  }, []);
  if (!choice) return null;
  return (
    <View style={styles.section}>
      <Text variant="overline" color="textMuted">
        Appearance
      </Text>
      <SegmentedControl
        segments={APPEARANCE_CHOICES}
        value={choice}
        onChange={(next) => {
          setChoice(next);
          void setAppearance(next);
        }}
        accessibilityLabel="Appearance"
      />
    </View>
  );
}

// ---------- Help ----------

/**
 * The website's help page, the contact form (D-66) and the support address, as on the website's
 * footer.
 */
function HelpCard() {
  const user = useUser();
  const router = useRouter();
  async function emailSupport() {
    try {
      await Linking.openURL(`mailto:${BRAND.supportEmail}`);
    } catch {
      // No mail app set up on this phone.
      Alert.alert('Email us', `Write to ${BRAND.supportEmail} and we’ll get back to you.`);
    }
  }
  return (
    <View style={styles.section}>
      <Text variant="overline" color="textMuted">
        Help
      </Text>
      <Card style={styles.list}>
        <LinkRow label="Help and contact" onPress={() => openSitePage(HELP_PATH)} />
        <RowDivider />
        <LinkRow
          label="Contact us"
          onPress={() => router.push({ pathname: '/contact', params: { from: 'settings' } })}
        />
        <RowDivider />
        <LinkRow label="Email support" detail={BRAND.supportEmail} onPress={emailSupport} />
        {user.kind === 'seeker' ? (
          <>
            <RowDivider />
            <LinkRow label="How we verify documents" onPress={() => router.push('/how-we-verify')} />
          </>
        ) : null}
      </Card>
      <Text variant="caption" color="textMuted">
        Questions, a problem with the app, or a check that didn’t go through: write to us.
      </Text>
    </View>
  );
}

// ---------- About ----------

const version = Application.nativeApplicationVersion ?? Constants.expoConfig?.version ?? '?';
const build = Application.nativeBuildVersion;

function AboutCard() {
  return (
    <View style={styles.section}>
      <Text variant="overline" color="textMuted">
        About
      </Text>
      <Card style={styles.list}>
        <LinkRow
          label="Terms of use"
          onPress={() => openSitePage('/terms')}
        />
        <RowDivider />
        <LinkRow
          label="Privacy policy"
          onPress={() => openSitePage('/privacy')}
        />
      </Card>
      <Card>
        <Detail label="Version" value={build ? `${version} (${build})` : version} />
      </Card>
    </View>
  );
}

/** A row that opens something, padded like the switch rows above it. */
function LinkRow({
  label,
  detail,
  onPress,
}: {
  label: string;
  /** Under the label (the address it writes to). */
  detail?: string;
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="link"
      style={({ pressed }) => [styles.toggle, pressed && { opacity: 0.6 }]}>
      <View style={styles.flex}>
        <Text>{label}</Text>
        {detail ? (
          <Text variant="caption" color="textMuted">
            {detail}
          </Text>
        ) : null}
      </View>
      <Icon name="chevronRight" size={14} color={theme.textMuted} />
    </Pressable>
  );
}

// ---------- Development only ----------

function buildKind() {
  if (Constants.executionEnvironment === ExecutionEnvironment.StoreClient) return 'Expo Go';
  return __DEV__ ? 'Development build' : 'Release';
}

function DeveloperCard() {
  const user = useUser();
  const { status: push } = usePushStatus();
  const details: [string, string][] = [
    ['Build', buildKind()],
    ['API', API_URL],
    ['Website', SITE_URL],
    ['Bundle ID', Application.applicationId ?? '?'],
    ['Expo SDK', Constants.expoConfig?.sdkVersion ?? '?'],
    [
      'Device',
      `${Device.modelName ?? 'Unknown'} · ${Platform.OS === 'ios' ? 'iOS' : 'Android'} ${Platform.Version}`,
    ],
    ['Push', push ?? '?'],
    ['User', `${user.id} (${user.kind === 'salon' ? 'salon account' : 'job seeker'})`],
  ];
  const text = details.map(([label, value]) => `${label}: ${value}`).join('\n');
  return (
    <Card>
      <Text variant="subheading">Developer</Text>
      <Text variant="caption" color="textMuted">
        Only in development builds.
      </Text>
      {details.map(([label, value]) => (
        <Detail key={label} label={label} value={value} />
      ))}
      <Button
        title="Share these details"
        size="sm"
        variant="outline"
        onPress={() => Share.share({ message: `Salon Staff ${version}\n${text}` })}
      />
    </Card>
  );
}

/** "A", "A and B", "A, B and C". */
function listOf(names: string[]) {
  return names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : (names[0] ?? '');
}

/** What deleting the account does to each of their salons (`onAccountDeletion`), by name. */
function salonsOnDeletion(salons: Me['salons']) {
  const named = (fate: Me['salons'][number]['onAccountDeletion']) =>
    salons.filter((salon) => salon.onAccountDeletion === fate).map((salon) => salon.name);
  const deleted = named('deleted');
  const unclaimed = named('unclaimed');
  const kept = named('kept');
  const one = (names: string[]) => names.length === 1;
  return [
    deleted.length
      ? `${listOf(deleted)} will be deleted too, with ${one(deleted) ? 'its' : 'their'} jobs and applicants.`
      : null,
    unclaimed.length
      ? `${listOf(unclaimed)} ${one(unclaimed) ? 'goes back to being an unclaimed listing' : 'go back to being unclaimed listings'}.`
      : null,
    kept.length
      ? `${listOf(kept)} ${one(kept) ? 'stays with its other owners' : 'stay with their other owners'}, without you on the team.`
      : null,
  ]
    .filter(Boolean)
    .join(' ');
}

/** Deleting the account, kept at the end of Settings rather than on the Profile tab (D-43). */
function DeleteAccountCard() {
  const { signOut } = useAuth();
  const user = useUser();
  const [deleting, setDeleting] = useState(false);

  function confirmDelete() {
    const salons = salonsOnDeletion(user.salons);
    const what =
      user.kind === 'salon'
        ? 'Your account and photo are deleted for good'
        : 'Your account, profile, photos, verification records, applications, messages and saved jobs are deleted for good';
    Alert.alert(
      'Delete your account?',
      `${what}, and you’re signed out everywhere.${salons ? ` ${salons}` : ''} This can’t be undone.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete account',
          style: 'destructive',
          onPress: async () => {
            setDeleting(true);
            try {
              await api.deleteAccount();
              await signOut({ revoke: false });
            } catch (err) {
              setDeleting(false);
              Alert.alert('Couldn’t delete account', errorMessage(err));
            }
          },
        },
      ],
    );
  }

  return (
    <View style={styles.section}>
      <Text variant="overline" color="textMuted">
        Account
      </Text>
      <Card style={styles.rows}>
        <ListRow
          icon="trash"
          title={deleting ? 'Deleting…' : 'Delete account'}
          color="danger"
          onPress={deleting ? () => {} : confirmDelete}
        />
      </Card>
    </View>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.detail}>
      <Text variant="small" color="textSecondary">
        {label}
      </Text>
      <Text variant="small" selectable style={styles.value}>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  section: { gap: Spacing.two },
  notice: { gap: Spacing.two },
  // Rows run edge to edge; each row has its own padding.
  list: { padding: 0, gap: 0, overflow: 'hidden' },
  rows: { paddingVertical: Spacing.one, gap: 0 },
  toggle: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.three,
  },
  detail: { flexDirection: 'row', justifyContent: 'space-between', gap: Spacing.three },
  value: { flexShrink: 1, textAlign: 'right' },
});
