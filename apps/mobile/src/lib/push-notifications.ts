import { type AccountKind, parseJobsPath } from '@salonstaff/shared';
import * as Application from 'expo-application';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import type { Href } from 'expo-router';
import { Linking, Platform } from 'react-native';

import { api } from '@/lib/api';
import { SITE_URL } from '@/lib/config';
import { tokenStore } from '@/lib/token-store';

/**
 * Pushes come straight from Apple, or on Android from Firebase Cloud Messaging, to this app (D-15),
 * so they need a development or release build: Expo Go is a different app, with its own token.
 */
export const pushAvailable =
  Constants.executionEnvironment !== ExecutionEnvironment.StoreClient &&
  (Platform.OS === 'ios' ||
    // Android needs Firebase's config in the build (google-services.json, app.config.js).
    (Platform.OS === 'android' && !!Constants.expoConfig?.android?.googleServicesFile));

/** The Android channel the API sends to (`ANDROID_CHANNEL` in the API's lib/push.ts). */
const ANDROID_CHANNEL = 'default';

/** Set when they say "Not now" to notifications while setting up (D-24). */
const LATER_KEY = 'salonstaff.push-later';
/** Set when they switch push notifications off in the app's Settings: this phone gets none. */
const OFF_KEY = 'salonstaff.push-off';

/** Where the phone's own notification switch is. */
export const PHONE_SETTINGS = Platform.OS === 'ios' ? 'iPhone Settings' : 'the phone’s settings';

if (pushAvailable) {
  // Show a push that arrives while the app is open, too, except a message: the app shows its own
  // quieter notice for that (MessageNotice), with no sound.
  Notifications.setNotificationHandler({
    handleNotification: async (notification) => {
      const loud = !conversationOf(notification);
      return {
        shouldShowBanner: loud,
        shouldShowList: loud,
        shouldPlaySound: loud,
        shouldSetBadge: false,
      };
    },
  });
}

/**
 * Asks once (the phone only shows its prompt once or twice), then sends this phone's token to the
 * API. Run on every launch while signed in: the token can change. Signing out stops the pushes,
 * since the API ties the phone to the session.
 *
 * Returns whether pushes will reach this phone: allowed here, and the API can send them (locally,
 * without an APNs or Firebase key, it can't: they go to Mailpit).
 */
export async function registerForPush({ ask = true }: { ask?: boolean } = {}): Promise<boolean> {
  if (!pushAvailable || (await pushSwitchedOff())) return false;
  if (Platform.OS === 'android') {
    // Android 13 and later only show the permission prompt once the app has a channel.
    await Notifications.setNotificationChannelAsync(ANDROID_CHANNEL, {
      name: 'Messages and updates',
      importance: AndroidImportance.HIGH,
    });
  }
  let permission = await Notifications.getPermissionsAsync();
  if (!permission.granted && permission.canAskAgain && ask) {
    permission = await Notifications.requestPermissionsAsync();
    await tokenStore.remove(LATER_KEY).catch(() => {});
  }
  if (!permission.granted) return false;
  if (Platform.OS === 'android') {
    const token = await Notifications.getDevicePushTokenAsync().catch(() => null);
    if (!token) return false;
    const { delivered } = await api.registerPushDevice({
      platform: 'android',
      token: String(token.data),
    });
    return delivered;
  }
  const { data: token } = await Notifications.getDevicePushTokenAsync();
  const environment = await Application.getIosPushNotificationServiceEnvironmentAsync().catch(
    () => null,
  );
  const { delivered } = await api.registerPushDevice({
    platform: 'ios',
    token: String(token),
    sandbox: usesApnsSandbox(environment, Device.isDevice),
  });
  return delivered;
}

/**
 * Whether this build's push tokens are for Apple's sandbox: development builds (their provisioning
 * profile says `development`) and the simulator. TestFlight and App Store builds carry no
 * provisioning profile, so the environment reads null on a phone too: those are production. Marking
 * them sandbox sent their pushes to the wrong server, which refused the token.
 */
