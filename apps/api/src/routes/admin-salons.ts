/**
 * Salons and the directory in the admin portal: search, a salon's page, suspending, removing and
 * deleting, the ABN, the free period, listing credits, detaching the owner,
 * and adding directory listings one at a time or from a CSV.
 */
import { createRoute, z } from "@hono/zod-openapi";
import {
  type AdminJob,
  type AdminPayment,
  type AdminSalon,
  type BackOffice,
  cleanListing,
  DIRECTORY_CSV_COLUMNS,
  DIRECTORY_IMPORT_MAX_ROWS,
  DirectoryImportError,
  DuplicateListingError,
  isClaimed,
  siteSettings,
} from "@salonstaff/db";
import {
  ApiError,
  AU_STATE_VALUES,
  confirmationTargets,
  encodeId,
  entitlementOf,
  jobPath,
  salonPath,
  VERIFICATION_STATUSES,
  webAddress,
} from "@salonstaff/shared";
import type { Context } from "hono";
import type { AppEnv } from "../env";
import { appUrl, notify } from "../lib/notify";
import { problemResponse } from "../lib/openapi";
import { decodeCursor, PaginationQuery } from "../lib/pagination";
import { Confirmation, requireConfirmation } from "../lib/staff-confirmation";
import { requireStaff } from "../lib/staff-context";
import { mediaUrl } from "../lib/storage";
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
  Reason,
  realEmail,
} from "./admin";
import { deleteFiles } from "./admin-users";

const LIST = "/admin/v1/salons";
const STATUSES = ["active", "suspended", "removed"] as const;

const Salon = z
  .object({
    id: z.string().openapi({ example: "sln_01k6q2x8h4f7tbn3m9vz5cdr0e" }),
    name: z.string(),
    suburb: z.string(),
    state: z.string(),
    postcode: z.string(),
    path: z.string().openapi({ description: "Its public page on the website." }),
    owner: z.object({ id: z.string(), name: z.string(), email: z.string().nullable() }).nullable(),
    abn: z.string().nullable(),
    abn_status: z.enum(VERIFICATION_STATUSES),
    status: z.enum(STATUSES),
    status_reason: z.string().nullable(),
    listed: z.boolean().openapi({
      description:
        "Off when its owners took it out of the directory (D-38): no page of its own; its jobs still show.",
    }),
    source: z.enum(["owner", "directory"]),
    claimed_at: z.string().nullable(),
    checked_at: z.string().nullable().openapi({
      description:
        "When we knew whoever runs it really does (D-62): claimed by a code to its own details, or checked by staff. Null: not checked; it can't see applicants' numbers or reach people who haven't applied.",
    }),
    checked_by: z.string().nullable().openapi({
      description:
        "How: `email-code`, `email-link`, `sms-code`, `call-code`, `claim` (claimed before D-62), or the staff member who checked it (`stf_…`).",
    }),
    live_jobs: z.number().int(),
    created_at: z.string(),
  })
  .openapi("AdminSalon");

export const Payment = z
  .object({
    id: z.string(),
    salon: z.object({ id: z.string(), name: z.string() }),
    // salon_plan and founding_plan: Salon Plan payments from before D-32.
    kind: z.enum(["single_listing", "featured", "salon_plan", "founding_plan"]),
    job_id: z
      .string()
      .nullable()
      .openapi({ description: "The job a `featured` payment features." }),
    amount_cents: z.number().int(),
    provider: z.string(),
    status: z.enum(["pending", "paid", "failed"]),
    created_at: z.string(),
  })
  .openapi("AdminPayment");

export const paymentJson = (payment: AdminPayment, salon: { id: string; name: string }) => ({
  id: encodeId("payment", payment.id),
  salon: { id: encodeId("salon", salon.id), name: salon.name },
  kind: payment.kind,
  job_id: payment.jobId ? encodeId("job", payment.jobId) : null,
  amount_cents: payment.amountCents,
  provider: payment.provider,
  status: payment.status,
  created_at: payment.createdAt.toISOString(),
});

/** Draft, live, expired (published but past its date) or closed. */
export function jobState(job: AdminJob): "draft" | "live" | "expired" | "closed" | "removed" {
  if (job.removedAt) return "removed";
  if (job.status !== "published") return job.status;
  return job.expiresAt && job.expiresAt > new Date() ? "live" : "expired";
}

/** `removed`: staff took it down; it has no public page until relisted. */
export const JOB_STATES = ["draft", "live", "expired", "closed", "removed"] as const;

