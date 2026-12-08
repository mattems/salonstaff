import { useFocusEffect, useRouter, type Href } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { Icon, type IconName } from '@/components/icon';
import { ListRow } from '@/components/list-row';
import { ProfilePhoto } from '@/components/profile-photo';
import { ProfileStrengthCard, StaleProfileCard } from '@/components/profile-strength';
import { PushPrompt } from '@/components/push-prompt';
import { Text } from '@/components/text';
import { VerificationBadge } from '@/components/verification-badge';
import { Spacing } from '@/constants/theme';
import { useMyProfile } from '@/hooks/use-my-profile';
import { useTheme } from '@/hooks/use-theme';
import { api, errorMessage } from '@/lib/api';
import { useAuth, useUser } from '@/lib/auth';
import { formatAuMobile } from '@/lib/format';
import { sidesOf, useMode } from '@/lib/mode';
import { strengthOfMyProfile } from '@/lib/profile-strength';

export default function ProfileScreen() {
  const theme = useTheme();
  const router = useRouter();
  const user = useUser();
  const { refresh, signOut } = useAuth();
  const { canUseSalon, setMode } = useMode();
  const [refreshing, setRefreshing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const profile = user.profile;
  // The whole profile (portfolio, experience…), for how complete and current it is (D-24).
  const full = useMyProfile();
  const fullProfile = profile ? full.data : null;
  const signedInAs = user.email ?? (user.phoneNumber ? formatAuMobile(user.phoneNumber) : '');
  // What's still missing, to mark on the rows that add it.
  const todo = fullProfile ? strengthOfMyProfile(fullProfile, user.features.idCheck).todo : [];
  const pointsFor = (href: Href) =>
    todo.filter((t) => t.href === href).reduce((sum, t) => sum + t.points, 0);

  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh]),
  );

  async function onRefresh() {
    setRefreshing(true);
    await Promise.all([refresh(), profile ? full.reload() : null]);
    setRefreshing(false);
  }

  function confirmSignOut() {
    Alert.alert('Sign out?', undefined, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Sign out', style: 'destructive', onPress: () => void signOut() },
    ]);
  }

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

  const name = profile ? `${profile.firstName} ${profile.lastName}` : 'Your profile';
  // Never their own email or mobile: that's not news to them.
  const subtitle = profile?.headline || (profile ? `${profile.suburb}, ${profile.state}` : null);

  return (
    <ScrollView
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={onRefresh}
          tintColor={theme.brand}
          colors={[theme.brand]}
        />
      }>
      {/* On a salon's team: back to the salon side (D-20). */}
      {canUseSalon ? (
        <Card style={styles.menu}>
          <ListRow
            icon="swap"
            title="Your salons"
            onPress={async () => {
              await setMode('salon');
              router.replace('/hiring');
            }}
          />
        </Card>
      ) : null}

      <View style={styles.header}>
        <Pressable
          onPress={() => router.push(profile ? '/profile/photo' : '/edit-profile')}
          accessibilityRole="button"
          accessibilityLabel="Your photo">
          <ProfilePhoto
            photoUrl={profile?.photoUrl}
            firstName={profile?.firstName}
            lastName={profile?.lastName}
            fallback={signedInAs}
            size={64}
          />
        </Pressable>
        <View style={styles.headerText}>
          <Text variant="title" numberOfLines={1}>
            {name}
          </Text>
          {subtitle ? (
            <Text variant="small" color="textSecondary" numberOfLines={1}>
              {subtitle}
            </Text>
          ) : null}
        </View>
      </View>

      {profile ? <PushPrompt /> : null}

      {fullProfile ? (
        <>
          <StaleProfileCard full={fullProfile} onConfirmed={(fresh) => full.setData(() => fresh)} />
          <ProfileStrengthCard full={fullProfile} />
        </>
      ) : null}

      {profile ? (
        <VerificationBadge
          verification={user.verification}
          idCheckOffered={user.features.idCheck}
          onPress={() => router.push('/verification')}
        />
      ) : null}

      {profile ? (
        <Button
          title="View profile"
          icon="eye"
          variant="outline"
          onPress={() => router.push('/profile/view')}
        />
      ) : !sidesOf(user).seeker ? (
        // Job seekers have a verified mobile (D-41): someone who signed in another way adds one first.
        <Card>
          <Text variant="subheading">Add your mobile to look for work</Text>
          <Text variant="small" color="textSecondary">
            Job seekers on Salon Staff have a verified Australian or NZ mobile. Add yours, then set
            up your profile.
          </Text>
          <Button title="Add your mobile" onPress={() => router.push('/profile/security')} />
        </Card>
      ) : (
        <Card>
          <Text variant="subheading">Complete your profile</Text>
          <Text variant="small" color="textSecondary">
            Add your name, location and roles to start applying.
          </Text>
          <Button title="Set up profile" onPress={() => router.push('/setup/name')} />
        </Card>
      )}

      {MENU.map((group) => (
        <View key={group.label} style={styles.group}>
          <Text variant="overline" color="textMuted">
            {group.label}
          </Text>
          <Card style={styles.menu}>
            {group.items.map((item, i) => {
              const points = pointsFor(item.href);
              return (
                <View key={item.title}>
                  {i > 0 ? <View style={[styles.divider, { backgroundColor: theme.border }]} /> : null}
                  <ListRow
                    icon={item.icon}
                    title={item.title}
                    onPress={() =>
                      router.push(item.needsProfile && !profile ? '/edit-profile' : item.href)
                    }
                    right={
                      points ? (
                        <View style={styles.todo}>
                          <Text variant="smallStrong" color="brand">
                            +{points}%
                          </Text>
                          <Icon name="chevronRight" size={14} color={theme.textMuted} />
                        </View>
                      ) : undefined
                    }
                  />
                </View>
              );
            })}
          </Card>
        </View>
      ))}

      <Card style={styles.menu}>
        <ListRow icon="signOut" title="Sign out" onPress={confirmSignOut} />
        <View style={[styles.divider, { backgroundColor: theme.border }]} />
        <ListRow
          icon="trash"
          title={deleting ? 'Deleting…' : 'Delete account'}
          color="danger"
          onPress={deleting ? () => {} : confirmDelete}
        />
      </Card>
    </ScrollView>
  );
}

