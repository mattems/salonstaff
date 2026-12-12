import { AUTH_PATH, createAuth, signInWithoutCode } from "@salonstaff/auth";
import { codeLimits, type Db, signIns } from "@salonstaff/db";
import { type AccountKind, ApiError, BRAND, encodeId, LIMITS, sha256Hex } from "@salonstaff/shared";
import { type Context, Hono } from "hono";
import { z } from "zod";
import type { AppEnv } from "../env";
import { userActor } from "../lib/actor";
import { authConfig, authFor, isLocal, isReviewMobile } from "../lib/auth-config";
import { requireRealMobile } from "../lib/line-type";
import { appUrl, sendEmail, sendSms } from "../lib/notify";
import { requireHuman } from "../lib/turnstile";
import { localNumberRefused, mayReach } from "../lib/verify";

export const auth = new Hono<AppEnv>();

/**
 * Signing in has no dry run: the library would do it for real (use up a code, start a session)
 * while the answer said it hadn't.
 */
auth.use(`${AUTH_PATH}/*`, async (c, next) => {
  if (c.get("dryRun")) {
    throw new ApiError("validation_failed", {
      detail: "Signing in can't be a dry run",
      hint: "Send the request without `dry_run=true`.",
    });
  }
  await next();
});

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
 * disconnecting Google or Apple (/v1/me/sign-in-methods). Each signs in to one kind of account
 * (D-61, `kindOfPath`): the mobile's endpoints a job seeker's, the rest a salon's.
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

/**
 * The kind of account an endpoint signs in to (D-61): a code to a mobile is a job seeker's; an
 * email code, Google and Apple are a salon's. Undefined for reading a session or signing out.
 */
export function kindOfPath(rest: string): AccountKind | undefined {
  if (rest.startsWith("/phone-number/")) return "seeker";
  if (
    rest.startsWith("/email-otp/") ||
    rest === "/sign-in/email-otp" ||
    rest === "/sign-in/social" ||
    rest === "/link-social" ||
    CALLBACK.test(rest)
  )
    return "salon";
  return undefined;
}

/** Sending and checking codes share one per-IP limit, wherever they're asked for. */
export async function withinCodeLimit(c: Context<AppEnv>): Promise<boolean> {
  if (isLocal(c.env) && c.env.RATE_LIMITS === "off") return true;
  const key = `auth:${c.req.header("CF-Connecting-IP") ?? "unknown"}`;
  return (await c.env.AUTH_RATE_LIMITER.limit({ key })).success;
}

/**
 * Whether one more code may go to this email or mobile, counting it when allowed. In order: only
 * so many from one IP address to anywhere, then only so many from everyone together, then only so
 * many from one IP address to this destination (`codeLimits`).
 *
 * Everyone together, two ways:
 *  - A mobile on no account yet (`onAccount` false, and every number on POST /v1/me/mobile): a few
 *    codes, counted each. Every text costs money, and bots ask for texts to numbers they're paid
 *    for (SMS pumping).
 *  - An email, or a mobile someone signs in with: counted once per IP address an hour. Job seekers
 *    can only sign in by their mobile (D-41), so a stranger asking for codes to it from one
 *    address mustn't use up its owner's allowance and lock them out.
 */
export async function withinDestinationLimit(
  c: Context<AppEnv>,
  destination: string,
  options: { onAccount?: boolean } = {},
): Promise<boolean> {
  if (isLocal(c.env) && c.env.RATE_LIMITS === "off") return true;
  const limits = codeLimits(await c.get("db")());
  const known = c.req.header("CF-Connecting-IP");
  const ip = known ?? "unknown";
  const mobile = destination.startsWith("+");
  const fromHere = `${destination}|ip:${ip}`;
  // Every request has an address deployed; without one (tests), there's nobody to cap.
  if (
    known &&
    !(await limits.allow(`code-sends|ip:${known}`, {
      perHour: LIMITS.otpSendsPerIpPerHour,
      perDay: LIMITS.otpSendsPerIpPerDay,
    }))
  ) {
    return limitHit(destination, "ip");
  }
  if (mobile && !options.onAccount) {
    const shared = { perHour: LIMITS.otpMobilePerHour, perDay: LIMITS.otpMobilePerDay };
    if (!(await limits.allow(destination, shared))) return limitHit(destination, "new_mobile");
  } else {
    const shared = mobile
      ? { perHour: LIMITS.otpKnownMobilePerHour, perDay: LIMITS.otpKnownMobilePerDay }
      : { perHour: LIMITS.otpDestinationPerHour, perDay: LIMITS.otpDestinationPerDay };
    // An address already counted this hour isn't counted again (nor refused: it's had its turn).
    const counted = (await limits.used(fromHere, HOUR_MS)) > 0;
    if (!counted && !(await limits.allow(`everyone|${destination}`, shared))) {
      return limitHit(destination, mobile ? "mobile" : "email");
    }
  }
  if (!(await limits.allow(fromHere))) return limitHit(destination, "destination_ip");
  return true;
}

