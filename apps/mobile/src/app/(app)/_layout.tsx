import { useLastNotificationResponse } from 'expo-notifications';
import { Stack, useRouter, useSegments } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, View } from 'react-native';

import { MessageNotice } from '@/components/message-notice';
import { useAppIconBadge } from '@/hooks/use-app-icon-badge';
import { useFreshInbox } from '@/hooks/use-fresh-inbox';
import { useHomeShortcuts } from '@/hooks/use-home-shortcuts';
import { useStatusBarStyle, useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth';
import {
  type Destination,
  destinationOf,
  pushWanted,
  pushStatus,
  registerForPush,
} from '@/lib/push-notifications';
import { useSalons } from '@/lib/salons';

export const unstable_settings = { anchor: '(tabs)' };

/** Screens that set an account up: nothing else is pushed over them. */
const SETTING_UP = new Set(['setup', 'salon-setup', 'add-mobile']);

export default function AppLayout() {
  const theme = useTheme();
  const statusBarStyle = useStatusBarStyle();
  const { user, refresh } = useAuth();
  const { refreshSalons, allUnread } = useSalons();
  const router = useRouter();
  const segments = useSegments();
  const settingUp = (segments as string[]).some((s) => SETTING_UP.has(s));
  const nudged = useRef(new Set<string>());
  const salonAccount = user?.kind === 'salon';
  const seeker = user?.kind === 'seeker';
  // What a new account does first (D-61), once a launch each: a job seeker without a verified
  // mobile (after "Lost your number?") adds one, then a job seeker sets up their profile (D-24); a
  // salon's account with no salon yet finds and claims it, or adds it (D-22), unless a claim of
  // theirs is with staff or the salon's owners (D-62): Hiring says so instead.
  const waiting = !!user?.pendingClaims.some((claim) => claim.status !== 'pending_email');
  const firstStep = !user
    ? null
    : seeker && !user.phoneNumber
      ? 'add-mobile'
      : seeker && !user.profile
        ? 'setup'
        : salonAccount && !user.salons.length && !waiting
          ? 'salon-setup'
          : null;

  // A long press on the app's icon offers their profile and sharing it, once they have one.
  useHomeShortcuts(!!user?.profile);
  // The number on the app's icon: unread messages, as the Inbox badge has them, or in every
  // business you're on (the Messages badge counts the one you're working in, D-76).
  const unread = salonAccount ? allUnread : (user?.unreadMessages ?? 0);
  useAppIconBadge(unread);

  useEffect(() => {
    if (!firstStep || settingUp || nudged.current.has(firstStep)) return;
    nudged.current.add(firstStep);
    router.push(
      firstStep === 'add-mobile' ? '/add-mobile' : firstStep === 'setup' ? '/setup/name' : '/salon-setup',
    );
  }, [firstStep, settingUp, router]);

  // Push notifications (D-15): once there's a profile, or a salon, send this phone's token; again
  // on each launch, as tokens change. It asks permission first, unless they said "Not now" while
  // setting up. Not during setup, which asks with its own screen.
  const hasProfile = salonAccount ? !!user?.salons.length : !!user?.profile;
  const [pushReachesPhone, setPushReachesPhone] = useState<boolean | null>(null);
  useEffect(() => {
    if (!hasProfile || settingUp) return;
    pushWanted()
      .then((ask) => registerForPush({ ask }))
      .then(setPushReachesPhone)
      .catch((error: unknown) => {
        setPushReachesPhone(false);
        // Pushes are a bonus: every notice also goes by email.
        if (__DEV__) console.warn('Push notifications not set up:', error);
      });
  }, [hasProfile, settingUp]);

  // Back from the phone's settings with notifications now allowed (or turned on in the app's own
  // Settings): send the token then, not at the next launch.
  useEffect(() => {
    if (!hasProfile || settingUp) return;
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active' || pushReachesPhone) return;
      void pushStatus().then((status) => {
        if (status !== 'on') return;
        registerForPush({ ask: false })
          .then(setPushReachesPhone)
          .catch(() => {});
      });
    });
    return () => sub.remove();
  }, [hasProfile, settingUp, pushReachesPhone]);

  // Keep the Inbox badge (or a salon's Messages badge) current, without a socket.
  const refreshBadges = useCallback(
    () => (salonAccount ? Promise.all([refresh(), refreshSalons()]) : refresh()),
    [salonAccount, refresh, refreshSalons],
  );
  const kind = salonAccount ? 'salon' : 'seeker';
  const messagePushes = useFreshInbox(refreshBadges, pushReachesPhone, kind);

  // A push's screen, or the website for anything the app doesn't have. A screen for the other
  // kind of account (a push from before they signed out, say) isn't opened.
  const open = useCallback(
    (destination: Destination) => {
      if (!user) return;
      if ('screen' in destination) {
        if (destination.kind && destination.kind !== user.kind) return;
        router.push(destination.screen);
      } else WebBrowser.openBrowserAsync(destination.web);
    },
    [user, router],
  );

  // A tapped push opens its screen (also when it launched the app).
  const response = useLastNotificationResponse();
  const handled = useRef<string | null>(null);
  useEffect(() => {
    if (!response || !user) return;
    const id = response.notification.request.identifier;
    if (handled.current === id) return;
    handled.current = id;
    const destination = destinationOf(response);
    if (destination) open(destination);
  }, [response, user, open]);

  // Signing out: render nothing while the auth guard redirects, so screens that
  // rely on `useUser()` never render without a user.
  if (!user) return null;

  return (
    <View style={{ flex: 1 }}>
      <Stack
        screenOptions={{
          statusBarStyle,
          headerTintColor: theme.brand,
          // An explicit background keeps the header opaque on iOS 26 (no content under it).
          headerStyle: { backgroundColor: theme.background },
          headerShadowVisible: false,
          headerTitleStyle: { color: theme.text },
          headerBackTitle: 'Back',
          contentStyle: { backgroundColor: theme.background },
        }}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        {/* A website link opened in the app (D-67): gone again as soon as it's read. */}
        <Stack.Screen name="open" options={{ headerShown: false, animation: 'none' }} />
        <Stack.Screen name="jobs/[id]" options={{ title: '' }} />
        <Stack.Screen name="salons/[id]" options={{ title: '' }} />
        <Stack.Screen
          name="apply/[id]"
          options={{ presentation: 'modal', title: 'Apply' }}
        />
        <Stack.Screen
          name="setup"
          options={{ headerShown: false, presentation: 'fullScreenModal', gestureEnabled: false }}
        />
        <Stack.Screen
          name="add-mobile"
          options={{ headerShown: false, presentation: 'fullScreenModal', gestureEnabled: false }}
        />
        <Stack.Screen
          name="salon-setup"
          options={{ headerShown: false, presentation: 'fullScreenModal', gestureEnabled: false }}
        />
        <Stack.Screen name="account-details" options={{ title: 'Name and phone' }} />
        <Stack.Screen name="edit-profile" options={{ title: 'Basics' }} />
        <Stack.Screen name="verification" options={{ title: 'Verification' }} />
        {/* Its serif title says what it is. */}
        <Stack.Screen name="how-we-verify" options={{ title: '' }} />
        <Stack.Screen name="profile/view" options={{ title: 'Your profile' }} />
        <Stack.Screen name="profile/photo" options={{ title: 'Profile photo' }} />
        <Stack.Screen name="profile/skills" options={{ title: 'Skills' }} />
        <Stack.Screen name="profile/availability" options={{ title: 'Availability and pay' }} />
        <Stack.Screen name="profile/portfolio" options={{ title: 'Portfolio' }} />
        <Stack.Screen
          name="profile/portfolio-photo"
          options={{ presentation: 'modal', title: 'Photo' }}
        />
        <Stack.Screen name="profile/experience" options={{ title: 'Experience and qualifications' }} />
        <Stack.Screen name="profile/endorsements" options={{ title: 'Endorsements' }} />
        <Stack.Screen name="profile/add-role" options={{ presentation: 'modal', title: 'New role' }} />
        <Stack.Screen
          name="profile/add-qualification"
          options={{ presentation: 'modal', title: 'New qualification' }}
        />
        <Stack.Screen
          name="profile/ask-endorsement"
          options={{ presentation: 'modal', title: 'Ask for an endorsement' }}
        />
        <Stack.Screen name="profile/sharing" options={{ title: 'Visibility and sharing' }} />
        <Stack.Screen name="profile/contact" options={{ title: 'How salons contact you' }} />
        <Stack.Screen name="profile/security" options={{ title: 'Sign-in and security' }} />
        <Stack.Screen name="account-photo" options={{ title: 'Photo' }} />
        <Stack.Screen name="inbox/[id]" options={{ title: '' }} />
        <Stack.Screen name="inbox/report" options={{ presentation: 'modal', title: 'Report' }} />
        <Stack.Screen name="applications/[id]" options={{ title: 'Application' }} />
        <Stack.Screen name="settings" options={{ title: 'Settings' }} />
        <Stack.Screen name="contact" options={{ presentation: 'modal', title: 'Contact us' }} />
        <Stack.Screen name="saved" options={{ title: 'Saved jobs' }} />
        <Stack.Screen name="hire/job/[salonId]/[id]" options={{ title: '' }} />
        <Stack.Screen name="hire/application/[salonId]/[id]" options={{ title: '' }} />
        <Stack.Screen name="hire/candidate/[salonId]/[userId]" options={{ title: '' }} />
        <Stack.Screen name="hire/conversation/[salonId]/[userId]" options={{ title: '' }} />
        <Stack.Screen name="hire/new-job" options={{ presentation: 'modal', title: 'Post a job' }} />
        <Stack.Screen
          name="hire/edit-job/[salonId]/[id]"
          options={{ presentation: 'modal', title: 'Edit job' }}
        />
        <Stack.Screen name="hire/salon/[salonId]" options={{ title: '' }} />
        <Stack.Screen
          name="hire/salon-details/[salonId]"
          options={{ presentation: 'modal', title: 'Salon details' }}
        />
        <Stack.Screen name="hire/team/[salonId]" options={{ title: 'Team' }} />
        <Stack.Screen name="hire/businesses" options={{ title: 'Your businesses' }} />
        <Stack.Screen
          name="hire/invite/[salonId]"
          options={{ presentation: 'modal', title: 'Invite someone' }}
        />
        <Stack.Screen name="verify-complete" options={{ headerShown: false }} />
      </Stack>
      {/* A message while the app is open, in place of the phone's banner. */}
      <MessageNotice onOpen={open} kind={kind} unread={unread} pushes={messagePushes} />
    </View>
  );
}
