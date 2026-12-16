import type { CurrentSession } from "@salonstaff/auth";
import {
  businessScope,
  businessTeam,
  type JobMarks,
  membershipOf,
  NO_JOB_MARKS,
  type Salon,
  salonScope,
  salonsFor,
  salonTeam,
  seeker,
} from "@salonstaff/db";
import { ApiError, decodeId, type IdKind } from "@salonstaff/shared";
import type { Context } from "hono";
import type { AppEnv } from "../env";
import { userActor } from "./actor";

/** The signed-in person, or a 401. */
export async function requireUser(c: Context<AppEnv>): Promise<CurrentSession> {
  const session = await c.get("session")();
  if (!session) {
    throw new ApiError("unauthenticated", {
      hint: "Sign in first: an email or SMS code through /v1/auth, or Google or Apple.",
    });
  }
  return session;
}

/**
 * Which of a list's jobs the signed-in person has applied for and saved (`applied` and `saved`
 * on each job), in two reads for the whole list. Nobody signed in: none, and no reads.
 */
export async function jobMarksFor(
  c: Context<AppEnv>,
  rows: { job: { id: string } }[],
): Promise<JobMarks> {
  if (rows.length === 0) return NO_JOB_MARKS;
  const session = await c.get("session")();
  if (session?.user.kind !== "seeker") return NO_JOB_MARKS;
  return seeker(await c.get("db")(), session.user.id).jobMarks(rows.map((row) => row.job.id));
}

/**
 * Whether the account has a verified Australian or NZ mobile. Only a code-verified flow sets one
 * (sign-in by SMS, POST /v1/me/mobile); a job seeker's account loses it only through "Lost your
 * number?" (`POST /v1/auth/recover`) until they add one again.
 */
export function hasVerifiedMobile(user: CurrentSession["user"]): boolean {
  return Boolean(user.phoneNumber);
}

/**
 * A job seeker's account (D-61) with a verified mobile. A salon's account gets a 403 that says
 * so: job seekers have their own accounts.
 */
export async function requireSeeker(c: Context<AppEnv>): Promise<CurrentSession> {
  const session = await requireSeekerAccount(c);
  if (hasVerifiedMobile(session.user)) return session;
  throw new ApiError("forbidden", {
    detail: "Add your mobile to look for work",
    hint: "Job seekers need a verified Australian or NZ mobile. Add one with POST /v1/me/mobile and confirm its code with POST /v1/me/mobile/confirm.",
  });
}

/** A job seeker's account (D-61), mobile or not (yet): a salon's account gets a 403. */
export async function requireSeekerAccount(c: Context<AppEnv>): Promise<CurrentSession> {
  const session = await requireUser(c);
  if (session.user.kind === "seeker") return session;
  throw new ApiError("forbidden", {
    detail: "This is a salon's account",
    hint: "Job seekers have their own account, signed in to with a code to their mobile (POST /v1/auth/phone-number/send-otp). Sign out and sign in with it.",
  });
}

/**
 * A salon's account (D-61), on a salon's team or still adding its first: a job seeker's account
 * gets a 403. Anything about one salon also needs `requireSalon`.
 */
export async function requireSalonAccount(c: Context<AppEnv>): Promise<CurrentSession> {
  const session = await requireUser(c);
  if (session.user.kind === "salon") return session;
  throw new ApiError("forbidden", {
    detail: "This is a job seeker's account",
    hint: "Salons have their own account, signed in to with an email code, Google or Apple. Sign out and sign in with it.",
  });
}

const BUSINESS_HINT =
  "List your businesses with GET /v1/employer/businesses and use an `id` from there. Start one by adding a salon (POST /v1/employer/salons), or claim your salon's listing (GET /v1/salons/matches).";

/**
 * One of the signed-in person's businesses (D-76), by its ID from the path, with its scope and
 * team, their place on it and their audit actor. Someone not on its team gets a 404; a manager
 * asking for an owner's job, or one who can't pay for paying, a 403.
 */
export async function requireBusiness(
  c: Context<AppEnv>,
  businessParam: string,
  need: "manager" | "owner" | "payer" = "manager",
) {
  const businessId = idFrom("business", businessParam, "business you're on", BUSINESS_HINT);
  return requireBusinessById(c, businessId, need);
}

