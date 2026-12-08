import { AUTH_PATH, createAuth, signInWithoutCode } from "@salonstaff/auth";
import { codeLimits, type Db, signIns } from "@salonstaff/db";
import { BRAND, LIMITS } from "@salonstaff/shared";
import { type Context, Hono } from "hono";
import { z } from "zod";
import type { AppEnv } from "../env";
import { userActor } from "../lib/actor";
import { authConfig, isLocal } from "../lib/auth-config";
import { requireRealMobile } from "../lib/line-type";
import { appUrl, sendEmail } from "../lib/notify";
import { requireHuman } from "../lib/turnstile";
import { localNumberRefused, mayReach } from "../lib/verify";

export const auth = new Hono<AppEnv>();

const LIMITED = new Set([
  "/email-otp/send-verification-otp",
  "/phone-number/send-otp",
  "/sign-in/email-otp",
  "/phone-number/verify",
]);

/**
 * The only Better Auth endpoints anyone can reach: the ones the website and the app call.
 * Everything else the library registers is a 404, whatever a later version adds. That includes
 * its password routes (there are no passwords: `/email-otp/reset-password` and
 * `/sign-in/phone-number` would make one), and the routes with an audited /v1/me equivalent:
 * changing the email (/v1/me/email), the mobile (/v1/me/mobile: `updatePhoneNumber` on
 * /phone-number/verify is refused below), the name (PATCH /v1/me), sessions (/v1/me/sessions) and
 * disconnecting Google or Apple (/v1/me/sign-in-methods). Job seekers are refused every way but
 * their mobile by the auth package's session hook (D-41, `signInAllowed`).
 */
export const ALLOWED = new Set([
  "/sign-in/social",
  "/link-social",
  "/sign-in/email-otp",
  "/email-otp/send-verification-otp",
  "/phone-number/send-otp",
  "/phone-number/verify",
  "/get-session",
  "/sign-out",
  "/error",
  "/ok",
]);
/** Where Google and Apple send people back. */
const CALLBACK = /^\/callback\/(google|apple)$/;

/** Sending and checking codes share one per-IP limit, wherever they're asked for. */
export async function withinCodeLimit(c: Context<AppEnv>): Promise<boolean> {
  if (c.env.ENVIRONMENT === "local" && c.env.RATE_LIMITS === "off") return true;
  const key = `auth:${c.req.header("CF-Connecting-IP") ?? "unknown"}`;
  return (await c.env.AUTH_RATE_LIMITER.limit({ key })).success;
}

/**
 * Whether one more code may go to this email or mobile: only so many an hour and a day from one
 * caller, a higher number from everyone together, fewer to a mobile (D-41), and only so many from
 * one IP address to anywhere (`codeLimits`). Counts it when allowed.
 */
export async function withinDestinationLimit(
  c: Context<AppEnv>,
  destination: string,
): Promise<boolean> {
  if (c.env.ENVIRONMENT === "local" && c.env.RATE_LIMITS === "off") return true;
  const limits = codeLimits(await c.get("db")());
  const known = c.req.header("CF-Connecting-IP");
  const ip = known ?? "unknown";
  const mobile = destination.startsWith("+");
  // Widest first: a limit that stops it isn't counted against the narrower ones. Every request
  // has an address deployed; without one (tests), there's nobody to cap.
  return (
    (!known ||
      (await limits.allow(`code-sends|ip:${known}`, {
        perHour: LIMITS.otpSendsPerIpPerHour,
        perDay: LIMITS.otpSendsPerIpPerDay,
      }))) &&
    (await limits.allow(
      destination,
      mobile
        ? { perHour: LIMITS.otpMobilePerHour, perDay: LIMITS.otpMobilePerDay }
        : { perHour: LIMITS.otpDestinationPerHour, perDay: LIMITS.otpDestinationPerDay },
    )) &&
    (await limits.allow(`${destination}|ip:${ip}`))
  );
}

