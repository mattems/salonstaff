/**
 * People in the admin portal: search, a person's page, flags, bans, signing out everywhere,
 * and deleting them. Each route starts with `requireStaff`.
 */
import { createRoute, z } from "@hono/zod-openapi";
import { signSessionToken } from "@salonstaff/auth";
import type { AdminFlag, AdminUser, BackOffice, CheckSummary, FilesToDelete } from "@salonstaff/db";
import {
  ACCOUNT_KINDS,
  ApiError,
  encodeId,
  jobPath,
  profilePath,
  salonPath,
  shareLinkWorks,
  VERIFICATION_SCORE_PARTS,
  VERIFICATION_STATUSES,
} from "@salonstaff/shared";
import type { Context } from "hono";
import type { AppEnv } from "../env";
import { authConfig } from "../lib/auth-config";
import { decodeCursor, PaginationQuery } from "../lib/pagination";
import { Confirmation, requireConfirmation } from "../lib/staff-confirmation";
import { isLocal, requireStaff } from "../lib/staff-context";
import { deleteUpload, mediaUrl } from "../lib/storage";
import { forgetPeople } from "../lib/vericheck";
import {
  admin,
  body,
  errors,
  IdParams,
  iso,
  missing,
  notFound,
  ok,
  Page,
  page,
  pathId,
  QueryBoolean,
  Reason,
  realEmail,
} from "./admin";

const Kind = z.enum(ACCOUNT_KINDS).openapi({
  description:
    "A job seeker's account (signs in by mobile) or a salon's (email code, Google or Apple), fixed when it's made (D-61). Someone who is both has two accounts.",
});
const LIST = "/admin/v1/users";

const Status = z.enum(VERIFICATION_STATUSES);

const Verification = z
  .object({
    score: z
      .number()
      .int()
      .openapi({
        description: `\`verificationScore\`, out of 100 (D-41): ${VERIFICATION_SCORE_PARTS}.`,
      }),
    mobile: z.boolean().openapi({ description: "A verified mobile on the account." }),
    email: z.boolean().openapi({ description: "A verified (real) email on the account." }),
    identity: Status,
    right_to_work: Status.openapi({
      description:
        "`requires_input`: a visa holder's My VEVO check, waiting for their email (D-08).",
    }),
    qualification: Status,
  })
  .openapi("AdminVerification");

const User = z
  .object({
    id: z.string().openapi({ example: "usr_01k6q2x8h4f7tbn3m9vz5cdr0e" }),
    name: z.string().openapi({ description: "Their profile's name when they have one." }),
    email: z
      .string()
      .nullable()
      .openapi({ description: "Null for a mobile sign-up with no email yet." }),
    phone: z.string().nullable().openapi({
      description:
        "A job seeker's verified mobile, or a salon account's contact phone (unverified).",
    }),
    kind: Kind,
    app_review: z.boolean().openapi({
      description:
        "One of App Review's accounts (D-28, D-61): the salon account `APP_REVIEW_EMAIL` or the job seeker `APP_REVIEW_MOBILE`, which sign in with a fixed code.",
    }),
    banned_at: z.string().nullable(),
    banned_reason: z.string().nullable(),
    open_flags: z.number().int(),
    id_verified: z.boolean(),
    verification: Verification.nullable().openapi({
      description:
        "A job seeker's score and checks, each the one that counts. Null for a salon account.",
    }),
    created_at: z.string(),
  })
  .openapi("AdminUser");

const Flag = z
  .object({
    id: z.string(),
    reason: z.string(),
    created_at: z.string(),
    resolved_at: z.string().nullable(),
  })
  .openapi("AdminFlag");

const UserCheck = z
  .object({
    id: z.string(),
    kind: z.enum(["identity", "right_to_work", "qualification"]),
    status: z.string(),
    reference: z
      .string()
      .nullable()
      .openapi({ description: "The verification ID salons see, e.g. SSV-7K3M-9QXA." }),
    provider: z.string(),
    result: z.record(z.string(), z.unknown()).nullable().openapi({
      description: "The minimal result kept once decided. Null while the check is open.",
    }),
    review_note: z.string().nullable(),
    has_document: z.boolean(),
    decided_at: z.string().nullable(),
    created_at: z.string(),
  })
  .openapi("AdminUserCheck");

