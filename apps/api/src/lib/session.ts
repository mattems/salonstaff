import type { CurrentSession } from "@salonstaff/auth";
import {
  type JobMarks,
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

/**
 * One of the signed-in person's salons (D-11), with the scope for it, their role there and their
 * audit actor. Someone not on its team gets a 404; a manager asking for an owner's job, a 403.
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
      detail: "Only the salon's owners can do this",
      hint: "Ask an owner of the salon to do it, or to make you an owner.",
    });
  }
  return {
    session,
    salon: membership.salon as Salon,
    role: membership.role,
    scope: salonScope(db, salonId),
    team: salonTeam(db, salonId),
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