const tooMany = (c: Context<AppEnv>) =>
  c.json({ code: "rate_limited", message: "Too many attempts. Wait a while and try again." }, 429);

const NOBODY = "00000000-0000-0000-0000-000000000000";

/** Whether some account already has this mobile. */
const mobileKnown = (db: Db, phoneNumber: string) =>
  signIns(db, NOBODY).mobileTakenByOther(phoneNumber);

/** A random Australian mobile no account has, for a new demo job seeker. */
async function unusedMobile(db: Db): Promise<string> {
  for (;;) {
    const digits = crypto.getRandomValues(new Uint32Array(1))[0] ?? 0;
    const number = `+614${String(digits % 1e8).padStart(8, "0")}`;
    if (!(await mobileKnown(db, number))) return number;
  }
}

/**
 * Local development only: sign in as a demo person without a code. Anywhere else it 404s.
 * The springboard lists the demo accounts. A new demo job seeker gets a verified mobile, as a
 * real one signs up with (D-41); `role: "employer"` is someone setting up a salon, with none.
 */
auth.post(`${AUTH_PATH}/dev-login`, async (c) => {
  if (!isLocal(c.env)) return c.notFound();
  const body = (await c.req.json().catch(() => ({}))) as { email?: string; role?: string };
  const salon = body.role === "employer";
  const email = body.email ?? (salon ? "owner1@salonstaff.test" : "seeker@salonstaff.test");
  const db = await c.get("db")();
  const cookie = await signInWithoutCode(
    await authConfig(c, db),
    { email, name: "", phoneNumber: salon ? undefined : await unusedMobile(db) },
    { ipAddress: c.req.header("CF-Connecting-IP"), userAgent: c.req.header("User-Agent") },
  );
  c.header("Set-Cookie", cookie, { append: true });
  // The mobile app signs in with the same session as a bearer token (the cookie's signed value).
  const token = decodeURIComponent(cookie.slice(cookie.indexOf("=") + 1, cookie.indexOf(";")));
  return c.json({ signed_in: true, token });
});

const recoverSchema = z.object({
  email: z.email().trim().toLowerCase(),
  otp: z.string().regex(/^\d{6}$/),
});

/**
 * "Lost your number?" (D-41). A job seeker signs in with a code to their email, asked for with
 * /email-otp/send-verification-otp (`type: "sign-in"`) as usual. Their mobile comes off the account
 * and every other session ends; the job seeker side stays closed until they verify a mobile again.
 * Audited, and the email is told. Anyone else (on a salon's team, or with no mobile) is just signed
 * in. No account is made for an unknown address. Answers as `/sign-in/email-otp` does.
 */
auth.post(`${AUTH_PATH}/recover`, async (c) => {
  if (!(await withinCodeLimit(c))) return tooMany(c);
  const body = recoverSchema.safeParse(await c.req.json().catch(() => ({})));
  if (!body.success) {
    return c.json(
      { code: "BAD_REQUEST", message: "Enter your email and the 6-digit code we sent to it." },
      400,
    );
  }
  const { email, otp } = body.data;
  const db = await c.get("db")();
  const config = await authConfig(c, db);
  const recovering = createAuth({
    ...config,
    recovery: {
      onLostMobile: async (userId) => {
        const lost = await signIns(db, userId).loseMobile(userActor(c, userId));
        if (!lost) return;
        sendEmail(c, email, {
          subject: `Your mobile was taken off your ${BRAND.name} account`,
          title: "Your mobile was taken off your account",
          body: `Someone signed in to your ${BRAND.name} account with a code sent to this email, saying they'd lost their mobile. We've taken the mobile ending ${lost.slice(-3)} off the account and signed it out everywhere else. Add a mobile to look for work again. If this wasn't you, contact ${BRAND.supportEmail} straight away.`,
          action: "Add your mobile",
          url: appUrl(c, "/account/security"),
          footer: `You received this because this address is on a ${BRAND.name} account.`,
        });
      },
    },
  });
  const headers = new Headers(c.req.raw.headers);
  headers.set("Content-Type", "application/json");
  headers.delete("Content-Length");
  return recovering.handler(
    new Request(`${config.baseUrl}/sign-in/email-otp`, {
      method: "POST",
      headers,
      body: JSON.stringify({ email, otp }),
    }),
  );
});

