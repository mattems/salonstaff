import {
  PROFILE_VISIBILITY,
  type ProfileVisibility,
  SHARE_PAGE_STYLES,
  type SharePageStyle,
} from '@salonstaff/shared';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import * as WebBrowser from 'expo-web-browser';
import { Fragment, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { profileSection } from '@/components/needs-profile';
import { Icon, type IconName } from '@/components/icon';
import { QrCode } from '@/components/qr-code';
import { RadioList } from '@/components/radio-list';
import { Screen } from '@/components/screen';
import { SearchField } from '@/components/search-field';
import { ErrorBanner, ErrorView, LoadingView, StaleBanner } from '@/components/state-views';
import { RowDivider, SwipeRow } from '@/components/swipe-row';
import { Text } from '@/components/text';
import { Radius, Spacing } from '@/constants/theme';
import { useRequest } from '@/hooks/use-request';
import { useTheme } from '@/hooks/use-theme';
import { api, errorMessage, type HiddenSalon, type MyProfile, type Schemas } from '@/lib/api';
import { useUser } from '@/lib/auth';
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
  // The shared wording for Hidden reads awkwardly on a phone: said plainly here.
  description:
    option.value === 'hidden'
      ? 'No one can find you. A salon sees your profile only when you apply to it.'
      : option.description,
  icon: VISIBILITY_ICONS[option.value],
}));