const SalonJob = z.object({
  id: z.string(),
  title: z.string(),
  status: z.enum(JOB_STATES),
  featured: z.boolean(),
  paid_via: z.string().nullable(),
  applicants: z.number().int(),
  published_at: z.string().nullable(),
  expires_at: z.string().nullable(),
  created_at: z.string(),
  path: z.string(),
});

const SalonDetail = z
  .object({
    salon: Salon,
    contact_name: z.string().nullable(),
    phone: z.string().nullable(),
    email: z
      .string()
      .nullable()
      .openapi({ description: "The business's own email. Claim links go here." }),
    website: z.string().nullable(),
    instagram: z.string().nullable(),
    tiktok: z.string().nullable(),
    address: z.string().nullable(),
    about: z.string().nullable(),
    logo_url: z.string().nullable(),
    hero_url: z.string().nullable(),
    abn_entity_name: z
      .string()
      .nullable()
      .openapi({ description: "The registered name the ABR gave." }),
    free_until: z
      .string()
      .nullable()
      .openapi({ description: "Its business's free period (D-76)." }),
    listing_credits: z
      .number()
      .int()
      .openapi({ description: "Its business's listings left (D-76)." }),
    business: z
      .object({
        id: z.string(),
        name: z.string(),
        salons: z.array(
          z.object({ id: z.string(), name: z.string(), suburb: z.string(), state: z.string() }),
        ),
        team: z.array(
          z.object({
            id: z.string(),
            name: z.string(),
            email: z.string().nullable(),
            role: z.enum(["owner", "manager"]),
            salon_ids: z.array(z.string()).nullable(),
            can_pay: z.boolean(),
          }),
        ),
      })
      .nullable()
      .openapi({
        description:
          "The business that runs it (D-76): its salons and team. Null for a listing nobody runs.",
      }),
    entitlement: z.object({
      ok: z.boolean(),
      via: z.enum(["free", "free_period", "credit"]).nullable(),
      reason: z.enum(["suspended", "needs_listing"]).nullable(),
    }),
    owner: z
      .object({
        id: z.string(),
        name: z.string(),
        email: z.string().nullable(),
        phone: z.string().nullable(),
        banned_at: z.string().nullable(),
      })
      .nullable()
      .openapi({ description: "Its longest-standing owner." }),
    team: z
      .array(
        z.object({
          id: z.string(),
          name: z.string(),
          email: z.string().nullable(),
          role: z.enum(["owner", "manager"]),
          joined_at: z.string(),
        }),
      )
      .openapi({ description: "Everyone who manages it (D-11), owners first." }),
    jobs: z.array(SalonJob),
    payments: z.array(Payment),
    claims: z.array(
      z.object({
        id: z.string(),
        status: z.string(),
        abn: z.string().nullable(),
        contact_name: z.string(),
        claimant: z.object({ id: z.string(), name: z.string(), email: z.string().nullable() }),
        decision_note: z.string().nullable(),
        created_at: z.string(),
      }),
    ),
  })
  .openapi("AdminSalonDetail");

const ImportReport = z
  .object({
    added: z.number().int(),
    duplicates: z.number().int().openapi({
      description:
        "Rows skipped because the salon is already listed (same ABN, or same name and postcode).",
    }),
    errors: z.array(z.object({ row: z.number().int(), message: z.string() })).openapi({
      description: "Rows skipped because something in them isn't valid. Row 1 is the header.",
    }),
  })
  .openapi("AdminImportReport");

type SearchRow = Awaited<ReturnType<BackOffice["salons"]["search"]>>[number];

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** A staff member's ID as the portal knows it; a code or link as it is. */
const checkedByJson = (by: string | null) => (by && UUID_RE.test(by) ? encodeId("staff", by) : by);

function salonJson(row: {
  salon: AdminSalon;
  owner: { id: string | null; name: string | null; email: string | null } | null;
  liveJobs: number;
}) {
  const { salon, owner } = row;
  return {
    id: encodeId("salon", salon.id),
    name: salon.name,
    suburb: salon.suburb,
    state: salon.state,
    postcode: salon.postcode,
    path: salonPath(salon),
    owner: owner?.id
      ? { id: encodeId("user", owner.id), name: owner.name ?? "", email: realEmail(owner.email) }
      : null,
    abn: salon.abn,
    abn_status: salon.abnStatus,
    status: salon.status,
    status_reason: salon.statusReason,
    listed: salon.listed,
    source: salon.source,
    claimed_at: iso(salon.claimedAt),
    checked_at: iso(salon.checkedAt),
    checked_by: checkedByJson(salon.checkedBy),
    live_jobs: Number(row.liveJobs),
    created_at: salon.createdAt.toISOString(),
  };
}

