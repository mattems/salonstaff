import * as WebBrowser from 'expo-web-browser';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';

import { Icon } from '@/components/icon';
import { SalonLogo } from '@/components/job-card';
import { MenuGroup, MenuRow } from '@/components/menu';
import { Pill } from '@/components/pill';
import { ProfilePhoto } from '@/components/profile-photo';
import { Text } from '@/components/text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAuth, useUser } from '@/lib/auth';
import { siteUrl } from '@/lib/config';
import { formatAuMobile, splitName } from '@/lib/format';
import { useMode } from '@/lib/mode';

/**
 * You and your salons, on the salon side (D-20). Each salon opens in the app: its photos,
 * details, directory listing and team. Billing is on the website.
 */
export default function SalonAccountScreen() {
  const theme = useTheme();
  const router = useRouter();
  const user = useUser();
  const { refresh, signOut } = useAuth();
  const { salons, refreshSalons, setMode } = useMode();
  const [refreshing, setRefreshing] = useState(false);
  const signedInAs = user.email ?? (user.phoneNumber ? formatAuMobile(user.phoneNumber) : '');

  useFocusEffect(
    useCallback(() => {
      void refreshSalons();
    }, [refreshSalons]),
  );

  async function onRefresh() {
    setRefreshing(true);
    await Promise.all([refresh(), refreshSalons()]);
    setRefreshing(false);
  }

  function confirmSignOut() {
    Alert.alert('Sign out?', 'You can sign back in any time.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Sign out', style: 'destructive', onPress: () => void signOut() },
    ]);
  }

  async function toSeeker() {
    await setMode('seeker');
    router.replace('/');
  }

  return (
    <ScrollView
      contentContainerStyle={styles.content}
      contentInsetAdjustmentBehavior="automatic"
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={onRefresh}
          tintColor={theme.brand}
          colors={[theme.brand]}
        />
      }>
      <View style={styles.header}>
        <Pressable
          onPress={() => router.push('/account-photo')}
          accessibilityRole="button"
          accessibilityLabel={user.photoUrl ? 'Change your photo' : 'Add a photo'}
          style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}>
          <ProfilePhoto photoUrl={user.photoUrl} {...splitName(user.name)} size={64} />
        </Pressable>
        <View style={[styles.headerText, styles.flex]}>
          <Text variant="name">{user.name || 'Your account'}</Text>
          {signedInAs ? (
            <Text variant="small" color="textSecondary">
              {signedInAs}
            </Text>
          ) : null}
        </View>
      </View>

      <MenuGroup label={salons.length === 1 ? 'Your salon' : 'Your salons'}>
        {salons.map((salon) => (
          <SalonRow
            key={salon.id}
            name={salon.name}
            logoUrl={salon.logoUrl}
            subtitle={`${salon.suburb} ${salon.state} · ${salon.role === 'owner' ? 'Owner' : 'Manager'}`}
            status={salon.status}
            onPress={() =>
              router.push({ pathname: '/hire/salon/[salonId]', params: { salonId: salon.id } })
            }
          />
        ))}
      </MenuGroup>

      <MenuGroup>
        <MenuRow icon="add" title="Post a job" onPress={() => router.push('/hire/new-job')} />
        <MenuRow
          icon="web"
          title="Your salon area on the website"
          subtitle="Everything here, on a bigger screen"
          onPress={() => WebBrowser.openBrowserAsync(siteUrl('/employer'))}
        />
      </MenuGroup>

      <MenuGroup label="You">
        <MenuRow
          icon="camera"
          title="Photo"
          subtitle={user.photoUrl ? 'By your name and your messages' : 'Add one for your teams'}
          onPress={() => router.push('/account-photo')}
        />
        <MenuRow
          icon="lock"
          title="Sign-in and security"
          subtitle="Email, mobile, Google, Apple, devices"
          onPress={() => router.push('/profile/security')}
        />
        <MenuRow
          icon="settings"
          title="Settings"
          subtitle="Notifications, Face ID, appearance, about the app"
          onPress={() => router.push('/settings')}
        />
        <MenuRow
          icon="swap"
          title="Look for work instead"
          subtitle="The job seeker’s side of the app"
          onPress={toSeeker}
        />
      </MenuGroup>

      <MenuGroup>
        <MenuRow
          icon="signOut"
          title="Sign out"
          subtitle={signedInAs}
          chevron={false}
          onPress={confirmSignOut}
        />
      </MenuGroup>
    </ScrollView>
  );
}

/** A salon in the list: its logo, name, where it is and your role. */
function SalonRow({
  name,
  logoUrl,
  subtitle,
  status,
  onPress,
}: {
  name: string;
  logoUrl: string | null;
  subtitle: string;
  status: 'active' | 'suspended' | 'removed';
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${name}, ${subtitle}${status === 'active' ? '' : `, ${status}`}`}
      style={({ pressed }) => [styles.salonRow, pressed && { backgroundColor: theme.surfaceMuted }]}>
      <SalonLogo uri={logoUrl} name={name} size={40} />
      <View style={[styles.flex, styles.headerText]}>
        <Text numberOfLines={1}>{name}</Text>
        <Text variant="small" color="textSecondary" numberOfLines={1}>
          {subtitle}
        </Text>
      </View>
      {status === 'active' ? null : (
        <Pill label={status === 'suspended' ? 'Suspended' : 'Removed'} tone="danger" />
      )}
      <Icon name="chevronRight" size={14} color={theme.textMuted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: Spacing.five,
    paddingTop: Spacing.four,
    gap: Spacing.five,
    paddingBottom: Spacing.seven,
  },
  header: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  headerText: { gap: 2 },
  flex: { flex: 1 },
  salonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    minHeight: 64,
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.three,
  },
});