const UserDetail = z
  .object({
    user: User,
    profile: z
      .object({
        first_name: z.string(),
        last_name: z.string(),
        visibility: z.enum(["public", "salons", "hidden"]),
        contact_by: z.enum(["both", "email", "phone"]),
        headline: z.string().nullable(),
        suburb: z.string(),
        state: z.string(),
        postcode: z.string(),
        roles: z.array(z.string()),
        years_experience: z.number().int(),
        right_to_work: z.string(),
        open_to_work: z.boolean(),
        instagram: z.string().nullable(),
        tiktok: z.string().nullable(),
        photo_url: z.string().nullable(),
        about: z.string().nullable(),
        specialties: z.array(z.string()),
        brands: z.array(z.string()),
        available_days: z.array(z.string()),
        employment_types: z.array(z.string()),
        available_from: z.string().nullable().openapi({ description: "YYYY-MM-DD; null for now." }),
        travel_km: z.number().int().nullable(),
        pay_min: z.number().nullable(),
        pay_period: z.string(),
        share_path: z
          .string()
          .nullable()
          .openapi({ description: "Their share link (`/p/…`), only while the profile is public." }),
        verification_score: z.number().int().openapi({ description: "Out of 100 (D-41)." }),
        updated_at: z.string(),
        experience: z.array(
          z.object({
            id: z.string(),
            salon_name: z.string(),
            title: z.string(),
            location: z.string().nullable(),
            start_month: z.string(),
            end_month: z.string().nullable(),
            description: z.string().nullable(),
          }),
        ),
        education: z.array(
          z.object({
            id: z.string(),
            qualification: z.string(),
            institution: z.string().nullable(),
            year: z.number().int().nullable(),
            check_status: z.string().nullable(),
            check_reference: z.string().nullable(),
          }),
        ),
        portfolio: z.array(
          z.object({ id: z.string(), image_url: z.string(), caption: z.string().nullable() }),
        ),
      })
      .nullable(),
    endorsements: z
      .array(
        z.object({
          id: z.string(),
          status: z.enum(["requested", "received", "shown", "hidden"]),
          referee_name: z.string(),
          referee_email: z.string(),
          referee_title: z.string().nullable(),
          salon_name: z.string().nullable(),
          relationship: z.string().nullable(),
          body: z.string().nullable(),
          written_at: z.string().nullable(),
          created_at: z.string(),
        }),
      )
      .openapi({ description: "Every endorsement, asked for or written, shown or hidden." }),
    sign_in: z
      .object({
        providers: z.array(z.object({ provider: z.string(), connected_at: z.string() })).openapi({
          description: "Google or Apple connected. Email and mobile codes aren't here.",
        }),
        email_verified: z.boolean(),
        mobile_verified: z.boolean(),
        recent_sessions: z
          .array(
            z.object({
              ip: z.string().nullable(),
              user_agent: z.string().nullable(),
              created_at: z.string(),
              active: z.boolean(),
            }),
          )
          .openapi({
            description: "Their last 10 sessions, newest first (ended ones are deleted).",
          }),
      })
      .openapi({ description: "How they sign in and where from: for spotting made-up accounts." }),
    checks: z.array(UserCheck),
    applications: z.array(
      z.object({
        id: z.string(),
        status: z.string(),
        created_at: z.string(),
        job: z.object({ id: z.string(), title: z.string(), path: z.string() }),
        salon: z.object({ id: z.string(), name: z.string() }),
      }),
    ),
    salons: z.array(
      z.object({
        id: z.string(),
        name: z.string(),
        suburb: z.string(),
        state: z.string(),
        status: z.string(),
        source: z.enum(["owner", "directory"]),
        path: z.string(),
        role: z.enum(["owner", "manager"]),
      }),
    ),
    flags: z.array(Flag),
    active_sessions: z.number().int(),
  })
  .openapi("AdminUserDetail");