const HOUR_MS = 60 * 60 * 1000;

/**
 * A destination that's run out of codes: logged (with a hash, never the address or number), so
 * someone being kept from signing in shows up. Always false.
 */
/**
 * Whether one more code to a new email or mobile may be asked for from this account, counting it
 * when allowed (D-56). Turnstile isn't asked for once someone is signed in, so this keeps one
 * account (a script with its cookie or token) from sending code after code to address after
 * address, whatever IP addresses it uses. The website and the app share it.
 */
export async function withinAccountCodeLimit(c: Context<AppEnv>, userId: string): Promise<boolean> {
  if (isLocal(c.env) && c.env.RATE_LIMITS === "off") return true;
  const allowed = await codeLimits(await c.get("db")()).allow(`code-sends|user:${userId}`, {
    perHour: LIMITS.accountCodesPerHour,
    perDay: LIMITS.accountCodesPerDay,
  });
  if (!allowed) {
    console.log(
      JSON.stringify({
        level: "warn",
        event: "code_limit_hit",
        scope: "account",
        user: encodeId("user", userId),
      }),
    );
  }
  return allowed;
}

async function limitHit(destination: string, scope: string): Promise<false> {
  const hash = await sha256Hex(destination.trim().toLowerCase());
  console.log(
    JSON.stringify({
      level: "warn",
      event: "code_limit_hit",
      scope,
      destination: hash.slice(0, 16),
    }),
  );
  return false;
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
 * The springboard lists the demo accounts. `kind` is which kind of account (D-61): a new demo job
 * seeker gets a verified mobile, as a real one signs up with; a new salon account has no salon
 * yet. `role: "employer"` is the old way of saying `kind: "salon"`.
 */
auth.post(`${AUTH_PATH}/dev-login`, async (c) => {
  if (!isLocal(c.env)) return c.notFound();
  const body = (await c.req.json().catch(() => ({}))) as {
    email?: string;
    kind?: string;
    role?: string;
  };
  const kind: AccountKind = body.kind === "salon" || body.role === "employer" ? "salon" : "seeker";
  const email =
    body.email ?? (kind === "salon" ? "owner1@salonstaff.test" : "seeker@salonstaff.test");
  const db = await c.get("db")();
  const cookie = await signInWithoutCode(
    { ...(await authConfig(c, db, kind)), kind },
    { email, name: "", phoneNumber: kind === "salon" ? undefined : await unusedMobile(db) },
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
 * "Lost your number?" (D-41). A job seeker signs in to their account (D-61: only a job seeker's)
 * with a code to their email, asked for with /email-otp/send-verification-otp (`type: "sign-in"`)
 * as usual. Their mobile comes off the account and every other session ends; nothing a job seeker
 * does opens until they verify a mobile again. Audited, and the email is told. No account is made
 * for an address no job seeker has. Answers as `/sign-in/email-otp` does.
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
  const config = await authConfig(c, db, "seeker");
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
        // And the number itself: whoever has the phone is the one person not in on it.
        sendSms(
          c,
          lost,
          `This mobile was taken off a ${BRAND.name} account by someone who signed in with the account's email. If that wasn't you, contact ${BRAND.supportEmail} straight away.`,
        );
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
      await requireHuman(c, "code");
    }
    const destination =
      rest === "/email-otp/send-verification-otp"
        ? body.email
        : rest === "/phone-number/send-otp"
          ? body.phoneNumber
          : undefined;
    const onAccount =
      rest === "/phone-number/send-otp" &&
      typeof destination === "string" &&
      (await mobileKnown(await c.get("db")(), destination));
    if (
      typeof destination === "string" &&
      !(await withinDestinationLimit(c, destination, { onAccount }))
    )
      return tooMany(c);
    // Signing up: a number on no account yet must be a real mobile (D-41). App Review's isn't
    // texted, so it's never looked up (D-61).
    if (
      rest === "/phone-number/send-otp" &&
      typeof destination === "string" &&
      !onAccount &&
      !isReviewMobile(c.env, destination)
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
  // The app signs in, or connects Google or Apple, with an ID token from them. Each is taken once:
  // a token someone got hold of (from a log, a proxy) can't be played again while it's still
  // valid, to sign in as its owner or to connect their Google or Apple to another account.
  if (c.req.method === "POST" && (rest === "/sign-in/social" || rest === "/link-social")) {
    const body = (await c.req.raw
      .clone()
      .json()
      .catch(() => ({}))) as { idToken?: { token?: unknown } };
    const token = body.idToken?.token;
    // The website's Google or Apple sign-in (no ID token): a person, before an account is made.
    if (!token && rest === "/sign-in/social") await requireHuman(c, "account");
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
  const handler = await authFor(c, kindOfPath(rest));
  return handler.handler(new Request(publicUrl, c.req.raw));
});
