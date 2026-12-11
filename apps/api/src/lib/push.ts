import type { PushDevice, PushPlatform } from "@salonstaff/db";
import { type EmailSender, pushAsEmail } from "@salonstaff/email";
import { importPKCS8, SignJWT } from "jose";
import type { Env } from "../env";
import { isLocal } from "./local";

export interface PushMessage {
  /** Whose phone, for the local stand-in. */
  userId: string;
  title: string;
  body: string;
  /** A website link: the app opens its own screen for it (D-15). */
  url: string;
  /** The number on the app's icon: their unread messages (`unreadOnAppIcon`). Left as it was when unset. */
  badge?: number;
}

export interface PushSender {
  /** False when Apple or Firebase says the token no longer works: forget the device. */
  send(device: PushDevice, message: PushMessage): Promise<boolean>;
}

/** The Android notification channel pushes go to; the app makes it (lib/push-notifications.ts). */
export const ANDROID_CHANNEL = "default";

// ---------- Apple (iOS) ----------

/** Apple lets a provider token live an hour and wants it reused, not remade per push. */
let providerToken: { value: string; keyId: string; madeAt: number } | undefined;

async function apnsToken(
  env: Required<Pick<Env, "APNS_KEY_ID" | "APNS_PRIVATE_KEY" | "APPLE_TEAM_ID">>,
) {
  const fresh =
    providerToken?.keyId === env.APNS_KEY_ID && Date.now() - providerToken.madeAt < 40 * 60_000;
  if (!fresh) {
    const key = await importPKCS8(env.APNS_PRIVATE_KEY.replace(/\\n/g, "\n"), "ES256");
    const value = await new SignJWT({})
      .setProtectedHeader({ alg: "ES256", kid: env.APNS_KEY_ID })
      .setIssuer(env.APPLE_TEAM_ID)
      .setIssuedAt()
      .sign(key);
    providerToken = { value, keyId: env.APNS_KEY_ID, madeAt: Date.now() };
  }
  return (providerToken as { value: string }).value;
}

/** Reasons Apple gives for a token that will never work again. */
const GONE = new Set(["BadDeviceToken", "Unregistered", "DeviceTokenNotForTopic"]);

function apnsSender(env: Env): PushSender["send"] | null {
  const { APNS_KEY_ID, APNS_PRIVATE_KEY, APPLE_TEAM_ID, APPLE_BUNDLE_ID } = env;
  if (!APNS_KEY_ID || !APNS_PRIVATE_KEY || !APPLE_TEAM_ID || !APPLE_BUNDLE_ID) return null;
  return async (device, message) => {
    const host = device.sandbox ? "api.sandbox.push.apple.com" : "api.push.apple.com";
    const res = await fetch(`https://${host}/3/device/${device.token}`, {
      method: "POST",
      headers: {
        authorization: `bearer ${await apnsToken({ APNS_KEY_ID, APNS_PRIVATE_KEY, APPLE_TEAM_ID })}`,
        "apns-topic": APPLE_BUNDLE_ID,
        "apns-push-type": "alert",
        "apns-priority": "10",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        aps: {
          alert: { title: message.title, body: message.body },
          sound: "default",
          ...(message.badge === undefined ? {} : { badge: message.badge }),
        },
        // expo-notifications reads a push's data from `body`.
        body: { url: message.url },
      }),
    });
    if (res.ok) return true;
    const reason = ((await res.json().catch(() => ({}))) as { reason?: string }).reason ?? "";
    if (res.status === 410 || GONE.has(reason)) {
      console.warn(
        JSON.stringify({
          level: "warn",
          event: "apns_token_refused",
          host,
          status: res.status,
          reason,
        }),
      );
      return false;
    }
    throw new Error(`APNs refused the push (${res.status} ${reason})`);
  };
}

// ---------- Firebase Cloud Messaging (Android) ----------

/** Google's access tokens last an hour; one per isolate, remade after 50 minutes. */
let fcmAccess: { value: string; email: string; madeAt: number } | undefined;