/**
 * Every other sign-in endpoint is Better Auth's. A request may arrive as /v1/auth/… (directly,
 * from the mobile app) or as /api/v1/auth/… on the website; Better Auth routes on its public
 * address, so the request is rewritten to that before handing it over.
 */
auth.on(["GET", "POST"], `${AUTH_PATH}/*`, async (c) => {
  const rest = new URL(c.req.url).pathname.slice(AUTH_PATH.length);
  if (!ALLOWED.has(rest) && !CALLBACK.test(rest)) return c.notFound();
  if (c.req.method === "POST" && LIMITED.has(rest)) {
    const body = (await c.req.raw
      .clone()
      .json()
      .catch(() => ({}))) as {
      updatePhoneNumber?: unknown;
      type?: unknown;
      email?: unknown;
      phoneNumber?: unknown;
    };
    // Changing the mobile goes through the audited POST /v1/me/mobile/confirm (D-13).
    if (rest === "/phone-number/verify" && body.updatePhoneNumber) return c.notFound();
    // Only sign-in codes: the library's other kinds are for passwords and its own email check.
    if (rest === "/email-otp/send-verification-otp" && body.type !== "sign-in") return c.notFound();
    if (!(await withinCodeLimit(c))) return tooMany(c);
    // On the website, a code goes out only to a person (D-41), checked before it's counted
    // against the address, so a bot can't use up someone's allowance.
    if (rest === "/email-otp/send-verification-otp" || rest === "/phone-number/send-otp") {
      await requireHuman(c);
    }
    const destination =
      rest === "/email-otp/send-verification-otp"
        ? body.email
        : rest === "/phone-number/send-otp"
          ? body.phoneNumber
          : undefined;
    if (typeof destination === "string" && !(await withinDestinationLimit(c, destination)))
      return tooMany(c);
    // Signing up: a number on no account yet must be a real mobile (D-41).
    if (
      rest === "/phone-number/send-otp" &&
      typeof destination === "string" &&
      !(await mobileKnown(await c.get("db")(), destination))
    ) {
      await requireRealMobile(c, destination);
    }
    // Locally with Twilio Verify, only your own numbers get a real text (D-23).
    if (
      rest === "/phone-number/send-otp" &&
      typeof destination === "string" &&
      c.get("phoneVerify")() &&
      !mayReach(c.env, destination)
    ) {
      throw localNumberRefused(destination);
    }
  }
  // The app signs in with an ID token from Apple or Google. Each is taken once: a token someone
  // got hold of (from a log, a proxy) can't be played again while it's still valid.
  if (c.req.method === "POST" && rest === "/sign-in/social") {
    const body = (await c.req.raw
      .clone()
      .json()
      .catch(() => ({}))) as { idToken?: { token?: unknown } };
    const token = body.idToken?.token;
    // The website's Google or Apple sign-in (no ID token): a person, before an account is made.
    if (!token) await requireHuman(c);
    if (typeof token === "string" && token) {
      const fresh = await codeLimits(await c.get("db")()).allow(`id-token:${token}`, {
        perHour: 1,
        perDay: 1,
      });
      if (!fresh) {
        return c.json(
          { code: "token_used", message: "That sign-in was already used. Sign in again." },
          401,
        );
      }
    }
  }
  const config = await authConfig(c, await c.get("db")());
  const publicUrl = new URL(`${config.baseUrl}${rest}${new URL(c.req.url).search}`);
  const handler = await c.get("auth")();
  return handler.handler(new Request(publicUrl, c.req.raw));
});
