import { type AuthConfig, appleClientSecret, createAuth } from "@salonstaff/auth";
import { codeLimits, type Db, recordAudit } from "@salonstaff/db";
import { createEmailSender, type EmailSender, signInCodeEmail } from "@salonstaff/email";
import { type AccountKind, ApiError, BRAND, isAccountMobile, LIMITS } from "@salonstaff/shared";
import type { Context } from "hono";
import type { AppEnv, Env } from "../env";
import { isLocal } from "./local";

/** A setting the Worker needs is missing. Logged, and answered as a plain 500. */
export class ConfigurationError extends Error {
  override name = "ConfigurationError";
}

export { isLocal };

export function emailSenderFromEnv(env: Env): EmailSender {
  if (env.RESEND_API_KEY) {
    return createEmailSender({
      provider: "resend",
      from: env.EMAIL_FROM,
      apiKey: env.RESEND_API_KEY,
    });
  }
  if (env.MAILPIT_URL && isLocal(env)) {
    return createEmailSender({ provider: "mailpit", from: env.EMAIL_FROM, url: env.MAILPIT_URL });
  }
  throw new ConfigurationError(
    "No email provider is configured. Set the RESEND_API_KEY secret on this Worker.",
  );
}

export const appOrigins = (env: Env) =>
  env.APP_ORIGINS.split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);

/** Which of Google and Apple this Worker has the keys for. */
export const providersAvailable = (env: Env) => ({
  google: Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET),
  apple: Boolean(
    env.APPLE_CLIENT_ID && env.APPLE_TEAM_ID && env.APPLE_KEY_ID && env.APPLE_PRIVATE_KEY,
  ),
});

/** Apple's client secret lasts 30 days; one per isolate is plenty. */
let appleSecret: { value: string; madeAt: number } | undefined;
async function apple(env: Env) {
  if (!env.APPLE_CLIENT_ID || !env.APPLE_TEAM_ID || !env.APPLE_KEY_ID || !env.APPLE_PRIVATE_KEY)
    return undefined;
  if (!appleSecret || Date.now() - appleSecret.madeAt > 7 * 24 * 3600_000) {
    appleSecret = {
      value: await appleClientSecret({
        teamId: env.APPLE_TEAM_ID,
        keyId: env.APPLE_KEY_ID,
        clientId: env.APPLE_CLIENT_ID,
        privateKey: env.APPLE_PRIVATE_KEY,
      }),
      madeAt: Date.now(),
    };
  }
  return {
    clientId: env.APPLE_CLIENT_ID,
    clientSecret: appleSecret.value,
    appBundleIdentifier: env.APPLE_BUNDLE_ID,
  };
}

/** The last problem with App Review's settings that was logged: once, not on every request. */
let reviewProblemLogged: string | undefined;

/**
 * App Review's fixed-code accounts (D-28, D-61), when set: a salon's (`email`) and a job seeker's
 * (`mobile`), sharing one code. A malformed setting turns both off and logs
 * `app_review_misconfigured` naming the setting (never its value). It doesn't throw: every request
 * that reads the session builds the auth config, so throwing here took the whole API down
 * (2026-12-20).
 */
export function reviewAccount(
  env: Env,
): { email?: string | undefined; mobile?: string | undefined; code: string } | undefined {
  if (!env.APP_REVIEW_EMAIL && !env.APP_REVIEW_MOBILE && !env.APP_REVIEW_CODE) return undefined;
  const email = env.APP_REVIEW_EMAIL?.trim().toLowerCase() || undefined;
  const mobile = env.APP_REVIEW_MOBILE?.replace(/\s/g, "") || undefined;
  const code = env.APP_REVIEW_CODE?.trim() ?? "";
  const problems = [
    !/^\d{6}$/.test(code) && "APP_REVIEW_CODE isn't six digits",
    !email && !mobile && "APP_REVIEW_EMAIL and APP_REVIEW_MOBILE are both missing",
    email && !/^[^\s@]+@[^\s@]+$/.test(email) && "APP_REVIEW_EMAIL isn't an email address",
    mobile &&
      !isAccountMobile(mobile) &&
      "APP_REVIEW_MOBILE isn't an Australian or NZ mobile in +61 or +64 form",
  ].filter((problem): problem is string => typeof problem === "string");
  if (problems.length > 0) {
    const message = problems.join("; ");
    if (reviewProblemLogged !== message) {
      reviewProblemLogged = message;
      console.error(
        JSON.stringify({ level: "error", event: "app_review_misconfigured", problems }),
      );
    }
    return undefined;
  }
  return { email, mobile, code };
}

