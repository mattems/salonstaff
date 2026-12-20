import type { Auth, CurrentSession } from "@salonstaff/auth";
import type { Db } from "@salonstaff/db";
import type { EmailSender } from "@salonstaff/email";
import type { TimingVariables } from "hono/timing";
import type { JWTVerifyGetKey } from "jose";
import type { AboutWriter } from "./lib/about-writer";
import type { ConversationSummariser } from "./lib/conversation-summariser";
import type { LineTypeLookup } from "./lib/line-type";
import type { SmsSender } from "./lib/sms";
import type { HumanCheck } from "./lib/turnstile";
import type { Vericheck } from "./lib/vericheck";
import type { PhoneVerify } from "./lib/verify";
import type { ConversationRoom } from "./live/conversation-room";
import type { RequestTimings } from "./middleware/request-context";

/** Bindings, variables and secrets configured in cloudflare.config.ts and the Cloudflare dashboard. */
export interface Env {
  HYPERDRIVE: Hyperdrive;
  /** 300 requests a minute per caller. */
  RATE_LIMITER: RateLimit;
  /** Sign-in codes: 10 a minute per address and per IP. */
  AUTH_RATE_LIMITER: RateLimit;
  /** 30 uploads a minute per person. */
  UPLOAD_RATE_LIMITER: RateLimit;
  /** Public pictures (profile photos, portfolios, salon logos). Only the API writes to it. */
  MEDIA: R2Bucket;
  /** Where MEDIA is read from, no trailing slash: https://cdn.salonstaff.com.au deployed; a route on the API locally. */
  MEDIA_URL: string;
  /** Never served publicly: certificates waiting for review. Deleted once decided. */
  PRIVATE: R2Bucket;
  /** One room per application, for live conversations (D-18). */
  CONVERSATIONS: DurableObjectNamespace<ConversationRoom>;
  /** From `.dev.vars` locally. Unset counts as production. Never set in cloudflare.config.ts. */
  ENVIRONMENT?: "local" | "production";
  /** `off` switches the general rate limit off. Honoured only locally. */
  RATE_LIMITS?: string;
  /** The website's origin, e.g. https://salonstaff.com.au. Links in emails point here. */
  APP_ORIGIN: string;
  /** The admin portal's origin. Staff passkeys belong to its hostname. */
  ADMIN_ORIGIN: string;
  /** Comma-separated origins allowed to call the API from a browser with cookies. */
  APP_ORIGINS: string;
  /** Sender shown on emails, e.g. `Salon Staff <hello@salonstaff.com.au>`. */
  EMAIL_FROM: string;
  /**
   * Our domain for email coming in, e.g. `salonstaff.com.au`: visa holders' My VEVO addresses
   * (`vevo-…@`) are on it (D-08).
   */
  INBOUND_EMAIL_DOMAIN: string;
  /** Cloudflare Access in front of the admin portal. Unset locally, where a staff picker stands in. */
  ACCESS_TEAM_DOMAIN?: string;
  ACCESS_AUD?: string;
  /** `on` turns billing on (Stripe Checkout). Off: locally a mock checkout, deployed no purchases. */
  BILLING?: string;
  /**
   * Stripe's tax rate for GST (`txr_…`: 10%, inclusive, Australia), made once in the dashboard for
   * each of the sandbox and live. Prices already include GST, so it doesn't change what's charged:
   * invoices and receipts show the GST in it. Not a secret. Unset: no GST line.
   */
  STRIPE_GST_RATE?: string;
  /**
   * Local only: `on` or `off` overrides the "Free job listings" site setting (D-32), so tests can
   * try paid publishing without changing the setting every other test shares. Ignored deployed.
   */
  FREE_LISTINGS?: string;

