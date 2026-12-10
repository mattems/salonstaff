import { NativeTabs } from 'expo-router/native-tabs';
import { useState } from 'react';
import type { ImageSourcePropType } from 'react-native';

import { TabAvatar } from '@/components/tab-avatar';
import { useLatestMyProfile } from '@/hooks/use-my-profile';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth';
import { mediaUrl } from '@/lib/config';
import { useMode } from '@/lib/mode';
import { strengthOfMyProfile } from '@/lib/profile-strength';

const badge = (n: number) => (n > 99 ? '99+' : String(n));

/**
 * The system tab bar (iOS's own, with its glass and badges). A job seeker's tabs (Saved opens from
 * Jobs), or on the salon side (D-20) the salon's: its jobs, applicants, messages and your account.
 * Switching sides remounts the tabs, starting on the first.
 */
export default function TabsLayout() {
  const theme = useTheme();
  const { user } = useAuth();
  const { mode, salonUnread } = useMode();
  const seeker = mode === 'seeker';
  const unread = user?.unreadMessages ?? 0;
  // Applications a salon moved on since they last looked (D-43).
  const updates = user?.applicationUpdates ?? 0;

  // Profile: their photo as its icon, and a dot while the profile page still has things to do.
  // Loaded again whenever their profile (or its ID check) changes.
  const hasProfile = seeker && !!user?.profile;
  const version = `${user?.id}:${user?.profile?.updatedAt}:${user?.verification.identity}`;
  const full = useLatestMyProfile(hasProfile, version);
  const profileTodo =
    seeker && (!user?.profile || (!!full && strengthOfMyProfile(full, !!user?.features.idCheck).todo.length > 0));
  const photo = mediaUrl(full?.profile.photoUrl ?? user?.profile?.photoUrl);
  const [photoIcon, setPhotoIcon] = useState<ImageSourcePropType | null>(null);

  return (
    <>
      <NativeTabs
        tintColor={theme.brand}
        badgeBackgroundColor={theme.brand}
        // Android labels only the selected tab once there are four; label them all.
        labelVisibilityMode="labeled">
        <NativeTabs.Trigger name="(jobs)" hidden={!seeker}>
          <NativeTabs.Trigger.Icon
            sf={{ default: 'briefcase', selected: 'briefcase.fill' }}
            md="work"
          />
          <NativeTabs.Trigger.Label>Jobs</NativeTabs.Trigger.Label>
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="(applications)" hidden={!seeker}>
          <NativeTabs.Trigger.Icon
            sf={{ default: 'doc.text', selected: 'doc.text.fill' }}
            md="description"
          />
          <NativeTabs.Trigger.Label>Applications</NativeTabs.Trigger.Label>
          {updates > 0 ? <NativeTabs.Trigger.Badge>{badge(updates)}</NativeTabs.Trigger.Badge> : null}
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="(inbox)" hidden={!seeker}>
          <NativeTabs.Trigger.Icon sf={{ default: 'tray', selected: 'tray.fill' }} md="inbox" />
          <NativeTabs.Trigger.Label>Inbox</NativeTabs.Trigger.Label>
          {unread > 0 ? <NativeTabs.Trigger.Badge>{badge(unread)}</NativeTabs.Trigger.Badge> : null}
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="(profile)" hidden={!seeker}>
          {photoIcon ? (
            <NativeTabs.Trigger.Icon src={photoIcon} renderingMode="original" />
          ) : (
            <NativeTabs.Trigger.Icon
              sf={{ default: 'person.crop.circle', selected: 'person.crop.circle.fill' }}
              md="person"
            />
          )}
          <NativeTabs.Trigger.Label>Profile</NativeTabs.Trigger.Label>
          {profileTodo ? <NativeTabs.Trigger.Badge /> : null}
        </NativeTabs.Trigger>

        <NativeTabs.Trigger name="(hiring)" hidden={seeker}>
          <NativeTabs.Trigger.Icon
            sf={{ default: 'briefcase', selected: 'briefcase.fill' }}
            md="work"
          />
          <NativeTabs.Trigger.Label>Jobs</NativeTabs.Trigger.Label>
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="(applicants)" hidden={seeker}>
          <NativeTabs.Trigger.Icon
            sf={{ default: 'person.2', selected: 'person.2.fill' }}
            md="group"
          />
          <NativeTabs.Trigger.Label>Applicants</NativeTabs.Trigger.Label>
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="(messages)" hidden={seeker}>
          <NativeTabs.Trigger.Icon
            sf={{
              default: 'bubble.left.and.bubble.right',
              selected: 'bubble.left.and.bubble.right.fill',
            }}
            md="chat"
          />
          <NativeTabs.Trigger.Label>Messages</NativeTabs.Trigger.Label>
          {salonUnread > 0 ? (
            <NativeTabs.Trigger.Badge>{badge(salonUnread)}</NativeTabs.Trigger.Badge>
          ) : null}
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="(salon)" hidden={seeker}>
          <NativeTabs.Trigger.Icon
            sf={{ default: 'storefront', selected: 'storefront.fill' }}
            md="store"
          />
          <NativeTabs.Trigger.Label>Account</NativeTabs.Trigger.Label>
        </NativeTabs.Trigger>
      </NativeTabs>
      {seeker ? <TabAvatar uri={photo} onIcon={setPhotoIcon} /> : null}
    </>
  );
}
