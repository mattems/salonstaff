import { PROFILE_VISIBILITY, type ProfileVisibility } from '@salonstaff/shared';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import { Fragment, useEffect, useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { profileSection } from '@/components/needs-profile';
import { Icon, type IconName } from '@/components/icon';
import { QrCode } from '@/components/qr-code';
import { RadioList } from '@/components/radio-list';
import { Screen } from '@/components/screen';
import { SearchField } from '@/components/search-field';
import { ErrorBanner, ErrorView, LoadingView } from '@/components/state-views';
import { RowDivider, SwipeRow } from '@/components/swipe-row';
import { Text } from '@/components/text';
import { Radius, Spacing } from '@/constants/theme';
import { useRequest } from '@/hooks/use-request';
import { useTheme } from '@/hooks/use-theme';
import { api, errorMessage, type HiddenSalon, type MyProfile, type Schemas } from '@/lib/api';
import { siteUrl } from '@/lib/config';
import { shareProfile } from '@/lib/share-profile';

export default profileSection(SharingScreen);

const VISIBILITY_ICONS: Record<ProfileVisibility, IconName> = {
  public: 'globe',
  salons: 'store',
  hidden: 'eyeSlash',
};
const VISIBILITY_OPTIONS = PROFILE_VISIBILITY.map((option) => ({
  ...option,
  icon: VISIBILITY_ICONS[option.value],
}));

function SharingScreen() {
  const { data, error, loading, refreshing, reload, refresh, setData } = useRequest(
    async () => {
      const [profile, hidden] = await Promise.all([api.profile(), api.hiddenSalons()]);
      return { profile, hidden: hidden.items };
    },
    { refetchOnFocus: true },
  );
  if (loading && !data) return <LoadingView />;
  if (error && !data) return <ErrorView message={error} onRetry={reload} />;
  if (!data) return null;

  const setSettings = (settings: Schemas['ProfileSettings']) =>
    setData((prev) => (prev ? { ...prev, profile: { ...prev.profile, settings } } : prev));

  return (
    <Screen refreshing={refreshing} onRefresh={refresh}>
      <Visibility value={data.profile.settings.visibility} onSaved={setSettings} />
      {data.profile.settings.sharePath ? (
        <ShareLink full={data.profile} sharePath={data.profile.settings.sharePath} onRenewed={setSettings} />
      ) : null}
      <HiddenSalons salons={data.hidden} onChange={reload} />
    </Screen>
  );
}

// ---------- Who can see it ----------

function Visibility({
  value,
  onSaved,
}: {
  value: ProfileVisibility;
  onSaved: (settings: Schemas['ProfileSettings']) => void;
}) {
  const [problem, setProblem] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function choose(visibility: ProfileVisibility) {
    if (visibility === value || saving) return;
    setProblem(null);
    setSaving(true);
    try {
      onSaved(await api.saveSettings({ visibility }));
    } catch (err) {
      setProblem(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <View style={styles.section}>
      <Text variant="overline" color="textMuted">
        Who can see it
      </Text>
      <RadioList options={VISIBILITY_OPTIONS} value={value} onChange={choose} />
      <ErrorBanner message={problem} />
    </View>
  );
}

// ---------- The share link ----------

function ShareLink({
  full,
  sharePath,
  onRenewed,
}: {
  full: MyProfile;
  sharePath: string;
  onRenewed: (settings: Schemas['ProfileSettings']) => void;
}) {
  const theme = useTheme();
  const [renewing, setRenewing] = useState(false);
  const [copied, setCopied] = useState(false);
  const url = siteUrl(sharePath);
  const shown = url.replace(/^https?:\/\//, '');

  // "Copied" shows for two seconds, then the row goes back to Copy.
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timer);
  }, [copied]);

  async function copy() {
    await Clipboard.setStringAsync(url);
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setCopied(true);
  }

  function renew() {
    Alert.alert('Make a new link?', 'The old link stops working straight away.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'New link',
        style: 'destructive',
        onPress: async () => {
          setRenewing(true);
          try {
            onRenewed(await api.newShareCode());
          } catch (err) {
            Alert.alert('Couldn’t make a new link', errorMessage(err));
          } finally {
            setRenewing(false);
          }
        },
      },
    ]);
  }

  return (
    <View style={styles.section}>
      <Text variant="overline" color="textMuted">
        Share link
      </Text>
      <Card>
        <Text variant="small" color="textSecondary">
          Shows your first name and last initial, never your contact details, work rights or pay.
        </Text>
        <View style={styles.qr}>
          <QrCode value={url} size={200} />
          <Text variant="caption" color="textMuted" style={styles.center}>
            Let someone scan this to open your profile on their phone.
          </Text>
        </View>
        <Pressable
          onPress={copy}
          accessibilityRole="button"
          accessibilityLabel={copied ? 'Link copied' : `Copy link ${shown}`}
          style={({ pressed }) => [
            styles.link,
            { backgroundColor: theme.surfaceMuted, opacity: pressed ? 0.6 : 1 },
          ]}>
          <Text variant="small" numberOfLines={1} style={styles.flex}>
            {shown}
          </Text>
          <View style={styles.copy}>
            <Icon name={copied ? 'check' : 'copy'} size={15} color={theme.brand} />
            <Text variant="smallStrong" color="brand">
              {copied ? 'Copied' : 'Copy'}
            </Text>
          </View>
        </Pressable>
        <Button title="Share" onPress={() => shareProfile(full, url)} />
        <Button title="Make a new link" variant="ghost" size="sm" loading={renewing} onPress={renew} />
      </Card>
    </View>
  );
}