type SearchRow = Awaited<ReturnType<BackOffice["users"]["search"]>>[number];

function userJson(row: {
  user: AdminUser;
  appReview: boolean;
  firstName: string | null;
  lastName: string | null;
  openFlags: number;
  idVerified: boolean;
  verification: CheckSummary | null;
}) {
  const { user } = row;
  const profileName = [row.firstName, row.lastName].filter(Boolean).join(" ");
  return {
    id: encodeId("user", user.id),
    name: profileName || user.name,
    email: realEmail(user.email),
    phone: user.kind === "salon" ? user.contactPhone : user.phoneNumber,
    kind: user.kind,
    app_review: row.appReview,
    banned_at: iso(user.suspendedAt),
    banned_reason: user.suspendedReason,
    open_flags: Number(row.openFlags),
    id_verified: Boolean(row.idVerified),
    verification: row.verification
      ? {
          score: row.verification.score,
          mobile: row.verification.mobile,
          email: row.verification.email,
          identity: row.verification.identity,
          right_to_work: row.verification.rightToWork,
          qualification: row.verification.qualification,
        }
      : null,
    created_at: user.createdAt.toISOString(),
  };
}

/** Job seekers' verification, by user ID: salon accounts have none. */
async function verificationOf(data: BackOffice, people: { id: string; kind: string }[]) {
  return data.users.verificationOf(people.filter((u) => u.kind === "seeker").map((u) => u.id));
}

const flagJson = (flag: AdminFlag) => ({
  id: encodeId("flag", flag.id),
  reason: flag.reason,
  created_at: flag.createdAt.toISOString(),
  resolved_at: iso(flag.resolvedAt),
});

async function findUser(c: Context<AppEnv>, data: BackOffice): Promise<AdminUser> {
  const user = await data.users.find(pathId(c, "user", LIST));
  return user ?? missing("person", LIST);
}

/** The person as the list shows them, after a change. */
async function userRow(data: BackOffice, user: AdminUser) {
  const [detail, verification] = await Promise.all([
    data.users.detail(user.id),
    verificationOf(data, [user]),
  ]);
  return userJson({
    user,
    appReview: detail?.appReview ?? false,
    firstName: detail?.profile?.firstName ?? null,
    lastName: detail?.profile?.lastName ?? null,
    openFlags: detail?.flags.filter((f) => !f.resolvedAt).length ?? 0,
    idVerified:
      detail?.checks.some((ch) => ch.kind === "identity" && ch.status === "verified") ?? false,
    verification: verification.get(user.id) ?? null,
  });
}

/**
 * Deletes files from R2 after the database change. A failure is logged, never fatal.
 */
export async function deleteFiles(c: Context<AppEnv>, files: FilesToDelete) {
  const results = await Promise.allSettled([
    ...files.media.map((key) => deleteUpload(c.env, "public", key)),
    ...files.private.map((key) => deleteUpload(c.env, "private", key)),
  ]);
  for (const result of results) {
    if (result.status === "rejected")
      console.error("Couldn't delete a file from R2", result.reason);
  }
}

admin.openapi(
  createRoute({
    method: "get",
    path: LIST,
    summary: "Search people",
    description:
      "Newest first. `q` matches an email address, name, phone number (`0412 345 678` works) or verification ID (`SSV-…`).",
    tags: ["Admin"],
    request: {
      query: PaginationQuery.extend({
        q: z.string().trim().max(200).optional(),
        kind: Kind.optional().openapi({ description: "Only accounts of this kind." }),
        banned: QueryBoolean.optional(),
        flagged: QueryBoolean.optional(),
        score_min: z.coerce.number().int().min(0).max(100).optional().openapi({
          description: "Only job seekers whose verification score is at least this (D-41).",
        }),
        score_max: z.coerce.number().int().min(0).max(100).optional().openapi({
          description: "Only job seekers whose verification score is at most this.",
        }),
      }),
    },
    responses: { 200: ok(Page(User), "A page of people"), ...errors },
  }),
  async (c) => {
    const { data } = await requireStaff(c, "users:read");
    const { limit, cursor, q, kind, banned, flagged, score_min, score_max } = c.req.valid("query");
    const rows = await data.users.search({
      limit: limit + 1,
      before: decodeCursor(cursor),
      q,
      kind,
      banned,
      flagged,
      scoreMin: score_min,
      scoreMax: score_max,
    });
    const verification = await verificationOf(
      data,
      rows.slice(0, limit).map((row) => row.user),
    );
    return c.json(
      page(
        rows,
        limit,
        (row: SearchRow) => row.user.id,
        (row) => userJson({ ...row, verification: verification.get(row.user.id) ?? null }),
      ),
      200,
    );
  },
);

