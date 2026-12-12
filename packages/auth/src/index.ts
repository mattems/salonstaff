/**
 * Sign-in for Salon Staff. Better Auth does the work; everything else in the codebase goes
 * through this package, so replacing it later means changing this package only.
 *
 * Ways in (one flow for sign-in and sign-up: an account is made the first time). The way says
 * which kind of account (D-61):
 *  - a job seeker's: a 6-digit code by SMS (phoneNumber, sent with Twilio)
 *  - a salon's: Google, Apple, or a 6-digit code by email (emailOTP)
 * There are no passwords. Changing the account's email sends a code to the new address first. Mobile apps use the bearer plugin: the session token in a header.
 *
 * Each instance is made for one kind (`AuthConfig.kind`, see kind-scope.ts): the two kinds share
 * the users table, and an email or mobile is unique per kind.
 *
 * One exception, for App Review (D-28): Apple's reviewer can't receive a code, so one review
 * address (a salon's account) and one review mobile (a job seeker's) sign in with a fixed code.
 * Only when they're set as secrets.
 */
import { type Db, schema } from "@salonstaff/db";
import {
  type AccountKind,
  BRAND,
  isAccountMobile,
  isStandInEmail,
  LIMITS,
  MOBILE_ONLY_MESSAGE,
  PHONE_EMAIL_DOMAIN,
  type SignInMethod,
  signInAllowed,
  uuidv7,
} from "@salonstaff/shared";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { APIError } from "better-auth/api";
import { makeSignature } from "better-auth/crypto";
import { bearer, emailOTP, phoneNumber } from "better-auth/plugins";
import { importPKCS8, SignJWT } from "jose";
import { scopedToKind } from "./kind-scope";

/** Where the sign-in endpoints live on the API. */
export const AUTH_PATH = "/v1/auth";

/** People who sign up by mobile get a stand-in address until they add a real one (shared). */
export { isStandInEmail, PHONE_EMAIL_DOMAIN } from "@salonstaff/shared";

const DAY_SECONDS = 24 * 60 * 60;

/** The other ways in, besides an email or SMS code. */
export const SOCIAL_PROVIDERS = ["google", "apple"] as const;
export type SocialProvider = (typeof SOCIAL_PROVIDERS)[number];

export interface OAuthCredentials {
  clientId: string;
  clientSecret: string;
}

