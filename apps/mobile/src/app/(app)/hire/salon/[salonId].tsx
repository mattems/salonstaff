import { formatAbn } from '@salonstaff/shared';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { SalonLogo } from '@/components/job-card';
import { entitlementLine } from '@/components/job-form';
import { MenuGroup, MenuRow } from '@/components/menu';
import { Screen } from '@/components/screen';
import { ErrorView, LoadingView } from '@/components/state-views';
import { Switch } from '@/components/switch';
import { Text } from '@/components/text';
import { Radius, Spacing } from '@/constants/theme';
import { useRequest } from '@/hooks/use-request';
import { useTheme } from '@/hooks/use-theme';
import { showActions } from '@/lib/action-sheet';
import { api, errorMessage, type MySalonDetail } from '@/lib/api';
import { mediaUrl } from '@/lib/config';
import { businessOf, useEnterSalon, useSalons } from '@/lib/salons';
import { pickImage } from '@/lib/pick-image';

const ABN_STATUS: Record<MySalonDetail['abnStatus'], string> = {
  verified: 'ABN verified',
  pending: 'ABN being checked',
  failed: 'ABN not verified',
  not_started: 'ABN not checked yet',
  requires_input: 'ABN needs attention',
  expired: 'ABN check expired',
};

type Picture = 'logo' | 'hero';
const PICTURE: Record<Picture, { title: string; noun: string }> = {
  logo: { title: 'Logo', noun: 'logo' },
  hero: { title: 'Cover photo', noun: 'cover photo' },
};

/**
 * One of your salons (D-20, D-61): its photos, details, directory listing and team, all changed here
 * as on the website's salon area. Owners change them; managers see them. Billing stays on the
 * website.
 */