admin.openapi(
  createRoute({
    method: "get",
    path: `${LIST}/{id}`,
    summary: "A person's page",
    description:
      "Their account, whole profile (experience, qualifications, portfolio, every endorsement), checks (verification IDs and minimal results only), applications, any salon they own, flags, how they sign in and their recent sessions.",
    tags: ["Admin"],
    request: { params: IdParams },
    responses: { 200: ok(UserDetail, "The person"), ...errors, ...notFound },
  }),
  async (c) => {
    const { data } = await requireStaff(c, "users:read");
    const d = await data.users.detail(pathId(c, "user", LIST));
    if (!d) missing("person", LIST);
    const verification = await verificationOf(data, [d.user]);
    const decided = (status: string) => status === "verified" || status === "failed";
    return c.json(
      {
        user: userJson({
          user: d.user,
          appReview: d.appReview,
          firstName: d.profile?.firstName ?? null,
          lastName: d.profile?.lastName ?? null,
          openFlags: d.flags.filter((f) => !f.resolvedAt).length,
          idVerified: d.checks.some((ch) => ch.kind === "identity" && ch.status === "verified"),
          verification: verification.get(d.user.id) ?? null,
        }),
        profile: d.profile
          ? {
              first_name: d.profile.firstName,
              last_name: d.profile.lastName,
              visibility: d.profile.visibility,
              contact_by: d.profile.contactBy,
              headline: d.profile.headline,
              suburb: d.profile.suburb,
              state: d.profile.state,
              postcode: d.profile.postcode,
              roles: d.profile.roles,
              years_experience: d.profile.yearsExperience,
              right_to_work: d.profile.rightToWork,
              open_to_work: d.profile.openToWork,
              instagram: d.profile.instagram,
              tiktok: d.profile.tiktok,
              photo_url: mediaUrl(c.env, d.profile.photoKey),
              about: d.profile.about,
              specialties: d.profile.specialties,
              brands: d.profile.brands,
              available_days: d.profile.availableDays,
              employment_types: d.profile.employmentTypes,
              available_from: d.profile.availableFrom,
              travel_km: d.profile.travelKm,
              pay_min: d.profile.payMin,
              pay_period: d.profile.payPeriod,
              share_path:
                d.profile.shareCode && shareLinkWorks(d.profile.visibility)
                  ? profilePath(d.profile.shareCode)
                  : null,
              verification_score: d.full?.checks.score ?? 0,
              updated_at: d.profile.updatedAt.toISOString(),
              experience: (d.full?.experience ?? []).map((e) => ({
                id: encodeId("experience", e.id),
                salon_name: e.salonName,
                title: e.title,
                location: e.location,
                start_month: e.startMonth,
                end_month: e.endMonth,
                description: e.description,
              })),
              education: (d.full?.education ?? []).map((e) => ({
                id: encodeId("education", e.id),
                qualification: e.qualification,
                institution: e.institution,
                year: e.year,
                check_status: e.check?.status ?? null,
                check_reference: e.check?.reference ?? null,
              })),
              portfolio: (d.full?.portfolio ?? []).map((item) => ({
                id: encodeId("portfolioItem", item.id),
                image_url: mediaUrl(c.env, item.imageKey) as string,
                caption: item.caption,
              })),
            }
          : null,
        endorsements: d.endorsements.map((e) => ({
          id: encodeId("endorsement", e.id),
          status: e.status,
          referee_name: e.refereeName,
          referee_email: e.refereeEmail,
          referee_title: e.refereeTitle,
          salon_name: e.salonName,
          relationship: e.relationship,
          body: e.body,
          written_at: iso(e.writtenAt),
          created_at: e.createdAt.toISOString(),
        })),
        sign_in: {
          providers: d.signIns.map((a) => ({
            provider: a.provider,
            connected_at: a.createdAt.toISOString(),
          })),
          email_verified: Boolean(realEmail(d.user.email) && d.user.emailVerified),
          mobile_verified: Boolean(d.user.phoneNumber && d.user.phoneNumberVerified),
          recent_sessions: d.recentSessions.map((s) => ({
            ip: s.ipAddress,
            user_agent: s.userAgent,
            created_at: s.createdAt.toISOString(),
            active: s.expiresAt.getTime() > Date.now(),
          })),
        },
        checks: d.checks.map((ch) => ({
          id: encodeId("check", ch.id),
          kind: ch.kind,
          status: ch.status,
          reference: ch.reference,
          provider: ch.provider,
          result: decided(ch.status) ? ch.result : null,
          review_note: ch.reviewNote,
          has_document: Boolean(ch.documentKey),
          decided_at: iso(ch.decidedAt),
          created_at: ch.createdAt.toISOString(),
        })),
        applications: d.applications.map((a) => ({
          id: encodeId("application", a.id),
          status: a.status,
          created_at: a.createdAt.toISOString(),
          job: { id: encodeId("job", a.job.id), title: a.job.title, path: jobPath(a.job) },
          salon: { id: encodeId("salon", a.salon.id), name: a.salon.name },
        })),
        salons: d.salons.map(({ salon: s, role }) => ({
          id: encodeId("salon", s.id),
          name: s.name,
          suburb: s.suburb,
          state: s.state,
          status: s.status,
          source: s.source,
          path: salonPath(s),
          role,
        })),
        flags: d.flags.map(flagJson),
        active_sessions: d.activeSessions,
      },
      200,
    );
  },
);

