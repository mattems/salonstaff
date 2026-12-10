import { NOTIFICATION_TOPICS, type NotificationTopic } from '@salonstaff/shared';
import * as Application from 'expo-application';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import * as Device from 'expo-device';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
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
import { ErrorBanner } from '@/components/state-views';
import { RowDivider } from '@/components/swipe-row';
import { Switch } from '@/components/switch';
import { Text } from '@/components/text';
import { Spacing } from '@/constants/theme';
import { usePushStatus } from '@/hooks/use-push-status';
import { useRequest } from '@/hooks/use-request';
import { useTheme } from '@/hooks/use-theme';
import { api, errorMessage, type NotificationPreferences } from '@/lib/api';
import {
  APPEARANCE_CHOICES,
  type AppearanceChoice,
  savedAppearance,
  setAppearance,
} from '@/lib/appearance';
import { useAuth, useUser } from '@/lib/auth';
import { API_URL, SITE_URL } from '@/lib/config';
import { useBiometricLock } from '@/lib/biometric-lock';
import { sidesOf, useMode } from '@/lib/mode';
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
  const { mode } = useMode();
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
    mode === 'salon'
      ? 'Turn them on to hear the moment someone applies or writes back to your salon.'
      : 'Turn them on to hear the moment a salon writes to you.';
  const caption = {
    on: null,
    off: `Off on this phone. ${why}`,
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

/** The topics of the side of the app that's showing (D-20): a job seeker's, or a salon team's. */
function NotificationsCard({ push }: { push: PushStatus | null }) {
  const theme = useTheme();
  const { mode } = useMode();
  const topics = NOTIFICATION_TOPICS.filter((topic) => topic.side === mode);
  const { data, error, loading, reload, setData } = useRequest(api.notificationPreferences);
  const [saving, setSaving] = useState(false);
  const router = useRouter();
  // An account made with a mobile has no email: nothing for the email switches to send to (D-24).
  const hasEmail = !!useUser().email;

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
                value={push === 'on' && data[topic.value].push}
                disabled={saving || push !== 'on'}
                onChange={(on) => change(topic.value, 'push', on)}
              />
              <RowDivider />
              <Toggle
                label="Email"
                value={hasEmail && data[topic.value].email}
                disabled={saving || !hasEmail}
                onChange={(on) => change(topic.value, 'email', on)}
              />
            </Card>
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
        {mode === 'salon'
          ? 'Notices about a salon itself (its team, a claim), sign-in codes and security emails always come. New applicants come only for jobs that tell you about applications, as chosen on the website.'
          : 'Sign-in codes and security emails always come.'}
      </Text>
    </>
  );
}

function Toggle({
  label,
  value,
  disabled,
  onChange,
}: {
  label: string;
  value: boolean;
  disabled?: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <View style={styles.toggle}>
      <Text style={styles.flex}>{label}</Text>
      <Switch
        value={value}
        disabled={disabled}
        onValueChange={onChange}
        accessibilityLabel={label}
      />
    </View>
  );
}

// ---------- Face ID (D-21) ----------

function LockCard() {
  const { kind, enabled, setEnabled } = useBiometricLock();
  const [busy, setBusy] = useState(false);
  if (!kind) return null;
  async function change(on: boolean) {
    setBusy(true);
    try {
      await setEnabled(on);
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
function LinkRow({ label, onPress }: { label: string; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="link"
      style={({ pressed }) => [styles.toggle, pressed && { opacity: 0.6 }]}>
      <Text style={styles.flex}>{label}</Text>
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
    ['User', `${user.id} (${Object.entries(sidesOf(user)).filter(([, has]) => has).map(([side]) => side).join(', ') || 'no sides'})`],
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

/** Deleting the account, kept at the end of Settings rather than on the Profile tab (D-43). */
function DeleteAccountCard() {
  const { signOut } = useAuth();
  const [deleting, setDeleting] = useState(false);

  function confirmDelete() {
    Alert.alert(
      'Delete your account?',
      'Your profile, verification records, applications and saved jobs are deleted for good.',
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
