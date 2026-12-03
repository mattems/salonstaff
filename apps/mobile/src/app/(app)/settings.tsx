import { NOTIFICATION_TOPICS, type NotificationTopic } from '@salonstaff/shared';
import * as Application from 'expo-application';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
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
import { Screen } from '@/components/screen';
import { SegmentedControl } from '@/components/segmented-control';
import { ErrorBanner } from '@/components/state-views';
import { RowDivider } from '@/components/swipe-row';
import { Switch } from '@/components/switch';
import { Text } from '@/components/text';
import { Spacing } from '@/constants/theme';
import { useRequest } from '@/hooks/use-request';
import { useTheme } from '@/hooks/use-theme';
import { api, errorMessage, type NotificationPreferences } from '@/lib/api';
import {
  APPEARANCE_CHOICES,
  type AppearanceChoice,
  savedAppearance,
  setAppearance,
} from '@/lib/appearance';
import { useUser } from '@/lib/auth';
import { API_URL, SITE_URL } from '@/lib/config';
import { useBiometricLock } from '@/lib/biometric-lock';
import { useMode } from '@/lib/mode';
import { pushAvailable, registerForPush } from '@/lib/push-notifications';
import { openSitePage } from '@/lib/site-page';

/**
 * Notifications, Face ID, light or dark, and which version this is (plus debug details in
 * development).
 */
export default function SettingsScreen() {
  const push = usePushPermission();
  return (
    <Screen>
      <PushWarning {...push} />
      <NotificationsCard permission={push.permission} />
      <LockCard />
      <AppearanceCard />
      <AboutCard />
      {__DEV__ ? <DeveloperCard /> : null}
    </Screen>
  );
}

// ---------- Notifications ----------

type Permission = 'granted' | 'denied' | 'undetermined' | 'unavailable';

/** Whether this phone lets the app show notifications, re-read whenever the screen is opened. */
function usePushPermission() {
  const [permission, setPermission] = useState<Permission>(
    pushAvailable ? 'undetermined' : 'unavailable',
  );
  const check = useCallback(async () => {
    if (!pushAvailable) return;
    const result = await Notifications.getPermissionsAsync();
    setPermission(result.granted ? 'granted' : result.canAskAgain ? 'undetermined' : 'denied');
  }, []);
  useFocusEffect(
    useCallback(() => {
      void check();
    }, [check]),
  );
  return { permission, check };
}

/**
 * Above the notification settings when this phone won't show the app's pushes: turned off in iOS
 * Settings (open them), or never asked (ask now). Without it the push switches do nothing.
 */
/** Running in Expo Go rather than this app's own build. */
const isExpoGo = Constants.executionEnvironment === ExecutionEnvironment.StoreClient;

/** Where the phone's own notification switch is. */
const PHONE_SETTINGS = Platform.OS === 'ios' ? 'iPhone Settings' : 'the phone’s settings';

function PushWarning({ permission, check }: ReturnType<typeof usePushPermission>) {
  const theme = useTheme();
  const { mode } = useMode();
  if (permission !== 'denied' && permission !== 'undetermined') return null;

  async function turnOn() {
    try {
      await registerForPush();
    } finally {
      await check();
    }
  }

  return (
    <View
      accessibilityRole="alert"
      style={[styles.warning, { backgroundColor: theme.warningSoft }]}>
      <View style={styles.warningHead}>
        <Icon name="bell" size={18} color={theme.warning} />
        <Text variant="bodyStrong" style={[styles.flex, { color: theme.warning }]}>
          Notifications are off
        </Text>
      </View>
      <Text variant="small" color="textSecondary">
        {permission === 'denied'
          ? `They’re turned off in ${PHONE_SETTINGS}.`
          : mode === 'salon'
            ? 'Turn them on to hear the moment someone applies or writes back to your salon.'
            : 'Hear the moment a salon writes to you.'}
      </Text>
      {permission === 'denied' ? (
        <Button title={`Open ${PHONE_SETTINGS}`} size="sm" onPress={() => Linking.openSettings()} />
      ) : (
        <Button title="Turn on notifications" size="sm" icon="bell" onPress={turnOn} />
      )}
    </View>
  );
}

/** The topics of the side of the app that's showing (D-20): a job seeker's, or a salon team's. */
function NotificationsCard({ permission }: { permission: Permission }) {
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
      {permission === 'unavailable' ? (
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
              <Toggle
                label="Push"
                value={data[topic.value].push}
                disabled={saving}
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
  const { permission } = usePushPermission();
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
    ['Push permission', permission],
    ['User', `${user.id} (${user.role})`],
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
  warning: { gap: Spacing.two, padding: Spacing.four, borderRadius: 16 },
  warningHead: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  flex: { flex: 1 },
  section: { gap: Spacing.two },
  notice: { gap: Spacing.two },
  // Rows run edge to edge; each row has its own padding.
  list: { padding: 0, gap: 0, overflow: 'hidden' },
  toggle: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.three,
  },
  detail: { flexDirection: 'row', justifyContent: 'space-between', gap: Spacing.three },
  value: { flexShrink: 1, textAlign: 'right' },
});