admin.openapi(
  createRoute({
    method: "post",
    path: `${LIST}/{id}/flags`,
    summary: "Flag a person",
    description:
      "A note for the team (reported by a salon, a suspicious profile…). A flag blocks nothing; a ban does.",
    tags: ["Admin"],
    request: { params: IdParams, body: body(z.object({ reason: Reason })) },
    responses: { 201: ok(Flag, "The flag"), ...errors, ...notFound },
  }),
  async (c) => {
    const { data, actor } = await requireStaff(c, "users:flag");
    const user = await findUser(c, data);
    const { reason } = c.req.valid("json");
    if (c.get("dryRun")) {
      const now = new Date();
      return c.json(
        flagJson({
          id: "00000000-0000-0000-0000-000000000000",
          userId: user.id,
          reason,
          createdBy: "",
          resolvedAt: null,
          createdAt: now,
        } as AdminFlag),
        201,
      );
    }
    return c.json(flagJson(await data.users.addFlag(user, reason, actor)), 201);
  },
);

admin.openapi(
  createRoute({
    method: "post",
    path: "/admin/v1/flags/{id}/resolve",
    summary: "Resolve a flag",
    tags: ["Admin"],
    request: { params: IdParams },
    responses: { 200: ok(Flag, "The flag, resolved"), ...errors, ...notFound },
  }),
  async (c) => {
    const { data, actor } = await requireStaff(c, "users:flag");
    const flag = await data.users.findFlag(pathId(c, "flag", `${LIST}/{id}`));
    if (!flag) missing("flag", `${LIST}/{id}`);
    if (c.get("dryRun"))
      return c.json(flagJson({ ...flag, resolvedAt: flag.resolvedAt ?? new Date() }), 200);
    return c.json(flagJson(await data.users.resolveFlag(flag, actor)), 200);
  },
);