async function findSalon(c: Context<AppEnv>, data: BackOffice): Promise<AdminSalon> {
  const salon = await data.salons.find(pathId(c, "salon", LIST));
  return salon ?? missing("salon", LIST);
}

/** The salon's business (D-76), or a 409: a listing nobody runs has no listings or free period. */
async function businessOrConflict(data: BackOffice, salon: AdminSalon) {
  const found = await data.salons.business(salon);
  if (!found) {
    throw new ApiError("conflict", {
      detail: "Nobody runs this salon",
      hint: "Listings and free periods belong to a business: give them once someone claims it.",
    });
  }
  return found.business;
}

/** The salon as the list shows it, after a change. */
async function salonRow(data: BackOffice, salon: AdminSalon) {
  const { owner, liveJobs } = await data.salons.summary(salon);
  return salonJson({ salon, owner, liveJobs });
}

admin.openapi(
  createRoute({
    method: "get",
    path: LIST,
    summary: "Search salons",
    description:
      "Newest first: salons that signed up and directory listings. `q` matches the name, suburb, ABN or the owner's email. `to_check=true`: salons to check (D-62), on Salon Staff, not checked yet, with a job posted.",
    tags: ["Admin"],
    request: {
      query: PaginationQuery.extend({
        q: z.string().trim().max(200).optional(),
        abn_status: z.enum(VERIFICATION_STATUSES).optional(),
        claimed: z.enum(["claimed", "unclaimed"]).optional(),
        status: z.enum(STATUSES).optional(),
        to_check: z.enum(["true"]).optional(),
      }),
    },
    responses: { 200: ok(Page(Salon), "A page of salons"), ...errors },
  }),
  async (c) => {
    const { data } = await requireStaff(c, "salons:read");
    const { limit, cursor, q, abn_status, claimed, status, to_check } = c.req.valid("query");
    const rows = await data.salons.search({
      limit: limit + 1,
      before: decodeCursor(cursor),
      q,
      abnStatus: abn_status,
      claimed: claimed === undefined ? undefined : claimed === "claimed",
      status,
      toCheck: to_check === "true",
    });
    return c.json(
      page(rows, limit, (row: SearchRow) => row.salon.id, salonJson),
      200,
    );
  },
);

admin.openapi(
  createRoute({
    method: "get",
    path: `${LIST}/{id}`,
    summary: "A salon's page",
    description:
      "Its owner, contact details, ABN, what lets it publish (free listings, a free period or credits), its jobs with applicant counts, payments and claims.",
    tags: ["Admin"],
    request: { params: IdParams },
    responses: { 200: ok(SalonDetail, "The salon"), ...errors, ...notFound },
  }),
  async (c) => {
    const { data } = await requireStaff(c, "salons:read");
    const d = await data.salons.detail(pathId(c, "salon", LIST));
    if (!d) missing("salon", LIST);
    const { salon, owner, business } = d;
    const entitlement = entitlementOf(
      {
        status: salon.status,
        freeUntil: business?.business.freeUntil ?? null,
        listingCredits: business?.business.listingCredits ?? 0,
      },
      (await siteSettings(await c.get("db")()).get()).freeListings,
    );
    const jobs = d.jobs.map(({ job, applicants }) => ({
      id: encodeId("job", job.id),
      title: job.title,
      status: jobState(job),
      featured: job.featured,
      paid_via: job.paidVia,
      applicants: Number(applicants),
      published_at: iso(job.publishedAt),
      expires_at: iso(job.expiresAt),
      created_at: job.createdAt.toISOString(),
      path: jobPath(job),
    }));
    return c.json(
      {
        salon: salonJson({
          salon,
          owner,
          liveJobs: jobs.filter((j) => j.status === "live").length,
        }),
        contact_name: salon.contactName,
        phone: salon.phone,
        email: salon.email,
        website: salon.website,
        instagram: salon.instagram,
        tiktok: salon.tiktok,
        address: salon.address,
        about: salon.about,
        logo_url: mediaUrl(c.env, salon.logoKey),
        hero_url: mediaUrl(c.env, salon.heroKey),
        abn_entity_name: salon.abnEntityName,
        free_until: iso(business?.business.freeUntil ?? null),
        listing_credits: business?.business.listingCredits ?? 0,
        business: business
          ? {
              id: encodeId("business", business.business.id),
              name: business.business.name,
              salons: business.salons.map((s) => ({ ...s, id: encodeId("salon", s.id) })),
              team: business.members.map((m) => ({
                id: encodeId("user", m.userId),
                name: m.name,
                email: realEmail(m.email),
                role: m.role,
                salon_ids:
                  m.role === "owner"
                    ? null
                    : (m.salonIds?.map((id) => encodeId("salon", id)) ?? null),
                can_pay: m.role === "owner" || m.canPay,
              })),
            }
          : null,
        entitlement: entitlement.ok
          ? { ok: true, via: entitlement.via, reason: null }
          : { ok: false, via: null, reason: entitlement.reason },
        owner: owner
          ? {
              id: encodeId("user", owner.id),
              name: owner.name,
              email: realEmail(owner.email),
              phone: owner.phoneNumber,
              banned_at: iso(owner.suspendedAt),
            }
          : null,
        team: d.team.map((m) => ({
          id: encodeId("user", m.userId),
          name: m.name,
          email: realEmail(m.email),
          role: m.role,
          joined_at: m.joinedAt.toISOString(),
        })),
        jobs,
        payments: d.payments.map((p) => paymentJson(p, salon)),
        claims: d.claims.map(({ claim, claimant }) => ({
          id: encodeId("claim", claim.id),
          status: claim.status,
          abn: claim.abn,
          contact_name: claim.contactName,
          claimant: {
            id: encodeId("user", claimant.id),
            name: claimant.name,
            email: realEmail(claimant.email),
          },
          decision_note: claim.decisionNote,
          created_at: claim.createdAt.toISOString(),
        })),
      },
      200,
    );
  },
);