export function usesApnsSandbox(environment: string | null, isDevice: boolean): boolean {
  if (environment) return environment === 'development';
  return !isDevice;
}

/** "Not now" to notifications while setting up (D-24): the app won't ask by itself again. */
export async function askForPushLater(): Promise<void> {
  await tokenStore.set(LATER_KEY, 'yes').catch(() => {});
}

/** They said "Not now": ask only when they turn notifications on in Settings. */
export async function pushWanted(): Promise<boolean> {
  return !(await tokenStore.get(LATER_KEY).catch(() => null));
}

/** Whether this phone shows the app's pushes: allowed by the phone, and not switched off in the app. */
export async function pushesAllowed(): Promise<boolean> {
  return (await pushStatus()) === 'on';
}

/**
 * Whether this phone gets the app's pushes, and if not, why: switched off in the app's Settings
 * (`off`), never asked (`not_asked`: iOS's prompt can still show), or turned off in the phone's
 * settings (`blocked`: the app can't ask again, only open them).
 */
export type PushStatus = 'on' | 'off' | 'not_asked' | 'blocked' | 'unavailable';

export async function pushStatus(): Promise<PushStatus> {
  if (!pushAvailable) return 'unavailable';
  if (await pushSwitchedOff()) return 'off';
  const permission = await Notifications.getPermissionsAsync();
  return permission.granted ? 'on' : permission.canAskAgain ? 'not_asked' : 'blocked';
}

async function pushSwitchedOff(): Promise<boolean> {
  return !!(await tokenStore.get(OFF_KEY).catch(() => null));
}

/**
 * Pushes on for this phone: iOS asks if it never has (its prompt shows only once). Once someone
 * has said no there, the app can't ask again, so this opens the phone's settings instead, where
 * they turn them on. Says where that leaves things.
 */
export async function turnPushOn(): Promise<PushStatus> {
  if (!pushAvailable) return 'unavailable';
  await tokenStore.remove(OFF_KEY).catch(() => {});
  await tokenStore.remove(LATER_KEY).catch(() => {});
  const permission = await Notifications.getPermissionsAsync();
  if (!permission.granted && !permission.canAskAgain) {
    await Linking.openSettings();
    return 'blocked';
  }
  // Not reaching the API now is no reason to say no: the next launch sends the token again.
  await registerForPush({ ask: true }).catch(() => false);
  return pushStatus();
}

/**
 * Pushes off for this phone, whatever the phone allows: the API forgets it, and the app won't send
 * its token again until they're turned back on. Emails still come.
 */
export async function turnPushOff(): Promise<void> {
  await tokenStore.set(OFF_KEY, 'yes');
  try {
    await api.removePushDevice();
  } catch (error) {
    // Still on at the API's end: say so, rather than showing off.
    await tokenStore.remove(OFF_KEY).catch(() => {});
    throw error;
  }
}

/**
 * The app's screen for a job's public page (`/jobs/<state>/<suburb>/<slug>`), opened as a job card
 * opens it: the ad is loaded by its path. Null for any other path (the /jobs landing pages too).
 */
export function jobScreenOf(
  pathname: string,
): { pathname: '/jobs/[id]'; params: { id: string; path: string } } | null {
  const [root, ...segments] = pathname.split('/').filter(Boolean);
  if (root !== 'jobs') return null;
  const route = parseJobsPath(segments);
  if (route?.kind !== 'job') return null;
  return { pathname: '/jobs/[id]', params: { id: route.slug, path: `/jobs/${segments.join('/')}` } };
}

/** The website pages notices link to, and the app's screen for each: all a job seeker's. */
const SCREENS: Record<string, Href> = {
  '/applications': '/applications',
  '/inbox': '/inbox',
  '/account/endorsements': '/profile/endorsements',
  '/account/verify': '/verification',
};