admin.openapi(
  createRoute({
    method: "post",
    path: `${LIST}/{id}/ban`,
    summary: "Ban a person",
    description:
      "Signs them out everywhere at once and stops them signing in. Salons stop seeing their applications; a salon owner's jobs are hidden. Must be confirmed with your passkey (action `user.ban`, target their ID).",
    tags: ["Admin"],
    request: {
      params: IdParams,
      body: body(z.object({ reason: Reason, confirmation: Confirmation })),
    },
    responses: { 200: ok(User, "The person, banned"), ...errors, ...notFound },
  }),
  async (c) => {
    const ctx = await requireStaff(c, "users:ban");
    const user = await findUser(c, ctx.data);
    const { reason, confirmation } = c.req.valid("json");
    const actor = await requireConfirmation(
      c,
      ctx,
      "user.ban",
      encodeId("user", user.id),
      confirmation,
    );
    if (user.suspendedAt) {
      throw new ApiError("conflict", {
        detail: "This person is already banned",
        hint: "Lift the ban first if you want to ban them again with another reason.",
      });
    }
    if (c.get("dryRun")) {
      return c.json(
        await userRow(ctx.data, { ...user, suspendedAt: new Date(), suspendedReason: reason }),
        200,
      );
    }
    return c.json(await userRow(ctx.data, await ctx.data.users.ban(user, reason, actor)), 200);
  },
);

admin.openapi(
  createRoute({
    method: "post",
    path: `${LIST}/{id}/unban`,
    summary: "Lift a ban",
    tags: ["Admin"],
    request: { params: IdParams },
    responses: { 200: ok(User, "The person, no longer banned"), ...errors, ...notFound },
  }),
  async (c) => {
    const { data, actor } = await requireStaff(c, "users:ban");
    const user = await findUser(c, data);
    if (c.get("dryRun")) {
      return c.json(
        await userRow(data, { ...user, suspendedAt: null, suspendedReason: null }),
        200,
      );
    }
    return c.json(await userRow(data, await data.users.unban(user, actor)), 200);
  },
);

admin.openapi(
  createRoute({
    method: "post",
    path: `${LIST}/{id}/sign-out-everywhere`,
    summary: "Sign a person out everywhere",
    description: "Ends every session on every device. They can sign in again.",
    tags: ["Admin"],
    request: { params: IdParams },
    responses: {
      200: ok(z.object({ sessions_ended: z.number().int() }), "How many sessions were ended"),
      ...errors,
      ...notFound,
    },
  }),
  async (c) => {
    const { data, actor } = await requireStaff(c, "users:ban");
    const user = await findUser(c, data);
    if (c.get("dryRun")) {
      return c.json(
        { sessions_ended: (await data.users.detail(user.id))?.activeSessions ?? 0 },
        200,
      );
    }
    return c.json({ sessions_ended: await data.users.signOutEverywhere(user, actor) }, 200);
  },
);

const SignedInAs = z
  .object({
    token: z.string().openapi({
      description:
        "The new session, signed: the website's session cookie value, and the app's bearer token.",
    }),
    sign_in_url: z.string().openapi({
      description:
        "Post `token` here as a form, from the browser, to sign the website in as them (POST /v1/dev/session).",
      example: "http://localhost:5300/api/v1/dev/session",
    }),
    app_url: z.string().openapi({
      description:
        "Opens the app (a development build) signed in as them, e.g. with `xcrun simctl openurl booted <url>`.",
      example: "salonstaff://dev-sign-in?token=…",
    }),
  })
  .openapi("AdminSignedInAs");