admin.openapi(
  createRoute({
    method: "post",
    path: `${LIST}/{id}/status`,
    summary: "Suspend, remove or reinstate a salon",
    description:
      "`suspended`: its jobs are hidden and it can't post. `removed`: also gone from the directory. `active` puts it back. Suspending and removing need a reason (the owner sees it) and your passkey (action `salon.suspend` or `salon.remove`, target its ID). Whoever applied to its live jobs is told they were taken down (D-62).",
    tags: ["Admin"],
    request: {
      params: IdParams,
      body: body(
        z.object({
          status: z.enum(STATUSES),
          reason: Reason.optional(),
          confirmation: Confirmation,
        }),
      ),
    },
    responses: { 200: ok(Salon, "The salon"), ...errors, ...notFound },
  }),
  async (c) => {
    const ctx = await requireStaff(c, "salons:moderate");
    const salon = await findSalon(c, ctx.data);
    const { status, reason, confirmation } = c.req.valid("json");
    if (status !== "active" && !reason) {
      throw new ApiError("validation_failed", {
        detail: "Give a reason: the owner sees it",
        hint: "Send `reason`, at least 3 characters.",
        errors: [{ path: "reason", message: "Required when suspending or removing" }],
      });
    }
    const actor =
      status === "active"
        ? ctx.actor
        : await requireConfirmation(
            c,
            ctx,
            status === "suspended" ? "salon.suspend" : "salon.remove",
            encodeId("salon", salon.id),
            confirmation,
          );
    if (c.get("dryRun")) {
      return c.json(
        await salonRow(ctx.data, { ...salon, status, statusReason: reason ?? null }),
        200,
      );
    }
    // Its live jobs come down with it: whoever applied is told (D-62). Read before, while live.
    const applicants =
      status !== "active" && salon.status === "active"
        ? await ctx.data.salons.applicantsOfLiveJobs(salon.id)
        : [];
    const updated = await ctx.data.salons.setStatus(salon, status, reason, actor);
    for (const applicant of applicants) {
      notify(c, applicant, {
        subject: `${applicant.jobTitle} has been taken down`,
        title: `${applicant.jobTitle} has been taken down`,
        body: `Salon Staff took down ${applicant.jobTitle} at ${salon.name}, so your application won't go any further.`,
        action: "See your applications",
        url: appUrl(c, "/applications"),
        topic: "applications",
      });
    }
    return c.json(await salonRow(ctx.data, updated), 200);
  },
);

admin.openapi(
  createRoute({
    method: "delete",
    path: `${LIST}/{id}`,
    summary: "Delete a salon",
    description:
      "Permanently deletes the salon with its jobs, applications, payments and claims. The owner's account stays. Must be confirmed with your passkey (action `salon.delete`, target its ID).",
    tags: ["Admin"],
    request: {
      params: IdParams,
      body: body(z.object({ reason: Reason, confirmation: Confirmation })),
    },
    responses: {
      200: ok(z.object({ deleted: z.boolean() }), "It is gone"),
      ...errors,
      ...notFound,
    },
  }),
  async (c) => {
    const ctx = await requireStaff(c, "salons:delete");
    const salon = await findSalon(c, ctx.data);
    const { reason, confirmation } = c.req.valid("json");
    const actor = await requireConfirmation(
      c,
      ctx,
      "salon.delete",
      encodeId("salon", salon.id),
      confirmation,
    );
    if (c.get("dryRun")) return c.json({ deleted: true }, 200);
    await deleteFiles(c, await ctx.data.salons.delete(salon, reason, actor));
    return c.json({ deleted: true }, 200);
  },
);