export interface AuthConfig {
  db: Db;
  /**
   * The kind of account this instance signs in to, and makes (D-61): `seeker` for mobile codes,
   * `salon` for email codes, Google and Apple. Unset (reading a session, signing out), it looks
   * nobody up by email or mobile and makes no account.
   */
  kind?: AccountKind | undefined;
  /** Signs session cookies. Different in every environment. */
  secret: string;
  /**
   * The public address of the sign-in endpoints, e.g. https://salonstaff.com.au/api/v1/auth.
   * Google and Apple send people back here, so it must be the website's own origin.
   */
  baseUrl: string;
  /** Origins of our web apps: the only places a sign-in may redirect to. */
  trustedOrigins: string[];
  environment: "local" | "production";
  /**
   * `appClientIds`: the apps' own client IDs (iOS), accepted as the audience of the ID tokens the
   * apps send, as well as `clientId`. Android's tokens are issued for `clientId` (the web client).
   */
  google?: (OAuthCredentials & { appClientIds?: string[] | undefined }) | undefined;
  /** `clientSecret` is the short-lived JWT from `appleClientSecret`. */
  apple?: (OAuthCredentials & { appBundleIdentifier?: string | undefined }) | undefined;
  /** `change-email` when the code proves a new address for the account. */
  sendEmailCode: (message: {
    email: string;
    code: string;
    purpose: "sign-in" | "change-email";
  }) => Promise<void>;
  /**
   * Sends a sign-in or mobile-change code. With `checkSmsCode`, an outside service (Twilio Verify,
   * D-23) makes its own code: `code` is then ignored.
   */
  sendSmsCode: (message: { phoneNumber: string; code: string }) => Promise<void>;
  /** Checks an SMS code with the outside service that sent it, instead of the stored one. */
  checkSmsCode?: ((message: { phoneNumber: string; code: string }) => Promise<boolean>) | undefined;
  /**
   * App Review's accounts (D-28, D-61): signing in as `email` (a salon's account) or `mobile` (a
   * job seeker's) takes `code` (six digits) instead of a code sent there. Nothing is sent to them.
   */
  reviewAccount?:
    | { email?: string | undefined; mobile?: string | undefined; code: string }
    | undefined;
  /**
   * Asked before an account is made, with the caller's IP address (`CF-Connecting-IP`, null when
   * there's none): false refuses it as too many (D-41's cap on new accounts per address).
   */
  allowSignUp?: ((caller: { ip: string | null }) => Promise<boolean>) | undefined;
  /** Called once an account exists, for the audit log. */
  onSignUp?: ((person: { userId: string }) => Promise<void>) | undefined;
  /** Called when Google or Apple is connected to an account, for the audit log. */
  onLink?: ((event: { userId: string; provider: string }) => Promise<void>) | undefined;
  /** Called each time a session starts, for the audit log. */
  onSignIn?: ((event: { userId: string; ip: string | null }) => Promise<void>) | undefined;
  /**
   * Only for "Lost your number?" (D-41, `POST /v1/auth/recover`), with `kind: "seeker"`: an email
   * code then signs in a job seeker, and `onLostMobile` runs first, once the code is proven, to
   * take their mobile off the account. An unknown address makes no account.
   */
  recovery?: { onLostMobile: (userId: string) => Promise<void> } | undefined;
}

const suspended = () =>
  new APIError("FORBIDDEN", {
    code: "ACCOUNT_SUSPENDED",
    message: `This account has been suspended. Contact ${BRAND.supportEmail} if you think this is a mistake.`,
  });

const mobileOnly = () =>
  new APIError("FORBIDDEN", { code: "MOBILE_ONLY", message: MOBILE_ONLY_MESSAGE });

const wrongKind = () =>
  new APIError("FORBIDDEN", {
    code: "WRONG_KIND",
    message: "Salon accounts sign in with an email code, Google or Apple.",
  });

/** Which way someone is signing in (or connecting), from the endpoint doing it; null for others. */
function signInMethodOf(context: unknown): SignInMethod | null {
  const ctx = context as {
    path?: string;
    params?: { id?: unknown };
    body?: { provider?: unknown };
  } | null;
  const provider = (value: unknown) => (value === "google" || value === "apple" ? value : null);
  switch (ctx?.path) {
    case "/phone-number/verify":
      return "mobile";
    case "/sign-in/email-otp":
      return "email";
    case "/sign-in/social":
    case "/link-social":
      return provider(ctx.body?.provider);
    case "/callback/:id":
      return provider(ctx.params?.id);
    default:
      return null;
  }
}

