import type { ContactBy } from '@salonstaff/shared';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { profileSection } from '@/components/needs-profile';
import { Screen } from '@/components/screen';
import { ErrorBanner, ErrorView, LoadingView, StaleBanner } from '@/components/state-views';
import { RowDivider } from '@/components/swipe-row';
import { Switch } from '@/components/switch';
import { Text } from '@/components/text';
import { Spacing } from '@/constants/theme';
import { useMyProfile } from '@/hooks/use-my-profile';
import { api, errorMessage } from '@/lib/api';
import { useUser } from '@/lib/auth';

/** `contactBy` as two switches (D-13; `email` is "Messages" since D-19). At least one stays on. */
const toSwitches = (value: ContactBy) => ({ messages: value !== 'phone', phone: value !== 'email' });
const fromSwitches = ({ messages, phone }: { messages: boolean; phone: boolean }): ContactBy =>
  messages && phone ? 'both' : phone ? 'phone' : 'email';

export default profileSection(ContactScreen);

function ContactScreen() {
  const router = useRouter();
  const user = useUser();
  const { data, error, loading, reload, setData } = useMyProfile();
  const [problem, setProblem] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  if (loading && !data) return <LoadingView />;
  if (error && !data) return <ErrorView message={error} onRetry={reload} />;
  if (!data) return null;

  const current = data.settings.contactBy;
  const on = toSwitches(current);
  // Showing the mobile needs one on the account (the API checks it too).
  const hasMobile = !!user.phoneNumber;

  /** Saves straight away; puts it back if the save fails. */
  async function change(next: { messages: boolean; phone: boolean }) {
    if (!data || saving || (!next.messages && !next.phone)) return;
    const before = data.settings;
    setProblem(null);
    setSaving(true);
    setData((prev) => (prev ? { ...prev, settings: { ...prev.settings, contactBy: fromSwitches(next) } } : prev));
    try {
      const settings = await api.saveSettings({ contactBy: fromSwitches(next) });
      setData((prev) => (prev ? { ...prev, settings } : prev));
    } catch (err) {
      setData((prev) => (prev ? { ...prev, settings: before } : prev));
      setProblem(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Screen>
      <StaleBanner message={error} onRetry={reload} />
      <Card style={styles.list}>
        <Toggle
          label="In-app messages"
          value={on.messages}
          // The only one on can't be turned off.
          disabled={saving || !on.phone}
          onChange={(messages) => change({ ...on, messages })}
        />
        <RowDivider />
        <Toggle
          label="Mobile"
          description={
            hasMobile ? 'Salons will see your mobile' : 'Add a mobile to your account first'
          }
          value={on.phone}
          disabled={saving || !on.messages || (!on.phone && !hasMobile)}
          onChange={(phone) => change({ ...on, phone })}
        />
      </Card>
      <Text variant="caption" color="textMuted">
        At least one stays on. Salons never see your email or address.
      </Text>
      <ErrorBanner message={problem} />
      {hasMobile ? null : (
        <Button
          title="Add a mobile"
          variant="outline"
          size="sm"
          onPress={() => router.push('/profile/security')}
        />
      )}
    </Screen>
  );
}

function Toggle({
  label,
  description,
  value,
  disabled,
  onChange,
}: {
  label: string;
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
          <Text variant="small" color="textSecondary">
            {description}
          </Text>
        ) : null}
      </View>
      <Switch value={value} disabled={disabled} onValueChange={onChange} accessibilityLabel={label} />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  // Rows run edge to edge; each row has its own padding.
  list: { padding: 0, gap: 0, overflow: 'hidden' },
  toggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.three,
  },
});