admin.openapi(
  createRoute({
    method: "post",
    path: `${LIST}/{id}/check`,
    summary: "Mark a salon checked, or take that away",
    description:
      "After D-62's checklist: the business is real (ABN, website, Instagram or Google listing), the person runs it (a call to a number you found yourself, a code word in its Instagram bio or on its website, or a recent bill or lease emailed to support), and its jobs look real. `checked: true` lets it see applicants' numbers and reach people who haven't applied, and shows it as a verified business. Confirmed with a passkey (action `salon.check`, target `confirmationTargets.salonCheck`: the salon's ID and the answer). Turning a salon down is suspending it (POST …/status).",
    tags: ["Admin"],
    request: {
      params: IdParams,
      body: body(z.object({ checked: z.boolean(), confirmation: Confirmation })),
    },
    responses: {
      200: ok(Salon, "The salon"),
      ...errors,
      ...notFound,
      409: problemResponse("Nobody runs it yet"),
    },
  }),
  async (c) => {
    const ctx = await requireStaff(c, "salons:moderate");
    const { data } = ctx;
    const salon = await findSalon(c, data);
    const { checked, confirmation } = c.req.valid("json");
    const actor = await requireConfirmation(
      c,
      ctx,
      "salon.check",
      confirmationTargets.salonCheck(encodeId("salon", salon.id), checked),
      confirmation,
    );
    if (!isClaimed(salon)) {
      throw new ApiError("conflict", {
        detail: "Nobody runs this listing yet",
        hint: "A listing is checked when it's claimed. Check the claim in Listing claims instead.",
      });
    }
    if (c.get("dryRun")) {
      return c.json(
        await salonRow(data, { ...salon, checkedAt: checked ? new Date() : null }),
        200,
      );
    }
    return c.json(await salonRow(data, await data.salons.setChecked(salon, checked, actor)), 200);
  },
);

admin.openapi(
  createRoute({
    method: "post",
    path: `${LIST}/{id}/abn`,
    summary: "Mark a salon's ABN checked",
    description:
      "After looking it up on the ABR: `verified` or `failed`. Information for staff and the salon's team: whether the salon shows as verified is whether it's checked (D-62, POST …/check). Confirmed with a passkey (action `salon.verify_abn`, target `confirmationTargets.abnStatus`: the salon's ID and the status).",
    tags: ["Admin"],
    request: {
      params: IdParams,
      body: body(z.object({ status: z.enum(["verified", "failed"]), confirmation: Confirmation })),
    },
    responses: {
      200: ok(Salon, "The salon"),
      ...errors,
      ...notFound,
      409: problemResponse("The salon has no ABN"),
    },
  }),
  async (c) => {
    const ctx = await requireStaff(c, "salons:moderate");
    const { data } = ctx;
    const salon = await findSalon(c, data);
    const { status, confirmation } = c.req.valid("json");
    const actor = await requireConfirmation(
      c,
      ctx,
      "salon.verify_abn",
      confirmationTargets.abnStatus(encodeId("salon", salon.id), status),
      confirmation,
    );
    if (!salon.abn) {
      throw new ApiError("conflict", {
        detail: "This salon has no ABN to check",
        hint: "The owner adds it in their salon settings, or it comes with a claim.",
      });
    }
    if (c.get("dryRun")) return c.json(await salonRow(data, { ...salon, abnStatus: status }), 200);
    return c.json(await salonRow(data, await data.salons.setAbnStatus(salon, status, actor)), 200);
  },
);

admin.openapi(
  createRoute({
    method: "post",
    path: `${LIST}/{id}/free-period`,
    summary: "Extend or end a salon's business's free period",
    description:
      "Every salon of its business shares it (D-76). `days` adds that many days, from today if it has already ended. `end: true` ends it now. A listing nobody runs has none: 409. Confirmed with a passkey (action `salon.free_period`, target `confirmationTargets.freePeriod`: the salon's ID and the change).",
    tags: ["Admin"],
    request: {
      params: IdParams,
      body: body(
        z.union([
          z.object({ days: z.number().int().min(1).max(365), confirmation: Confirmation }),
          z.object({ end: z.literal(true), confirmation: Confirmation }),
        ]),
      ),
    },
    responses: {
      200: ok(z.object({ free_until: z.string().nullable() }), "When the free period ends"),
      ...errors,
      ...notFound,
      409: problemResponse("Nobody runs it"),
    },
  }),
  async (c) => {
    const ctx = await requireStaff(c, "salons:credits");
    const { data } = ctx;
    const salon = await findSalon(c, data);
    const business = await businessOrConflict(data, salon);
    const { confirmation, ...given } = c.req.valid("json");
    const change = "end" in given ? { end: true as const } : { days: given.days };
    const actor = await requireConfirmation(
      c,
      ctx,
      "salon.free_period",
      confirmationTargets.freePeriod(encodeId("salon", salon.id), change),
      confirmation,
    );
    if (c.get("dryRun")) {
      const now = Date.now();
      const from = Math.max(business.freeUntil?.getTime() ?? 0, now);
      const until = "end" in change ? now : from + change.days * 24 * 60 * 60 * 1000;
      return c.json({ free_until: new Date(until).toISOString() }, 200);
    }
    const changed = await data.salons.setFreePeriod(business, change, actor);
    return c.json({ free_until: iso(changed.freeUntil) }, 200);
  },
);