/**
 * Where a tapped push goes: the app's own screen for the website link it carries, or the website
 * itself for anything the app doesn't have (a salon's pages, say).
 */
export function destinationOf(response: Notifications.NotificationResponse): Destination | null {
  return destinationOfNotice(response.notification);
}

/**
 * A screen in the app, or a page on the website. `kind`: the kind of account the screen is for
 * (D-61); left out when either may open it (a job ad).
 */
export type Destination = { screen: Href; kind?: AccountKind } | { web: string };

/** A conversation's screen (D-19), with its path, when the push is about a new message. */
export function conversationOf(
  notification: Notifications.Notification,
): { destination: Destination; path: string } | null {
  const destination = destinationOfNotice(notification);
  if (!destination || !('screen' in destination) || typeof destination.screen === 'string') {
    return null;
  }
  const { pathname, params = {} } = destination.screen as {
    pathname: string;
    params?: Record<string, string>;
  };
  if (pathname !== '/inbox/[id]' && pathname !== '/hire/conversation/[salonId]/[userId]') {
    return null;
  }
  const path = pathname.replace(/\[(\w+)\]/g, (_, name: string) => params[name] ?? '');
  return { destination, path };
}

function destinationOfNotice(notification: Notifications.Notification): Destination | null {
  const url = notification.request.content.data?.url;
  return typeof url === 'string' ? destinationOfUrl(url) : null;
}

/**
 * The app's screen for a link to the website: a push's, or one opened from an email or a message
 * (D-67, `APP_LINK_PATHS` in @salonstaff/shared), or the website itself for anything the app
 * doesn't have.
 */
export function destinationOfUrl(url: string): Destination | null {
  try {
    const { pathname, search, searchParams } = new URL(url);
    // A conversation with a salon (D-19): /inbox?c=cnv_….
    const conversation = searchParams.get('c');
    if (pathname === '/inbox' && conversation?.startsWith('cnv_')) {
      return { kind: 'seeker', screen: { pathname: '/inbox/[id]', params: { id: conversation } } };
    }
    // One application (and its conversation).
    const application = pathname.match(/^\/applications\/(app_[a-z0-9]+)$/);
    if (application?.[1]) {
      return {
        kind: 'seeker',
        screen: { pathname: '/applications/[id]', params: { id: application[1] } },
      };
    }
    // A salon's account (D-61): a reply in a conversation, and a job's new applicants.
    const salon = searchParams.get('salon');
    const withWho = searchParams.get('with');
    if (pathname === '/employer/messages' && salon?.startsWith('sln_') && withWho?.startsWith('usr_')) {
      return {
        kind: 'salon',
        screen: {
          pathname: '/hire/conversation/[salonId]/[userId]',
          params: { salonId: salon, userId: withWho },
        },
      };
    }
    // Android can't ask a link's query (D-67): a salon's messages without one.
    if (pathname === '/employer/messages') return { kind: 'salon', screen: '/messages' };
    const job = pathname.match(/^\/employer\/(sln_[a-z0-9]+)\/jobs\/(job_[a-z0-9]+)$/);
    if (job?.[1] && job[2]) {
      return {
        kind: 'salon',
        screen: { pathname: '/hire/job/[salonId]/[id]', params: { salonId: job[1], id: job[2] } },
      };
    }
    // A job's own page: a new job near them (D-48).
    const jobAd = jobScreenOf(pathname);
    if (jobAd) return { screen: jobAd };
    const screen = SCREENS[pathname.replace(/\/+$/, '') || '/'];
    if (screen) return { kind: 'seeker', screen };
    // "//host/…" would resolve to another site: only ever a page on ours.
    const web = new URL(pathname.replace(/^\/+/, '/') + search, SITE_URL);
    const site = SITE_URL.replace(/\/+$/, '');
    return web.toString().startsWith(`${site}/`) ? { web: web.toString() } : null;
  } catch {
    return null;
  }
}