  // Secrets. Locally from .dev.vars; deployed, set by Matt with `cf workers secrets update`.
  AUTH_SECRET?: string;
  RESEND_API_KEY?: string;
  /** Local only: Mailpit's HTTP API, which also receives SMS codes. */
  MAILPIT_URL?: string;
  /** Cloudflare Turnstile's secret (D-41): the website's code requests need its token. Unset: off. */
  TURNSTILE_SECRET_KEY?: string;
  TWILIO_ACCOUNT_SID?: string;
  TWILIO_AUTH_TOKEN?: string;
  TWILIO_FROM?: string;
  /** A voice-capable number for calls (claim codes to landlines, D-22); else TWILIO_FROM if it's a number. */
  TWILIO_VOICE_FROM?: string;
  /** Twilio Verify's service (VA…): it makes, sends and checks SMS and call codes (D-23). */
  TWILIO_VERIFY_SERVICE_SID?: string;
  /**
   * Local only: the numbers (E.164, comma-separated) a real text or call may go to. Every other
   * number goes to Mailpit, so the directory's real salons are never contacted from a laptop.
   */
  TWILIO_LOCAL_ALLOW?: string;
  /**
   * Local only: one number (E.164, yours) that every real text, call and Verify code goes to
   * instead of the one asked for, so claims on real listings and sign-ups with made-up numbers
   * can be tried on your phone. Texts and calls say who they were for. Ignored deployed.
   */
  TWILIO_LOCAL_REDIRECT?: string;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  /** The iOS app's Google client ID: its ID tokens carry it as their audience. Not a secret. */
  GOOGLE_IOS_CLIENT_ID?: string;
  APPLE_CLIENT_ID?: string;
  APPLE_TEAM_ID?: string;
  APPLE_KEY_ID?: string;
  APPLE_PRIVATE_KEY?: string;
  APPLE_BUNDLE_ID?: string;
  /** Apple push notifications (APNs, D-15): a key with APNs enabled. Uses APPLE_TEAM_ID and APPLE_BUNDLE_ID. */
  APNS_KEY_ID?: string;
  /** The APNs key's .p8 contents. */
  APNS_PRIVATE_KEY?: string;
  /**
   * Android pushes (D-15), through Firebase Cloud Messaging: the Firebase project's ID, and its
   * service account's `client_email` and `private_key` (from the JSON key Firebase gives you).
   */
  FCM_PROJECT_ID?: string;
  FCM_CLIENT_EMAIL?: string;
  FCM_PRIVATE_KEY?: string;
  /** Australian Business Register lookup GUID. Without it ABNs are only checksum-checked. */
  ABR_GUID?: string;
  STRIPE_SECRET_KEY?: string;
  STRIPE_WEBHOOK_SECRET?: string;
  /**
   * Vericheck (D-25), the ID check: its API key, `vck_test_…` locally, `vck_live_…` deployed.
   * Never leaves the API. Without it, a mock ID check stands in locally, and deployed none can start.
   */
  VERICHECK_KEY?: string;
  /** Where Vericheck's API is. Default http://localhost:37402 (its local API). */
  VERICHECK_URL?: string;
  /** Our app at Vericheck (`svc_…`): receipts are checked to have been issued to it. */
  VERICHECK_APP?: string;
  /** The `whsec_…` secret of our webhook endpoint at Vericheck. */
  VERICHECK_WEBHOOK_SECRET?: string;
  /**
   * Anthropic's API, for writing a job seeker's headline and about with Claude (D-26). Without
   * it a template stands in locally, and deployed the button says it isn't set up.
   */
  ANTHROPIC_API_KEY?: string;
  /**
   * App Review's accounts (D-28, D-61): Apple's reviewer signs in to a salon's account as
   * APP_REVIEW_EMAIL, and to a job seeker's as APP_REVIEW_MOBILE (E.164, e.g. +61400000000), each
   * with APP_REVIEW_CODE (six digits) instead of a code sent there. The code and at least one of
   * the others, or none (the default: no such accounts). A malformed one turns both accounts off
   * and logs `app_review_misconfigured`. Remove them once the app is approved, and set them again
   * for the next submission.
   */
  APP_REVIEW_EMAIL?: string;
  APP_REVIEW_MOBILE?: string;
  APP_REVIEW_CODE?: string;
}

export interface Variables extends TimingVariables {
  requestId: string;
  timings: RequestTimings;
  /** True when the caller asked for `?dry_run=true` on a change. */
  dryRun: boolean;
  /** Opens the database connection on first use; closed automatically after the response. */
  db: () => Promise<Db>;
  /** Work to finish after the response (notices). The database connection closes after it. */
  background: (task: Promise<unknown>) => void;
  email: () => EmailSender;
  sms: () => SmsSender;
  /** Twilio Verify, when set up (D-23). */
  phoneVerify: () => PhoneVerify | null;
  /** Twilio Lookup's line type (D-41), when Twilio is set up. */
  lineType: () => LineTypeLookup | null;
  /** Cloudflare Turnstile (D-41), when TURNSTILE_SECRET_KEY is set. */
  humanCheck: () => HumanCheck | null;
  /** Vericheck, when VERICHECK_KEY is set (D-25). */
  vericheck: () => Vericheck | null;
  /** Writes headlines and abouts (D-26): Claude, or locally a template. */
  aboutWriter: () => AboutWriter | null;
  /** Catches a salon's team up on a conversation: Claude, or locally a template. */
  summariser: () => ConversationSummariser | null;
  auth: () => Promise<Auth>;
  /** The signed-in person (cookie or bearer token), or null. Looked up once, on first use. */
  session: () => Promise<CurrentSession | null>;
  /** Test stand-in for Cloudflare Access's signing keys. */
  accessKeys?: JWTVerifyGetKey;
}

export type AppEnv = { Bindings: Env; Variables: Variables };