admin.openapi(
  createRoute({
    method: "post",
    path: `${LIST}/{id}/credits`,
    summary: "Give or take away listing credits",
    description:
      "On the salon's business, for any of its salons (D-76). A positive `delta` gives free listings (goodwill, a partner deal); a negative one takes them away. Never below zero. A listing nobody runs has none: 409. Confirmed with a passkey (action `salon.credits`, target `confirmationTargets.credits`: the salon's ID and the delta).",
    tags: ["Admin"],
    request: {
      params: IdParams,
      body: body(
        z.object({
          delta: z
            .number()
            .int()
            .min(-100)
            .max(100)
            .refine((n) => n !== 0, "Give a number other than 0"),
          reason: Reason,
          confirmation: Confirmation,
        }),
      ),
    },
    responses: {
      200: ok(z.object({ listing_credits: z.number().int() }), "The business's credits now"),
      ...errors,
      ...notFound,
      409: problemResponse("Nobody runs it"),
    },
  }),
  async (c) => {
    const ctx = await requireStaff(c, "salons:credits");
    const { data } = ctx;
    const salon = await findSalon(c, data);
    const business = await businessOrConflict(data, salon);
    const { delta, reason, confirmation } = c.req.valid("json");
    const actor = await requireConfirmation(
      c,
      ctx,
      "salon.credits",
      confirmationTargets.credits(encodeId("salon", salon.id), delta),
      confirmation,
    );
    if (c.get("dryRun"))
      return c.json({ listing_credits: Math.max(business.listingCredits + delta, 0) }, 200);
    const changed = await data.salons.adjustCredits(business, delta, reason, actor);
    return c.json({ listing_credits: changed.listingCredits }, 200);
  },
);

admin.openapi(
  createRoute({
    method: "post",
    path: `${LIST}/{id}/unclaim`,
    summary: "Detach a salon from its business",
    description:
      "Takes the salon out of its business (D-76): nobody reaches it, its requests to pay are withdrawn, and it becomes an unclaimed directory listing, which anyone can claim. The business, its team and its other salons stay. Confirmed with a passkey (action `salon.unclaim`, target the salon's ID).",
    tags: ["Admin"],
    request: { params: IdParams, body: body(z.object({ confirmation: Confirmation })) },
    responses: {
      200: ok(Salon, "The salon, unclaimed"),
      ...errors,
      ...notFound,
      409: problemResponse("Nobody owns it"),
    },
  }),
  async (c) => {
    const ctx = await requireStaff(c, "salons:moderate");
    const { data } = ctx;
    const salon = await findSalon(c, data);
    if (!isClaimed(salon)) {
      throw new ApiError("conflict", {
        detail: "This salon has no owner",
        hint: "It is already an unclaimed directory listing.",
      });
    }
    const unclaimed = { ...salon, claimedAt: null, source: "directory" as const };
    if (c.get("dryRun")) return c.json(await salonRow(data, unclaimed), 200);
    const actor = await requireConfirmation(
      c,
      ctx,
      "salon.unclaim",
      encodeId("salon", salon.id),
      c.req.valid("json").confirmation,
    );
    const row = await data.salons.unclaim(salon, actor);
    return c.json(await salonRow(data, row), 200);
  },
);