// ---------- Salons they hide from ----------

function HiddenSalons({ salons, onChange }: { salons: HiddenSalon[]; onChange: () => Promise<void> }) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Schemas['DirectorySalon'][] | null>(null);
  const [pending, setPending] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const hiddenIds = new Set(salons.map((s) => s.id));
  // Search results they haven't hidden from yet.
  const found = results?.filter((salon) => !hiddenIds.has(salon.id)) ?? null;

  async function search() {
    const q = query.trim();
    if (!q) return;
    setProblem(null);
    try {
      setResults((await api.searchSalons(q)).items.slice(0, 8));
    } catch (err) {
      setProblem(errorMessage(err));
    }
  }

  async function setHidden(salonId: string, hidden: boolean) {
    setPending(salonId);
    setProblem(null);
    try {
      if (hidden) await api.hideFromSalon(salonId);
      else await api.unhideFromSalon(salonId);
      if (hidden) {
        setResults(null);
        setQuery('');
      }
      await onChange();
    } catch (err) {
      setProblem(errorMessage(err));
    } finally {
      setPending(null);
    }
  }

  return (
    <View style={styles.section}>
      <Text variant="overline" color="textMuted">
        Hidden from
      </Text>
      {salons.length ? (
        <Card style={styles.list}>
          {salons.map((salon, i) => (
            <Fragment key={salon.id}>
              {i > 0 ? <RowDivider /> : null}
              <SwipeRow
                label={`${salon.name}, ${salon.suburb}`}
                actions={[
                  {
                    label: 'Unhide',
                    onPress: () => {
                      if (pending === null) void setHidden(salon.id, false);
                    },
                  },
                ]}>
                <SalonText
                  name={salon.name}
                  place={`${salon.suburb}, ${salon.state}${salon.blocked ? ' · Blocked' : ''}`}
                />
              </SwipeRow>
            </Fragment>
          ))}
        </Card>
      ) : null}
      <Text variant="caption" color="textMuted">
        They can’t see or contact you unless you apply to them.
        {salons.length ? ' Swipe left to unhide.' : ''}
      </Text>
      <SearchField
        value={query}
        onChangeText={setQuery}
        placeholder="Find a salon by name"
        onSubmitEditing={search}
      />
      {found?.length === 0 ? (
        <Text variant="small" color="textMuted">
          No salons found.
        </Text>
      ) : null}
      {found?.length ? (
        <Card style={styles.list}>
          {found.map((salon, i) => (
            <Fragment key={salon.id}>
              {i > 0 ? <RowDivider /> : null}
              <View style={styles.salon}>
                <SalonText
                  name={salon.name}
                  place={`${salon.suburb}, ${salon.state}`}
                />
                <Button
                  title="Hide"
                  size="sm"
                  variant="outline"
                  disabled={pending !== null}
                  onPress={() => setHidden(salon.id, true)}
                />
              </View>
            </Fragment>
          ))}
        </Card>
      ) : null}
      <ErrorBanner message={problem} />
    </View>
  );
}

function SalonText({ name, place }: { name: string; place: string }) {
  return (
    <View style={styles.flex}>
      <Text variant="bodyStrong">{name}</Text>
      <Text variant="small" color="textSecondary">
        {place}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  section: { gap: Spacing.two },
  link: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    padding: Spacing.three,
    borderRadius: Radius.md,
  },
  copy: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one },
  qr: { alignItems: 'center', gap: Spacing.two, paddingVertical: Spacing.two },
  center: { textAlign: 'center' },
  // Rows run edge to edge; each row has its own padding.
  list: { padding: 0, gap: 0, overflow: 'hidden' },
  salon: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.three,
  },
});