export function createAuth(config: AuthConfig) {
  const codeTtl = LIMITS.otpTtlMinutes * 60;
  const review = config.reviewAccount;
  const isReviewSignIn = (email: string, type: string) =>
    review?.email !== undefined && type === "sign-in" && email.toLowerCase() === review.email;
  const isReviewMobile = (number: string) =>
    review?.mobile !== undefined && number === review.mobile;
  const recovering = config.recovery !== undefined && config.kind === "seeker";
  /**
   * Refuses a sign-in, or connecting Google or Apple, any way but the one the account's kind uses
   * (D-61, `signInAllowed`). Each instance only finds and makes accounts of its own kind, so this
   * is the last word rather than the first. Ways the library has no endpoint for (local dev login)
   * aren't checked.
   */
  async function requireAllowedMethod(userId: string, context: unknown) {
    const method = signInMethodOf(context);
    if (!method) return;
    const ctx = context as {
      context?: { internalAdapter?: { findUserById(id: string): Promise<unknown> } };
    };
    const user = (await ctx.context?.internalAdapter?.findUserById(userId)) as {
      kind?: AccountKind | null;
    } | null;
    if (!user?.kind) return;
    if (!signInAllowed({ method, kind: user.kind, recovering })) {
      throw user.kind === "seeker" ? mobileOnly() : wrongKind();
    }
    if (recovering && method === "email") await config.recovery?.onLostMobile(userId);
  }
  return betterAuth({
    appName: BRAND.name,
    baseURL: config.baseUrl,
    secret: config.secret,
    trustedOrigins: config.trustedOrigins,
    onAPIError: { errorURL: `${new URL(config.baseUrl).origin}/sign-in` },
    database: scopedToKind(
      drizzleAdapter(config.db, {
        provider: "pg",
        schema: {
          user: schema.users,
          session: schema.sessions,
          account: schema.accounts,
          verification: schema.verifications,
        },
      }),
      config.kind,
    ),

    socialProviders: {
      ...(config.google
        ? {
            google: {
              // The first is the web client, used for the website's sign-in; the rest are
              // accepted as ID-token audiences from the apps.
              clientId: [config.google.clientId, ...(config.google.appClientIds ?? [])],
              clientSecret: config.google.clientSecret,
              prompt: "select_account" as const,
            },
          }
        : {}),
      ...(config.apple ? { apple: config.apple } : {}),
    },
    plugins: [
      emailOTP({
        otpLength: 6,
        expiresIn: codeTtl,
        allowedAttempts: LIMITS.otpMaxAttempts,
        storeOTP: "hashed",
        // Recovery is for accounts that exist.
        disableSignUp: config.recovery !== undefined,
        // The review account's code is fixed and never sent; everyone else's is random.
        generateOTP: ({ email, type }) => (isReviewSignIn(email, type) ? review?.code : undefined),
        sendVerificationOTP: async ({ email, otp, type }) => {
          if (isReviewSignIn(email, type)) return;
          await config.sendEmailCode({
            email,
            code: otp,
            purpose: type === "change-email" ? "change-email" : "sign-in",
          });
        },
        // The API's /v1/me/email routes call these (they audit it and tell the old address).
        changeEmail: { enabled: true },
      }),
      phoneNumber({
        otpLength: 6,
        expiresIn: codeTtl,
        allowedAttempts: LIMITS.otpMaxAttempts,
        // Australian or NZ mobiles only: a code is never texted to a landline.
        phoneNumberValidator: (value) => isAccountMobile(value),
        sendOTP: async ({ phoneNumber: number, code }, context) => {
          // App Review's mobile (D-61): nothing is sent, and its code is the fixed one.
          if (isReviewMobile(number) && review) return useReviewCode(context, number, review.code);
          try {
            await config.sendSmsCode({ phoneNumber: number, code });
          } catch (error) {
            throw asAuthError(error);
          }
        },
        ...(config.checkSmsCode
          ? {
              verifyOTP: async (message: { phoneNumber: string; code: string }) =>
                isReviewMobile(message.phoneNumber)
                  ? message.code === review?.code
                  : (config.checkSmsCode?.(message) ?? false),
            }
          : {}),
        signUpOnVerification: {
          getTempEmail: (number) => `${number.replace(/[^\d]/g, "")}@${PHONE_EMAIL_DOMAIN}`,
          getTempName: () => "",
        },
      }),
      // Only a signed token (what `set-auth-token` carries): a raw session token, from a database
      // read or a backup, isn't enough to act as someone.
      bearer({ requireSignature: true }),
    ],

    user: {
      additionalFields: {
        // Set by kind-scope.ts when the account is made (D-61); never by the person.
        kind: { type: "string", required: false, input: false },
        // A salon account's phone, set with PATCH /v1/me (D-61).
        contactPhone: { type: "string", required: false, input: false },
        suspendedAt: { type: "date", required: false, input: false },
        // Staff's note: never sent back to the person (`/get-session`).
        suspendedReason: { type: "string", required: false, input: false, returned: false },
      },
    },

    account: {
      accountLinking: {
        enabled: true,
        // No trusted providers: a Google or Apple sign-in joins an existing account by email only
        // when the provider says that address is verified. Trusting them by name would skip
        // that check.
        // Connecting Google or Apple from the account page: its address needn't be the account's
        // (a mobile-only account has none, and people use a different Gmail for work).
        allowDifferentEmails: true,
      },
    },

    session: {
      expiresIn: LIMITS.sessionDays * DAY_SECONDS,
      updateAge: DAY_SECONDS,
    },

    databaseHooks: {
      account: {
        create: {
          // Connecting Google or Apple (or a first sign-in with one joining an account by email).
          before: async (account, context) => {
            await requireAllowedMethod(account.userId, context);
            return { data: account };
          },
          after: async (account) => {
            if (SOCIAL_PROVIDERS.includes(account.providerId as SocialProvider)) {
              await config.onLink?.({ userId: account.userId, provider: account.providerId });
            }
          },
        },
      },
      user: {
        create: {
          before: async (user, context) => {
            if (config.allowSignUp) {
              const ip =
                context?.headers?.get("cf-connecting-ip") ??
                context?.request?.headers.get("cf-connecting-ip") ??
                null;
              if (!(await config.allowSignUp({ ip }))) {
                throw new APIError("TOO_MANY_REQUESTS", {
                  message: "Too many new accounts from here. Try again later.",
                });
              }
            }
            return { data: user };
          },
          after: async (user) => {
            await config.onSignUp?.({ userId: user.id });
          },
        },
      },
      session: {
        create: {
          before: async (session, context) => {
            const user = await context?.context.internalAdapter.findUserById(session.userId);
            if ((user as { suspendedAt?: Date | null } | null)?.suspendedAt) throw suspended();
            await requireAllowedMethod(session.userId, context);
            return { data: session };
          },
          after: async (session) => {
            await config.onSignIn?.({ userId: session.userId, ip: session.ipAddress ?? null });
          },
        },
      },
    },

    // Cloudflare rate-limit bindings on the API do this (apps/api/cloudflare.config.ts).
    rateLimit: { enabled: false },

    advanced: {
      cookiePrefix:
        config.environment === "production" ? BRAND.slug : `${BRAND.slug}-${config.environment}`,
      useSecureCookies: config.environment !== "local",
      ipAddress: { ipAddressHeaders: ["cf-connecting-ip"] },
      database: { generateId: () => uuidv7() },
    },
  });
}