admin.openapi(
  createRoute({
    method: "post",
    path: `${LIST}/{id}/move`,
    summary: "Move a salon to another business",
    description:
      "For a salon that changed hands, or one joining a chain (D-76). `to` is a business's ID (`biz_…`, on the Business line of each of its salons), or a salon account's email: the business they own, or a new one named after the salon with them as its owner (not counted against the businesses they may start). Someone who owns several is refused: use the business's ID. Its jobs, applicants and messages go with it; who reaches it is now the new business's team; requests to pay for its jobs are withdrawn. Confirmed with a passkey (action `salon.move`, target `confirmationTargets.move`: the salon's ID and `to`).",
    tags: ["Admin"],
    request: {
      params: IdParams,
      body: body(
        z.object({
          to: z
            .string()
            .trim()
            .toLowerCase()
            .max(254)
            .refine((v) => /^biz_[a-z0-9]+$/.test(v) || z.string().email().safeParse(v).success, {
              message: "A business's ID (biz_…) or an email address",
            })
            .openapi({ example: "biz_01k6q2x8h4f7tbn3m9vz5cdr0e" }),
          confirmation: Confirmation,
        }),
      ),
    },
    responses: {
      200: ok(
        z.object({ salon: Salon, business: z.object({ id: z.string(), name: z.string() }) }),
        "The salon in its new business",
      ),
      ...errors,
      ...notFound,
      409: problemResponse("They own several businesses: use the business's ID"),
    },
  }),
  async (c) => {
    const ctx = await requireStaff(c, "salons:moderate");
    const { data } = ctx;
    const salon = await findSalon(c, data);
    const { to, confirmation } = c.req.valid("json");
    const actor = await requireConfirmation(
      c,
      ctx,
      "salon.move",
      confirmationTargets.move(encodeId("salon", salon.id), to),
      confirmation,
    );
    const moved = await data.salons.move(salon, to, actor, c.get("dryRun"));
    return c.json(
      {
        salon: await salonRow(data, moved.salon),
        business: { id: encodeId("business", moved.business.id), name: moved.business.name },
      },
      200,
    );
  },
);

/** Optional text a change can clear: left out keeps it, blank or `null` clears it. */
const clearable = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullable()
    .optional()
    .transform((v) => (v === undefined ? undefined : v || null));

const SalonChanges = z
  .object({
    name: z.string().trim().min(2).max(200).optional(),
    suburb: z.string().trim().min(1).max(100).optional(),
    state: z.enum(AU_STATE_VALUES).optional(),
    postcode: z
      .string()
      .trim()
      .regex(/^\d{4}$/, "A 4-digit postcode")
      .optional(),
    address: clearable(300),
    phone: clearable(40),
    email: clearable(254)
      .refine((v) => !v || /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v), "Not an email address")
      .transform((v) => (v ? v.toLowerCase() : v)),
    website: clearable(300)
      .refine((v) => !v || webAddress(v) !== null, "Not a web address")
      .transform((v) => (v ? webAddress(v) : v)),
    instagram: clearable(100),
    tiktok: clearable(100),
    about: clearable(2000),
    confirmation: Confirmation,
  })
  .openapi("AdminSalonChanges");

admin.openapi(
  createRoute({
    method: "patch",
    path: `${LIST}/{id}`,
    summary: "Change a salon's details",
    description:
      "Send only what changes; for address, phone, email, website, Instagram, TikTok and about, blank or `null` clears it. A new name, suburb or state gives the salon a new public address, and the old one redirects (as when its owner changes it). The email and phone are where claim codes go (D-22), so changing either is confirmed with a passkey (action `salon.change_email`, or `salon.change_phone` when only the phone changes; target `confirmationTargets.salonContact`: the salon's ID with the new email and phone, so the answer can't be sent with other values).",
    tags: ["Admin"],
    request: { params: IdParams, body: body(SalonChanges) },
    responses: { 200: ok(Salon, "The salon, changed"), ...errors, ...notFound },
  }),
  async (c) => {
    const ctx = await requireStaff(c, "salons:moderate");
    const { data } = ctx;
    const salon = await findSalon(c, data);
    const { confirmation, ...changes } = c.req.valid("json");
    // Claim codes go to this email and phone, so a new one decides who can take the listing over.
    const emailChanges = changes.email !== undefined && changes.email !== salon.email;
    const phoneChanges = changes.phone !== undefined && changes.phone !== salon.phone;
    const action = emailChanges
      ? ("salon.change_email" as const)
      : phoneChanges
        ? ("salon.change_phone" as const)
        : null;
    const actor = action
      ? await requireConfirmation(
          c,
          ctx,
          action,
          confirmationTargets.salonContact(encodeId("salon", salon.id), {
            email: changes.email,
            phone: changes.phone,
          }),
          confirmation,
        )
      : ctx.actor;
    if (c.get("dryRun")) {
      const given = Object.entries(changes).filter(([, value]) => value !== undefined);
      return c.json(await salonRow(data, { ...salon, ...Object.fromEntries(given) }), 200);
    }
    return c.json(
      await salonRow(data, await data.salons.updateDetails(salon, changes, actor)),
      200,
    );
  },
);