/**
 * Where a salon someone adds or claims goes (D-76), from the request's `businessId`: `new`, the ID
 * of a business (decoded; the data layer checks they own it), or left out.
 */
export function businessChoiceFrom(value: string | undefined): string | undefined {
  if (value === undefined || value === "new") return value;
  return idFrom("business", value, "business you're on", BUSINESS_HINT);
}

/** As `requireBusiness`, for a business found from something else (a request to pay): its own ID. */
export async function requireBusinessById(
  c: Context<AppEnv>,
  businessId: string,
  need: "manager" | "owner" | "payer" = "manager",
) {
  const session = await requireSalonAccount(c);
  const db = await c.get("db")();
  const membership = await membershipOf(db, session.user.id, businessId);
  if (!membership) {
    throw new ApiError("not_found", {
      detail: "You're not on a business with that ID",
      hint: BUSINESS_HINT,
    });
  }
  const canPay = membership.role === "owner" || membership.canPay;
  if (need === "owner" && membership.role !== "owner") {
    throw new ApiError("forbidden", {
      detail: "Only the business's owners can do this",
      hint: "Ask an owner to do it, or to make you an owner.",
    });
  }
  if (need === "payer" && !canPay) {
    throw new ApiError("forbidden", {
      detail: "You can't pay for this business",
      hint: "Ask an owner to pay (POST /v1/employer/salons/{salonId}/jobs/{id}/payment-requests), or to let you pay.",
    });
  }
  return {
    session,
    membership,
    canPay,
    business: businessScope(db, businessId),
    team: businessTeam(db, businessId),
    actor: userActor(c, session.user.id),
  };
}

/**
 * One of the salons the signed-in person reaches (D-11, D-76), with the scope for it, their role
 * in its business, whether they can pay, and their audit actor. Someone who doesn't reach it gets a
 * 404; a manager asking for an owner's job, a 403.
 */
export async function requireSalon(
  c: Context<AppEnv>,
  salonParam: string,
  need: "manager" | "owner" = "manager",
) {
  const session = await requireSalonAccount(c);
  const db = await c.get("db")();
  const hint =
    "List your salons with GET /v1/employer/salons and use an `id` from there. Create one with POST /v1/employer/salons, or find and claim your business's listing with GET /v1/salons/matches.";
  const salonId = idFrom("salon", salonParam, "salon you manage", hint);
  const membership = await salonsFor(db).membership(session.user.id, salonId);
  if (!membership) {
    throw new ApiError("not_found", { detail: "You don't manage a salon with that ID", hint });
  }
  if (need === "owner" && membership.role !== "owner") {
    throw new ApiError("forbidden", {
      detail: "Only the business's owners can do this",
      hint: "Ask an owner to do it, or to make you an owner.",
    });
  }
  return {
    session,
    salon: membership.salon as Salon,
    role: membership.role,
    canPay: membership.canPay,
    businessRow: membership.business,
    membership,
    scope: salonScope(db, salonId),
    business: businessScope(db, membership.business.id),
    team: salonTeam(db, salonId),
    businessTeam: businessTeam(db, membership.business.id),
    actor: userActor(c, session.user.id),
  };
}

/**
 * As `requireSalon`, for anything that reads or contacts job seekers: applicants, profiles,
 * conversations, numbers, catch-ups. A suspended salon is refused them; its own settings, team and
 * billing still open, so its owners can see why.
 */
export async function requireActiveSalon(
  c: Context<AppEnv>,
  salonParam: string,
  need: "manager" | "owner" = "manager",
) {
  const found = await requireSalon(c, salonParam, need);
  if (found.salon.status !== "active") {
    throw new ApiError("forbidden", {
      detail: "Your salon is suspended",
      hint: "While it's suspended your salon can't see or contact job seekers. Contact support to find out why, or if you think this is a mistake.",
    });
  }
  return found;
}

/** A prefixed ID from the request, or a 404 naming what wasn't found. */
export function idFrom(kind: IdKind, value: string, what: string, hint: string): string {
  const id = decodeId(kind, value);
  if (!id) throw new ApiError("not_found", { detail: `No ${what} with that ID`, hint });
  return id;
}