export type Auth = ReturnType<typeof createAuth>;

/**
 * Makes App Review's fixed code the one the library just stored for its mobile (D-61), when it
 * checks codes itself (without Twilio Verify, whose check `verifyOTP` replaces for that number).
 * The library keeps a mobile's code as `<code>:<attempts>` under `phone-number-otp-<number>`.
 */
async function useReviewCode(context: unknown, number: string, code: string): Promise<void> {
  const internal = (
    context as {
      context?: {
        internalAdapter?: {
          updateVerificationByIdentifier(id: string, data: { value: string }): Promise<unknown>;
        };
      };
    } | null
  )?.context?.internalAdapter;
  await internal?.updateVerificationByIdentifier(`phone-number-otp-${number}`, {
    value: `${code}:0`,
  });
}

export interface SessionUser {
  id: string;
  /** A job seeker's account or a salon's (D-61). */
  kind: AccountKind;
  name: string;
  /** Null when the account has only the stand-in address from a mobile sign-up. */
  email: string | null;
  /** Set only by a code-verified flow: an SMS sign-in or POST /v1/me/mobile. */
  phoneNumber: string | null;
  /** A salon account's phone: optional and never verified (D-61). Null for a job seeker's. */
  contactPhone: string | null;
  suspendedAt: Date | null;
  createdAt: Date;
}