const STYLE_ICONS: Record<SharePageStyle, IconName> = {
  editorial: 'quote',
  card: 'identity',
  lookbook: 'photos',
};
const STYLE_OPTIONS = SHARE_PAGE_STYLES.map((option) => ({
  ...option,
  icon: STYLE_ICONS[option.value],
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
      <StaleBanner message={error} onRetry={reload} />
      <Visibility value={data.profile.settings.visibility} onSaved={setSettings} />
      {data.profile.settings.sharePath ? (
        <>
          <ShareLink full={data.profile} sharePath={data.profile.settings.sharePath} onRenewed={setSettings} />
          <PageStyle
            value={data.profile.settings.shareStyle}
            sharePath={data.profile.settings.sharePath}
            onSaved={setSettings}
          />
        </>
      ) : null}
      <HiddenSalons salons={data.hidden} onChange={reload} />
    </Screen>
  );
}

// ---------- Who can see your profile ----------

function Visibility({
  value,
  onSaved,
}: {
  value: ProfileVisibility;
  onSaved: (settings: Schemas['ProfileSettings']) => void;
}) {
  const theme = useTheme();
  const [problem, setProblem] = useState<string | null>(null);
  // What they just tapped, shown as chosen straight away; put back if the save fails.
  const [choice, setChoice] = useState<ProfileVisibility | null>(null);
  const saving = choice !== null;

  async function choose(visibility: ProfileVisibility) {
    if (visibility === value || saving) return;
    setProblem(null);
    setChoice(visibility);
    try {
      onSaved(await api.saveSettings({ visibility }));
    } catch (err) {
      setProblem(`That wasn’t saved. ${errorMessage(err)}`);
    } finally {
      setChoice(null);
    }
  }

  return (
    <View style={styles.section}>
      <Text variant="overline" color="textMuted">
        Who can see your profile
      </Text>
      <RadioList options={VISIBILITY_OPTIONS} value={choice ?? value} onChange={choose} />
      {saving ? (
        <View style={styles.saving} accessibilityLiveRegion="polite">
          <ActivityIndicator size="small" color={theme.brand} />
          <Text variant="caption" color="textMuted">
            Saving…
          </Text>
        </View>
      ) : null}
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
  const { jobRoles } = useUser();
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
    Alert.alert('Make a new link?', 'The old link and QR code stop working straight away.', [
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
          Anyone with this link sees a public version of your profile: your first name and last
          initial, never your contact details, work rights or pay. Salons that can view your profile
          on Salon Staff also see your work rights.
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
        <Button title="Share" onPress={() => shareProfile(full, url, jobRoles)} />
        <Button title="Make a new link" variant="ghost" size="sm" loading={renewing} onPress={renew} />
        <Text variant="caption" color="textMuted" style={styles.center}>
          A new link stops the old link and QR code working.
        </Text>
      </Card>
    </View>
  );
}

// ---------- Your resume: how the share page looks (D-60) ----------

function PageStyle({
  value,
  sharePath,
  onSaved,
}: {
  value: SharePageStyle;
  sharePath: string;
  onSaved: (settings: Schemas['ProfileSettings']) => void;
}) {
  const theme = useTheme();
  const [problem, setProblem] = useState<string | null>(null);
  // What they just tapped, shown as chosen straight away; put back if the save fails.
  const [choice, setChoice] = useState<SharePageStyle | null>(null);
  const saving = choice !== null;

  async function choose(shareStyle: SharePageStyle) {
    if (shareStyle === value || saving) return;
    setProblem(null);
    setChoice(shareStyle);
    try {
      onSaved(await api.saveSettings({ shareStyle }));
    } catch (err) {
      setProblem(`That wasn’t saved. ${errorMessage(err)}`);
    } finally {
      setChoice(null);
    }
  }

  /**
   * Their page as anyone with the link sees it, in the style given, over the app. Nothing is saved:
   * they can try each style before choosing one (`?style=`, as on the website).
   */
  function preview(style: SharePageStyle) {
    void WebBrowser.openBrowserAsync(siteUrl(`${sharePath}?style=${style}`), {
      presentationStyle: WebBrowser.WebBrowserPresentationStyle.PAGE_SHEET,
      dismissButtonStyle: 'done',
    });
  }

  return (
    <View style={styles.section}>
      <Text variant="overline" color="textMuted">
        Your resume
      </Text>
      <RadioList
        options={STYLE_OPTIONS}
        value={choice ?? value}
        onChange={choose}
        action={{ label: 'Preview', icon: 'eye', onPress: preview }}
      />
      {saving ? (
        <View style={styles.saving} accessibilityLiveRegion="polite">
          <ActivityIndicator size="small" color={theme.brand} />
          <Text variant="caption" color="textMuted">
            Saving…
          </Text>
        </View>
      ) : null}
      <ErrorBanner message={problem} />
      <Text variant="caption" color="textMuted">
        How your share link looks. It’s the same profile in each style: only the layout changes.
      </Text>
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

  /** Showing the profile to a blocked salon unblocks it too (D-28): say so, and ask first. */
  function unhide(salon: HiddenSalon) {
    if (pending !== null) return;
    if (!salon.blocked) {
      void setHidden(salon.id, false);
      return;
    }
    Alert.alert(
      `Unblock and unhide ${salon.name}?`,
      'You blocked this salon. Unhiding it unblocks it too: it can see your profile and contact you again, like any other salon.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Unblock and unhide', onPress: () => void setHidden(salon.id, false) },
      ],
    );
  }

  return (
    <View style={styles.section}>
      <Text variant="overline" color="textMuted">
        Hidden from
      </Text>
      {salons.length ? (
        <Card style={styles.list}>
          {salons.map((salon, i) => {
            const action = salon.blocked ? 'Unblock and unhide' : 'Unhide';
            return (
              <Fragment key={salon.id}>
                {i > 0 ? <RowDivider /> : null}
                <SwipeRow
                  label={`${salon.name}, ${salon.suburb}, ${salon.blocked ? 'blocked and hidden' : 'hidden'}`}
                  actions={[
                    // Short enough for the swipe button; the blocked one asks before doing both.
                    { label: salon.blocked ? 'Unblock' : 'Unhide', onPress: () => unhide(salon) },
                  ]}>
                  {/* The long label goes under the name; the short one beside it. */}
                  <View style={salon.blocked ? styles.hiddenStacked : styles.hiddenRow}>
                    <SalonText
                      name={salon.name}
                      place={`${salon.suburb}, ${salon.state} · ${salon.blocked ? 'Blocked and hidden' : 'Hidden'}`}
                      fill={!salon.blocked}
                    />
                    <Button
                      title={action}
                      size="sm"
                      variant="outline"
                      loading={pending === salon.id}
                      disabled={pending !== null}
                      onPress={() => unhide(salon)}
                      style={salon.blocked ? styles.start : undefined}
                    />
                  </View>
                </SwipeRow>
              </Fragment>
            );
          })}
        </Card>
      ) : null}
      <Text variant="caption" color="textMuted">
        {salons.length
          ? 'These salons can’t see or contact you unless you apply to them. Blocking a salon in a conversation hides you from it too, and it stays hidden after you unblock it there: unhide it here to show it your profile again.'
          : 'A salon you hide from can’t see or contact you unless you apply to it. Salons you block in a conversation are listed here too.'}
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

function SalonText({ name, place, fill = true }: { name: string; place: string; fill?: boolean }) {
  return (
    <View style={fill ? styles.flex : undefined}>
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
  saving: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  hiddenRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  hiddenStacked: { gap: Spacing.two },
  start: { alignSelf: 'flex-start' },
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