export default function SalonScreen() {
  const { salonId } = useLocalSearchParams<{ salonId: string }>();
  const router = useRouter();
  const theme = useTheme();
  const { allSalons, refreshSalons } = useSalons();
  useEnterSalon(salonId);
  const [busy, setBusy] = useState<Picture | 'listed' | null>(null);
  /** The switch's value while it saves, so it moves at once. */
  const [listing, setListing] = useState<boolean | null>(null);
  const { data, error, loading, refreshing, reload, refresh } = useRequest(
    async () => {
      const [salon, team, jobs] = await Promise.all([
        api.salon.salon(salonId),
        businessOf(salonId, allSalons).then(api.salon.team),
        api.salon.jobs(undefined, salonId),
      ]);
      return { salon, team, jobs: jobs.items };
    },
    { key: salonId, refetchOnFocus: true },
  );

  if (loading && !data) return <LoadingView />;
  if (error && !data) return <ErrorView message={error} onRetry={reload} />;
  if (!data) return null;
  const { salon, team, jobs } = data;
  const owner = salon.role === 'owner';
  const active = salon.status === 'active';
  const people = team.members.length;
  const live = jobs.filter((j) => j.status === 'published').length;
  const fresh = jobs.reduce((n, j) => n + j.newApplicants, 0);

  async function changed() {
    await Promise.all([reload(), refreshSalons()]);
  }

  async function choosePicture(kind: Picture) {
    try {
      const file = await pickImage({ square: kind === 'logo' });
      if (!file) return;
      setBusy(kind);
      await api.salon.uploadPicture(salonId, kind, file);
      await changed();
    } catch (err) {
      Alert.alert('Couldn’t add it', errorMessage(err));
    } finally {
      setBusy(null);
    }
  }

  async function removePicture(kind: Picture) {
    setBusy(kind);
    try {
      await api.salon.removePicture(salonId, kind);
      await changed();
    } catch (err) {
      Alert.alert('Couldn’t remove it', errorMessage(err));
    } finally {
      setBusy(null);
    }
  }

  function picture(kind: Picture) {
    const has = kind === 'logo' ? !!salon.logoUrl : !!salon.heroUrl;
    if (!has) {
      void choosePicture(kind);
      return;
    }
    const { title, noun } = PICTURE[kind];
    showActions(title, [
      { label: 'Choose a new one', onPress: () => void choosePicture(kind) },
      {
        label: `Remove the ${noun}`,
        destructive: true,
        onPress: () => void removePicture(kind),
      },
    ]);
  }

  async function setListed(value: boolean) {
    setListing(value);
    setBusy('listed');
    try {
      await api.salon.updateSalon(salonId, { listed: value });
      await changed();
    } catch (err) {
      Alert.alert('Couldn’t change it', errorMessage(err));
    } finally {
      setListing(null);
      setBusy(null);
    }
  }

  const listed = listing ?? salon.listed;
  return (
    <Screen refreshing={refreshing} onRefresh={refresh}>
      <View style={styles.top}>
        <SalonLogo uri={salon.logoUrl} name={salon.name} size={64} />
        <View style={[styles.flex, styles.topText]}>
          <Text variant="name" accessibilityRole="header">
            {salon.name}
          </Text>
          <Text variant="small" color="textSecondary">
            {salon.suburb} {salon.state} · {owner ? 'You’re an owner' : 'You’re a manager'}
          </Text>
        </View>
      </View>

      {active && !salon.checked ? (
        <Card style={styles.notice}>
          <Text variant="bodyStrong">We’re checking your salon</Text>
          <Text variant="small" color="textSecondary">
            Your jobs go live as soon as you post them. Until we’ve checked that you run the salon,
            usually within a working day of your first job, you won’t see applicants’ numbers or be
            able to contact people who haven’t applied.
          </Text>
        </Card>
      ) : null}
      {active ? null : (
        <Card style={[styles.notice, { borderColor: theme.danger }]}>
          <Text variant="bodyStrong" color="danger">
            {salon.status === 'suspended'
              ? 'Your salon is suspended'
              : 'Your salon has been removed'}
          </Text>
          {salon.statusReason ? <Text variant="small">{salon.statusReason}</Text> : null}
          <Text variant="small" color="textSecondary">
            Your jobs are hidden. Email support@salonstaff.com.au to sort it out.
          </Text>
        </Card>
      )}

      <View style={styles.actions}>
        <Button
          title="Post a job"
          icon="add"
          disabled={!active}
          onPress={() => router.push({ pathname: '/hire/new-job', params: { salonId } })}
          style={styles.flex}
        />
        {active && salon.listed ? (
          <Button
            title="See your page"
            icon="eye"
            variant="outline"
            onPress={() =>
              router.push({ pathname: '/salons/[id]', params: { id: salon.id, path: salon.path } })
            }
            style={styles.flex}
          />
        ) : null}
      </View>

      <MenuGroup>
        <MenuRow
          icon="jobs"
          title="Jobs"
          value={live ? `${live} live` : jobs.length ? 'None live' : 'None yet'}
          onPress={() => router.navigate({ pathname: '/hiring', params: { salon: salonId } })}
        />
        <MenuRow
          icon="people"
          title="Applicants"
          value={fresh ? `${fresh} new` : undefined}
          todo={fresh > 0}
          onPress={() =>
            router.navigate({ pathname: '/applicants', params: { salon: salonId, show: 'todo' } })
          }
        />
      </MenuGroup>

      {owner ? (
        <MenuGroup label="Photos" footer="The logo shows on your jobs; both show on your page.">
          <MenuRow
            icon="photos"
            title="Logo"
            subtitle={busy === 'logo' ? 'Saving…' : salon.logoUrl ? null : 'None yet'}
            disabled={busy !== null}
            onPress={() => picture('logo')}
            right={
              salon.logoUrl ? <SalonLogo uri={salon.logoUrl} name={salon.name} size={40} /> : null
            }
          />
          <MenuRow
            icon="addPhoto"
            title="Cover photo"
            subtitle={busy === 'hero' ? 'Saving…' : salon.heroUrl ? null : 'None yet'}
            disabled={busy !== null}
            onPress={() => picture('hero')}
            right={
              salon.heroUrl ? (
                <Image
                  source={{ uri: mediaUrl(salon.heroUrl) }}
                  style={[styles.hero, { backgroundColor: theme.surfaceMuted }]}
                  contentFit="cover"
                  accessibilityIgnoresInvertColors
                />
              ) : null
            }
          />
        </MenuGroup>
      ) : null}

      <MenuGroup
        label="The salon"
        footer={owner ? undefined : 'Only the salon’s owners change its details and team.'}>
        <MenuRow
          icon="store"
          title="Salon details"
          subtitle="Name, ABN, contact, address and about"
          onPress={
            owner
              ? () =>
                  router.push({ pathname: '/hire/salon-details/[salonId]', params: { salonId } })
              : undefined
          }
        />
        {salon.abn ? (
          <MenuRow
            icon="verified"
            title={ABN_STATUS[salon.abnStatus]}
            subtitle={`${formatAbn(salon.abn)}${salon.abnEntityName ? ` · ${salon.abnEntityName}` : ''}`}
          />
        ) : null}
        <MenuRow
          icon="globe"
          title="Listed in the directory"
          subtitle={
            listed
              ? 'Job seekers can find your salon and its jobs.'
              : 'Off: your salon has no page. Your jobs still show its name.'
          }
          right={
            <Switch
              value={listed}
              disabled={!owner || busy !== null}
              onValueChange={(value) => void setListed(value)}
              accessibilityLabel="Listed in the directory"
            />
          }
        />
      </MenuGroup>

      <MenuGroup label="Team">
        <MenuRow
          icon="team"
          title="People"
          value={`${people} ${people === 1 ? 'person' : 'people'}`}
          subtitle={
            team.invites.length
              ? `${team.invites.length} invite${team.invites.length === 1 ? '' : 's'} waiting`
              : null
          }
          onPress={() => router.push({ pathname: '/hire/team/[salonId]', params: { salonId } })}
        />
        {owner ? (
          <MenuRow
            icon="personAdd"
            title="Invite someone"
            subtitle="A manager or another owner"
            onPress={() => router.push({ pathname: '/hire/invite/[salonId]', params: { salonId } })}
          />
        ) : null}
      </MenuGroup>

      <View style={styles.listings}>
        <Text variant="overline" color="textMuted" style={styles.listingsLabel}>
          Listings
        </Text>
        <Text variant="small" color="textSecondary">
          {entitlementLine(salon)}
        </Text>
        <Text variant="small" color="textSecondary">
          Listings and billing are on the website.
        </Text>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  top: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  topText: { gap: 2 },
  notice: { borderWidth: 1, gap: Spacing.one },
  actions: { flexDirection: 'row', gap: Spacing.three },
  hero: { width: 64, height: 40, borderRadius: Radius.sm },
  listings: { gap: Spacing.one, paddingHorizontal: Spacing.one },
  listingsLabel: { paddingBottom: Spacing.one },
});