/** Whether this is App Review's salon account (D-28), which signs in by email with a fixed code. */
export function isReviewAccount(env: Env, email: string | null): boolean {
  const review = reviewAccount(env)?.email;
  return email !== null && review !== undefined && review === email.trim().toLowerCase();
}

/** Whether this is App Review's job seeker mobile (D-61), which never gets a real text. */
export function isReviewMobile(env: Env, phoneNumber: string): boolean {
  const review = reviewAccount(env)?.mobile;
  return review !== undefined && review === phoneNumber.replace(/\s/g, "");
}

/**
 * The settings for an auth instance (see packages/auth). `kind` is the kind of account it signs in
 * to and makes (D-61): `seeker` for mobile codes, `salon` for email codes, Google and Apple; left
 * out for reading a session or signing out.
 */
export async function authConfig(
  c: Context<AppEnv>,
  db: Db,
  kind?: AccountKind,
): Promise<AuthConfig> {
  const env = c.env;
  if (!env.AUTH_SECRET)
    throw new ConfigurationError("The AUTH_SECRET secret is not set on this Worker.");
  const audit = (userId: string, action: string, after?: unknown) =>
    recordAudit(
      db,
      {
        type: "user",
        id: userId,
        ip: c.req.header("CF-Connecting-IP"),
        requestId: c.get("requestId"),
      },
      { action, targetType: "user", targetId: userId, after },
    );
  const verify = c.get("phoneVerify")();
  return {
    db,
    kind,
    secret: env.AUTH_SECRET,
    baseUrl: `${env.APP_ORIGIN}/api/v1/auth`,
    trustedOrigins: appOrigins(env),
    environment: isLocal(env) ? "local" : "production",
    google:
      env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET
        ? {
            clientId: env.GOOGLE_CLIENT_ID,
            clientSecret: env.GOOGLE_CLIENT_SECRET,
            appClientIds: env.GOOGLE_IOS_CLIENT_ID ? [env.GOOGLE_IOS_CLIENT_ID] : [],
          }
        : undefined,
    apple: await apple(env),
    reviewAccount: reviewAccount(env),
    // Only so many new accounts from one address (D-41). None to count without one (tests).
    allowSignUp: async ({ ip }) => {
      if (!ip || (isLocal(env) && env.RATE_LIMITS === "off")) return true;
      return codeLimits(db).allow(`new-accounts|ip:${ip}`, {
        perHour: LIMITS.newAccountsPerIpPerHour,
        perDay: LIMITS.newAccountsPerIpPerDay,
      });
    },
    sendEmailCode: async ({ email, code, purpose }) => {
      await c
        .get("email")()
        .send(
          await signInCodeEmail({
            to: email,
            code,
            expiresInMinutes: LIMITS.otpTtlMinutes,
            purpose,
          }),
        );
    },
    sendSmsCode: async ({ phoneNumber, code }) => {
      // Twilio Verify makes and sends its own code (D-23).
      if (verify) return verify.start(phoneNumber, "sms");
      await c
        .get("sms")()
        .send({
          to: phoneNumber,
          body: `${code} is your ${BRAND.name} code. It expires in ${LIMITS.otpTtlMinutes} minutes.`,
        });
    },
    checkSmsCode: verify
      ? async ({ phoneNumber, code }) => {
          try {
            return await verify.check(phoneNumber, code);
          } catch (error) {
            // Expired or used up: just not the right code, as Better Auth sees it.
            if (error instanceof ApiError && error.code === "link_expired") return false;
            throw error;
          }
        }
      : undefined,
    onSignUp: ({ userId }) => audit(userId, "auth.signed_up"),
    onSignIn: ({ userId }) => audit(userId, "auth.signed_in"),
    onLink: ({ userId, provider }) => audit(userId, "auth.provider_connected", { provider }),
  };
}

/** An auth instance for this request, for one kind of account (`authConfig`). */
export async function authFor(c: Context<AppEnv>, kind?: AccountKind) {
  return createAuth(await authConfig(c, await c.get("db")(), kind));
}