type MenuItem = {
  href: Href;
  title: string;
  icon: IconName;
  /** Opens profile setup instead until there's a profile. */
  needsProfile?: true;
};

/** The same sections as the website's account pages. */
const MENU: { label: string; items: MenuItem[] }[] = [
  {
    label: 'Your profile',
    items: [
      { href: '/edit-profile', title: 'Basics', icon: 'edit' },
      { href: '/profile/photo', title: 'Photo', icon: 'camera', needsProfile: true },
      { href: '/profile/skills', title: 'Skills', icon: 'sparkles', needsProfile: true },
      { href: '/profile/availability', title: 'Availability and pay', icon: 'calendar', needsProfile: true },
      { href: '/profile/portfolio', title: 'Portfolio', icon: 'photos', needsProfile: true },
      { href: '/profile/experience', title: 'Experience and qualifications', icon: 'jobs', needsProfile: true },
      { href: '/profile/endorsements', title: 'Endorsements', icon: 'quote', needsProfile: true },
      { href: '/verification', title: 'Verification', icon: 'shield' },
    ],
  },
  {
    label: 'Who sees it',
    items: [
      { href: '/profile/sharing', title: 'Visibility and sharing', icon: 'eye', needsProfile: true },
      { href: '/profile/contact', title: 'How salons contact you', icon: 'chat', needsProfile: true },
    ],
  },
  {
    label: 'Account',
    items: [
      { href: '/profile/security', title: 'Sign-in and security', icon: 'lock' },
      { href: '/settings', title: 'Settings', icon: 'settings' },
    ],
  },
];

const styles = StyleSheet.create({
  content: { padding: Spacing.four, gap: Spacing.four, paddingBottom: Spacing.seven },
  header: { flexDirection: 'row', alignItems: 'center', gap: Spacing.four },
  headerText: { flex: 1, gap: 2 },
  menu: { paddingVertical: Spacing.one, gap: 0 },
  group: { gap: Spacing.two },
  todo: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  // The full width of the card, through its padding.
  divider: { height: StyleSheet.hairlineWidth, marginHorizontal: -Spacing.four },
});