export interface CurrentSession {
  user: SessionUser;
  session: { id: string; token: string; createdAt: Date; expiresAt: Date };
}

/** The signed-in person for a request (cookie or bearer token), or null. Banned people get null. */
export async function getSession(auth: Auth, headers: Headers): Promise<CurrentSession | null> {
  const result = await auth.api.getSession({ headers });
  if (!result) return null;
  const user = result.user as typeof result.user & {
    kind?: AccountKind | null;
    phoneNumber?: string | null;
    phoneNumberVerified?: boolean | null;
    contactPhone?: string | null;
    suspendedAt?: Date | null;
  };
  if (user.suspendedAt) return null;
  return {
    user: {
      id: user.id,
      kind: user.kind === "salon" ? "salon" : "seeker",
      name: user.name,
      email: isStandInEmail(user.email) ? null : user.email,
      phoneNumber: user.phoneNumberVerified ? (user.phoneNumber ?? null) : null,
      contactPhone: user.kind === "salon" ? (user.contactPhone ?? null) : null,
      suspendedAt: user.suspendedAt ?? null,
      createdAt: user.createdAt,
    },
    session: {
      id: result.session.id,
      token: result.session.token,
      createdAt: result.session.createdAt,
      expiresAt: result.session.expiresAt,
    },
  };
}

/** Why an email change was refused, in words the API can turn into its own errors. */
export type EmailChangeProblem =
  | "same"
  | "invalid_code"
  | "expired"
  | "too_many_attempts"
  | "in_use";

export type EmailChangeResult =
  | { ok: true; headers: Headers }
  | { ok: false; problem: EmailChangeProblem };

function emailChangeProblem(error: unknown): EmailChangeProblem | null {
  if (!(error instanceof APIError)) return null;
  const body = (error.body ?? {}) as { code?: string; message?: string };
  const said = `${body.code ?? ""} ${body.message ?? error.message}`.toLowerCase();
  if (said.includes("expired") || said.includes("otp not found")) return "expired";
  if (said.includes("too many")) return "too_many_attempts";
  if (said.includes("invalid otp") || said.includes("invalid_otp")) return "invalid_code";
  if (said.includes("already in use") || said.includes("already exists")) return "in_use";
  if (said.includes("is the same")) return "same";
  return null;
}

/**
 * A problem the person can act on (an \`ApiError\` with a 4xx status: a number that can't take a
 * text, too many codes) as Better Auth's own error, so the sign-in endpoint answers with it
 * rather than a 500. Anything else is left as it is.
 */
function asAuthError(error: unknown): unknown {
  const { status, message } = (error ?? {}) as { status?: unknown; message?: unknown };
  if (typeof message !== "string") return error;
  if (status === 429) return new APIError("TOO_MANY_REQUESTS", { message });
  if (status === 400) return new APIError("BAD_REQUEST", { message });
  return error;
}

async function changing(run: () => Promise<Headers>): Promise<EmailChangeResult> {
  try {
    return { ok: true, headers: await run() };
  } catch (error) {
    const problem = emailChangeProblem(error);
    if (problem) return { ok: false, problem };
    throw error;
  }
}

/**
 * Step one of changing the signed-in person's email: a code to the new address. When the
 * address already belongs to another account nothing is sent, and the answer is the same, so
 * nobody can find out who has an account.
 */
export function requestEmailChange(auth: Auth, headers: Headers, newEmail: string) {
  return changing(async () => {
    await auth.api.requestEmailChangeEmailOTP({ headers, body: { newEmail } });
    return new Headers();
  });
}

/**
 * Step two: the code from the new address. On success the account's email is the new one
 * (verified); `headers` carries the refreshed session cookie to pass on.
 */
export function confirmEmailChange(auth: Auth, headers: Headers, newEmail: string, code: string) {
  return changing(async () => {
    const result = await auth.api.changeEmailEmailOTP({
      headers,
      body: { newEmail, otp: code },
      returnHeaders: true,
    });
    return result.headers;
  });
}