// ---------------------------------------------------------------------------
// The directory
// ---------------------------------------------------------------------------

const text = (max: number) => z.string().trim().max(max).optional();
const Listing = z
  .object({
    name: z.string().trim().min(1).max(200),
    suburb: z.string().trim().min(1).max(100),
    state: z.enum(AU_STATE_VALUES),
    postcode: z
      .string()
      .trim()
      .regex(/^\d{4}$/, "A 4-digit postcode"),
    address: text(300),
    phone: text(40),
    email: text(254),
    website: text(300)
      .refine((v) => !v || webAddress(v) !== null, "Not a web address")
      .transform((v) => (v ? (webAddress(v) ?? undefined) : v)),
    instagram: text(100),
    abn: text(20),
    about: text(2000),
  })
  .openapi("AdminListingInput");

const MAX_CSV_BYTES = 5 * 1024 * 1024;

admin.openapi(
  createRoute({
    method: "post",
    path: "/admin/v1/directory/listings",
    summary: "Add a directory listing",
    description:
      "An unclaimed salon in the public directory, which its owner can claim. Refused when a salon with the same ABN, or the same name and postcode, is already listed.",
    tags: ["Admin"],
    request: { body: body(Listing) },
    responses: {
      201: ok(Salon, "The new listing"),
      ...errors,
      409: problemResponse("Already listed"),
    },
  }),
  async (c) => {
    const { data, actor } = await requireStaff(c, "directory:import");
    const input = cleanListing(c.req.valid("json") as Record<string, string | undefined>);
    if (typeof input === "string") {
      throw new ApiError("validation_failed", {
        detail: input,
        hint: "Fix it and send the listing again.",
      });
    }
    if (c.get("dryRun")) {
      const now = new Date();
      return c.json(
        salonJson({
          salon: {
            id: "00000000-0000-0000-0000-000000000000",
            ...input,
            slug: "new",
            suburbSlug: "new",
            abn: input.abn ?? null,
            abnStatus: input.abn ? "pending" : "not_started",
            status: "active",
            statusReason: null,
            source: "directory",
            claimedAt: null,
            createdAt: now,
          } as AdminSalon,
          owner: null,
          liveJobs: 0,
        }),
        201,
      );
    }
    try {
      const salon = await data.directory.add(input, actor);
      return c.json(salonJson({ salon, owner: null, liveJobs: 0 }), 201);
    } catch (error) {
      if (!(error instanceof DuplicateListingError)) throw error;
      throw new ApiError("conflict", {
        detail: "A salon with that ABN, or the same name and postcode, is already listed",
        hint: "Search for it on the Salons screen.",
      });
    }
  },
);

admin.openapi(
  createRoute({
    method: "post",
    path: "/admin/v1/directory/import",
    summary: "Import directory listings from a CSV",
    description: `Send the CSV as \`file\`. Its first row is the header: ${DIRECTORY_CSV_COLUMNS.join(",")} (name, suburb, state and postcode are required). Up to ${DIRECTORY_IMPORT_MAX_ROWS.toLocaleString("en-AU")} rows. Salons already listed (same ABN, or same name and postcode) are skipped as duplicates; rows that don't check out are listed in \`errors\` and skipped. Only import data you may use: a business's own published details, the ABR or licensed data.`,
    tags: ["Admin"],
    request: {
      body: {
        content: {
          "multipart/form-data": {
            schema: z.object({
              file: z
                .custom<File>((value) => value instanceof File, "Attach the CSV as `file`")
                .openapi({ type: "string", format: "binary" }),
            }),
          },
        },
        required: true,
      },
    },
    responses: {
      200: ok(ImportReport, "What was added, skipped and why"),
      ...errors,
      413: problemResponse("The file is larger than 5MB"),
    },
  }),
  async (c) => {
    const { data, actor } = await requireStaff(c, "directory:import");
    const { file } = c.req.valid("form");
    if (file.size > MAX_CSV_BYTES) {
      throw new ApiError("file_too_large", { hint: "Split the CSV into files of 5MB or less." });
    }
    const csv = await file.text();
    if (c.get("dryRun")) {
      throw new ApiError("validation_failed", {
        detail: "An import can't be rehearsed",
        hint: "Send it without `dry_run`; duplicates are skipped, so importing the same file twice adds nothing.",
      });
    }
    try {
      return c.json(await data.directory.importCsv(csv, actor), 200);
    } catch (error) {
      if (!(error instanceof DirectoryImportError)) throw error;
      throw new ApiError("validation_failed", {
        detail: error.message,
        hint: `Use the header ${DIRECTORY_CSV_COLUMNS.join(",")}, one listing per row.`,
      });
    }
  },
);