admin.openapi(
  createRoute({
    method: "post",
    path: `${LIST}/{id}/sign-in-as`,
    summary: "Sign in as a person (local only)",
    description:
      "Local development only: starts a session as them, so you can use the website or the app exactly as they would. Recorded in the audit log. Anywhere else this route doesn't exist (404).",
    tags: ["Admin"],
    request: { params: IdParams },
    responses: { 200: ok(SignedInAs, "Their new session"), ...errors, ...notFound },
  }),
  async (c) => {
    if (!isLocal(c)) {
      throw new ApiError("not_found", {
        detail: `No route for ${c.req.method} ${c.req.path}`,
        hint: "Signing in as someone exists only in local development.",
      });
    }
    const { data, actor } = await requireStaff(c, "users:ban");
    const user = await findUser(c, data);
    // The same rule as a real sign-in: a banned person gets no session.
    if (user.suspendedAt) {
      throw new ApiError("conflict", {
        detail: "This person is banned, so they can't sign in",
        hint: "Lift the ban first to sign in as them.",
      });
    }
    const sign_in_url = `${c.env.APP_ORIGIN}/api/v1/dev/session`;
    if (c.get("dryRun")) {
      return c.json({ token: "", sign_in_url, app_url: "salonstaff://dev-sign-in" }, 200);
    }
    const unsigned = await data.users.signInAs(user, actor, {
      ipAddress: c.req.header("CF-Connecting-IP"),
      userAgent: c.req.header("User-Agent"),
    });
    const token = await signSessionToken(await authConfig(c, await c.get("db")()), unsigned);
    return c.json(
      {
        token,
        sign_in_url,
        app_url: `salonstaff://dev-sign-in?token=${encodeURIComponent(token)}`,
      },
      200,
    );
  },
);

admin.openapi(
  createRoute({
    method: "post",
    path: `${LIST}/{id}/reset-verifications`,
    summary: "Reset a person's verifications",
    description:
      "Clears every check they have (identity, work rights, qualifications), so they're not verified and can verify again. Verification IDs go with them, any certificate still waiting for a decision is deleted, and Vericheck forgets them (their face template there). Audited, with the reason.",
    tags: ["Admin"],
    request: {
      params: IdParams,
      body: body(z.object({ reason: z.string().trim().max(500).optional() })),
    },
    responses: {
      200: ok(z.object({ checks_removed: z.number().int() }), "How many checks were cleared"),
      ...errors,
      ...notFound,
    },
  }),
  async (c) => {
    const { data, actor } = await requireStaff(c, "checks:review");
    const user = await findUser(c, data);
    const { reason } = c.req.valid("json");
    if (c.get("dryRun")) {
      return c.json(
        { checks_removed: (await data.users.detail(user.id))?.checks.length ?? 0 },
        200,
      );
    }
    // Vericheck forgets their face first: the person IDs go with the checks (D-25).
    await forgetPeople(c, await data.users.rememberedPeople(user));
    const { removed, evidenceKeys } = await data.users.resetVerifications(user, actor, reason);
    await deleteFiles(c, { media: [], private: evidenceKeys });
    return c.json({ checks_removed: removed }, 200);
  },
);

admin.openapi(
  createRoute({
    method: "delete",
    path: `${LIST}/{id}`,
    summary: "Delete a person",
    description:
      "Permanently deletes their account, profile, pictures, applications and checks (with any evidence waiting for review); Vericheck forgets them. A salon they made is deleted with its jobs; a directory listing they claimed goes back to unclaimed. Must be confirmed with your passkey (action `user.delete`, target their ID).",
    tags: ["Admin"],
    request: {
      params: IdParams,
      body: body(z.object({ reason: Reason, confirmation: Confirmation })),
    },
    responses: {
      200: ok(z.object({ deleted: z.boolean() }), "They are gone"),
      ...errors,
      ...notFound,
    },
  }),
  async (c) => {
    const ctx = await requireStaff(c, "users:delete");
    const user = await findUser(c, ctx.data);
    const { reason, confirmation } = c.req.valid("json");
    const actor = await requireConfirmation(
      c,
      ctx,
      "user.delete",
      encodeId("user", user.id),
      confirmation,
    );
    if (c.get("dryRun")) return c.json({ deleted: true }, 200);
    // Vericheck forgets their face first: if it can't be reached, nothing is deleted (D-25).
    await forgetPeople(c, await ctx.data.users.rememberedPeople(user));
    await deleteFiles(c, await ctx.data.users.delete(user, reason, actor));
    return c.json({ deleted: true }, 200);
  },
);