/**
 * Step one of changing (or adding) the signed-in person's mobile (D-13): a code by SMS to the new
 * number. The caller checks first that no other account has it.
 */
export function requestMobileChange(auth: Auth, phoneNumber: string) {
  return changing(async () => {
    await auth.api.sendPhoneNumberOTP({ body: { phoneNumber } });
    return new Headers();
  });
}

/** Step two: the code from the new number. On success the account's mobile is the new one, verified. */
export function confirmMobileChange(
  auth: Auth,
  headers: Headers,
  phoneNumber: string,
  code: string,
) {
  return changing(async () => {
    await auth.api.verifyPhoneNumber({
      headers,
      body: { phoneNumber, code, updatePhoneNumber: true },
    });
    return new Headers();
  });
}

/**
 * Sign in with Apple's client secret: a JWT signed with your Apple key, valid for up to six
 * months. Made fresh when the API starts handling sign-ins, so nobody has to rotate it by hand.
 */
export async function appleClientSecret(options: {
  teamId: string;
  keyId: string;
  clientId: string;
  /** The .p8 key's contents. */
  privateKey: string;
}): Promise<string> {
  const key = await importPKCS8(options.privateKey.replace(/\\n/g, "\n"), "ES256");
  return new SignJWT({})
    .setProtectedHeader({ alg: "ES256", kid: options.keyId })
    .setIssuer(options.teamId)
    .setSubject(options.clientId)
    .setAudience("https://appleid.apple.com")
    .setIssuedAt()
    .setExpirationTime("30d")
    .sign(key);
}

/**
 * Local development only: signs in as `email` (making the account if needed) without a code,
 * and returns the session cookie to set. The API exposes this only when ENVIRONMENT is local.
 */
export async function signInWithoutCode(
  config: AuthConfig & { kind: AccountKind },
  /** `phoneNumber`: a verified mobile for a new job seeker's account (D-41). */
  person: { email: string; name: string; phoneNumber?: string | undefined },
  /** Kept with the session, as a real sign-in keeps them, for "Where you're signed in". */
  device: { ipAddress?: string | undefined; userAgent?: string | undefined } = {},
): Promise<string> {
  const auth = createAuth(config);
  const context = await auth.$context;
  const email = person.email.toLowerCase();
  const existing = await context.internalAdapter.findUserByEmail(email);
  // The same rule as a real sign-in: a banned person gets no session.
  if ((existing?.user as { suspendedAt?: Date | null } | undefined)?.suspendedAt) throw suspended();
  const user =
    existing?.user ??
    (await context.internalAdapter.createUser(
      {
        email,
        name: person.name,
        emailVerified: true,
        ...(person.phoneNumber
          ? { phoneNumber: person.phoneNumber, phoneNumberVerified: true }
          : {}),
      },
      { method: "email-otp" },
    ));
  const session = await context.internalAdapter.createSession(user.id, false, {
    ipAddress: device.ipAddress ?? "",
    userAgent: device.userAgent ?? "",
  });
  return sessionCookie(config, await signSessionToken(config, session.token));
}

/**
 * A session's token signed the way the library signs it, so it reads it as its own: the value of
 * the website's session cookie, and the mobile app's bearer token.
 */
export async function signSessionToken(config: AuthConfig, token: string): Promise<string> {
  const context = await createAuth(config).$context;
  return `${token}.${await makeSignature(token, context.secret)}`;
}

/** The `Set-Cookie` value that signs the website in with a signed session token. */
export async function sessionCookie(config: AuthConfig, signedToken: string): Promise<string> {
  const { name, attributes } = (await createAuth(config).$context).authCookies.sessionToken;
  return `${name}=${encodeURIComponent(signedToken)}; Path=${attributes.path ?? "/"}; HttpOnly; SameSite=Lax`;
}