async function fcmToken(email: string, privateKey: string): Promise<string> {
  if (fcmAccess?.email === email && Date.now() - fcmAccess.madeAt < 50 * 60_000) {
    return fcmAccess.value;
  }
  const key = await importPKCS8(privateKey.replace(/\\n/g, "\n"), "RS256");
  const assertion = await new SignJWT({
    scope: "https://www.googleapis.com/auth/firebase.messaging",
  })
    .setProtectedHeader({ alg: "RS256", typ: "JWT" })
    .setIssuer(email)
    .setAudience("https://oauth2.googleapis.com/token")
    .setIssuedAt()
    .setExpirationTime("1h")
    .sign(key);
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion,
    }),
  });
  if (!res.ok) throw new Error(`Google refused the FCM service account (${res.status})`);
  const { access_token } = (await res.json()) as { access_token: string };
  fcmAccess = { value: access_token, email, madeAt: Date.now() };
  return access_token;
}

function fcmSender(env: Env): PushSender["send"] | null {
  const { FCM_PROJECT_ID, FCM_CLIENT_EMAIL, FCM_PRIVATE_KEY } = env;
  if (!FCM_PROJECT_ID || !FCM_CLIENT_EMAIL || !FCM_PRIVATE_KEY) return null;
  return async (device, message) => {
    const res = await fetch(
      `https://fcm.googleapis.com/v1/projects/${FCM_PROJECT_ID}/messages:send`,
      {
        method: "POST",
        headers: {
          authorization: `Bearer ${await fcmToken(FCM_CLIENT_EMAIL, FCM_PRIVATE_KEY)}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          message: {
            token: device.token,
            // A data-only message: expo-notifications shows it (also while the app is open) from
            // `title`, `message`, `channelId` and `badge`, and gives the app `body` as the push's data.
            data: {
              title: message.title,
              message: message.body,
              body: JSON.stringify({ url: message.url }),
              channelId: ANDROID_CHANNEL,
              // The notification's number, which launchers that show counts put on the icon.
              ...(message.badge === undefined ? {} : { badge: String(message.badge) }),
            },
            android: { priority: "high" },
          },
        }),
      },
    );
    if (res.ok) return true;
    const error = (
      (await res.json().catch(() => ({}))) as {
        error?: { status?: string; details?: { errorCode?: string }[] };
      }
    ).error;
    const code = error?.details?.find((d) => d.errorCode)?.errorCode ?? error?.status ?? "";
    // The app was removed or its token replaced; a token that isn't one never will be.
    if (res.status === 404 || code === "UNREGISTERED" || code === "INVALID_ARGUMENT") return false;
    throw new Error(`FCM refused the push (${res.status} ${code})`);
  };
}

// ---------- Both ----------

/** Whether pushes reach this kind of phone: its push service is set up (locally they go to Mailpit instead). */
export function pushesReachPhones(env: Env, platform: PushPlatform): boolean {
  return (platform === "ios" ? apnsSender(env) : fcmSender(env)) !== null;
}

/**
 * Apple's push service (APNs) for iPhones and Firebase Cloud Messaging for Android phones, each
 * when the API has its key; locally without them, Mailpit (as an email to push+<userId>@local.test).
 * Null when pushes can't be sent: notices still go by email.
 */
export function pushSenderFromEnv(env: Env, email: () => EmailSender): PushSender | null {
  const apple = apnsSender(env);
  const google = fcmSender(env);
  if (isLocal(env) && (!apple || !google)) {
    // Locally, a phone whose push service isn't set up gets its pushes in Mailpit.
    return {
      async send(device, message) {
        const real = device.platform === "ios" ? apple : google;
        if (real) return real(device, message);
        await email().send(pushAsEmail(message));
        return true;
      },
    };
  }
  if (!apple && !google) return null;
  return {
    async send(device, message) {
      const real = device.platform === "ios" ? apple : google;
      // No key for this kind of phone: keep the device, it'll get pushes once there is one.
      return real ? real(device, message) : true;
    },
  };
}
