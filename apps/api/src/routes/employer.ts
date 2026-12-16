import { createRoute, z } from "@hono/zod-openapi";
import {
  type AbnCheck,
  type Business,
  employerDesk,
  type Job,
  numberAfterCheck,
  roomOf,
  type Salon,
  type SalonJob,
  type SalonTeam,
  salonConversations,
  salonsFor,
  visibleOrThrow,
  waitingRequestsFor,
} from "@salonstaff/db";
import {
  APPLICATION_STATUSES,
  ApiError,
  abnNameMatches,
  applicationStatusSchema,
  decodeId,
  encodeId,
  isValidAbn,
  type JobInput,
  jobInputSchema,
  labelFor,
  PRICING,
  type SalonInput,
  type SalonUpdate,
  salonAbnStatus,
  salonSchema,
  salonUpdateSchema,
  slugify,
  statusChangeTold,
} from "@salonstaff/shared";
import type { Context } from "hono";
import type { AppEnv } from "../env";
import { lookupAbn } from "../lib/abr";
import { userActor } from "../lib/actor";
import { requireOfferedRoles } from "../lib/job-roles";
import { broadcast, deliver } from "../lib/live";
import { announceJob, appUrl, notify } from "../lib/notify";
import { problemResponse } from "../lib/openapi";
import { createRouter } from "../lib/router";
import {
  ApplicantSchema,
  CandidateSchema,
  errors,
  FileField,
  formBody,
  json,
  jsonBody,
  MySalonSchema,
  pathParam,
  SalonApplicationStatusSchema,
  SalonJobSchema,
  SalonParams,
} from "../lib/schemas";
import {
  businessChoiceFrom,
  idFrom,
  requireActiveSalon,
  requireSalon,
  requireSalonAccount,
} from "../lib/session";
import { deleteUploads, inspectPicture, requireUploadAllowance, storeUpload } from "../lib/storage";
import {
  applicantJson,
  candidateJson,
  entitlementFor,
  freeListingsOf,
  messageJson,
  mySalonJson,
  salonJobJson,
} from "../lib/views";

/**
 * The pages of the people who reach a salon (D-11, D-76): your salons, a salon's settings, jobs and
 * publishing, applicants and candidates. Managers handle jobs and applicants; owners also change
 * the salon's details. The business's team and billing are in team.ts and billing.ts.
 */
export const employerRoutes = createRouter();

/** Why a salon's team is refused someone's details: its salon is suspended, or (for someone who hasn't applied) we haven't checked it yet (D-62). */
const salonRefused = problemResponse("Your salon is suspended, or we haven't checked it yet");

const MySalonWithInboxSchema = MySalonSchema.extend({
  unreadMessages: z.number().int().openapi({
    description: "Conversations with messages the salon's team hasn't read (D-19).",
  }),
}).openapi("MySalonWithInbox");

const TAGS = ["Salon"];
const NIL_UUID = "00000000-0000-0000-0000-000000000000";

const abnProblem = () =>
  new ApiError("validation_failed", {
    detail: "That ABN isn't valid",
    hint: "Check the 11 digits at abr.business.gov.au.",
    errors: [{ path: "abn", message: "Not a valid ABN" }],
  });

/**
 * The register's answer for an ABN, with the status this salon gets from it (`salonAbnStatus`):
 * an active ABN is anyone's to type, so it's verified only when the salon's name is the ABN's or
 * the person already owns a verified salon with it. Otherwise staff check it ("ABNs to check").
 */
async function abnFor(
  c: Context<AppEnv>,
  abn: string,
  salonName: string,
  userId: string,
  exceptSalonId?: string,
  /** The salon as it is, when only its name is changing (the ABN stays). */
  renaming?: Pick<Salon, "abnStatus" | "abnEntityName">,
): Promise<AbnCheck> {
  const found = await lookupAbn(c.env, abn);
  // The register didn't answer (or isn't set up): a rename is judged by the name it gave us
  // before, rather than losing what was verified.
  if (found.status === "pending" && renaming?.abnStatus === "verified") {
    const matches = abnNameMatches(salonName, [renaming.abnEntityName ?? ""]);
    return { status: matches ? "verified" : "pending", entityName: renaming.abnEntityName };
  }
  if (found.status !== "verified") return found;
  const status = salonAbnStatus({
    register: found.status,
    salonName,
    registeredNames: found.names ?? [],
    ownsVerifiedSalonWithAbn: await salonsFor(await c.get("db")()).ownsVerifiedWithAbn(
      userId,
      abn,
      exceptSalonId,
    ),
  });
  return { ...found, status };
}

/** What a salon would look like, for a dry run. */
function previewSalon(input: SalonInput): Salon {
  const now = new Date();
  return {
    id: NIL_UUID,
    businessId: null,
    ownerId: null,
    name: input.name,
    slug: slugify(input.name),
    suburbSlug: slugify(input.suburb),
    abn: input.abn,
    abnStatus: "pending",
    abnEntityName: null,
    contactName: input.contactName,
    phone: input.phone,
    email: null,
    website: input.website ?? null,
    instagram: input.instagram ?? null,
    tiktok: input.tiktok ?? null,
    address: null,
    suburb: input.suburb,
    state: input.state,
    postcode: input.postcode,
    about: input.about ?? null,
    logoKey: null,
    heroKey: null,
    founding: false,
    freeUntil: null,
    listingCredits: 0,
    stripeCustomerId: null,
    stripeSubscriptionId: null,
    subscriptionStatus: null,
    subscriptionCurrentPeriodEnd: null,
    status: "active",
    statusReason: null,
    listed: true,
    source: "owner",
    claimedAt: null,
    checkedAt: null,
    checkedBy: null,
    latitude: null,
    longitude: null,
    createdAt: now,
    updatedAt: now,
  };
}

// ---------------------------------------------------------------------------
// The salon
// ---------------------------------------------------------------------------

employerRoutes.openapi(
  createRoute({
    method: "post",
    path: "/v1/employer/salons",
    summary: "Add a salon",
    description: `It joins a business you own, or a new one named after it with you as its owner (\`businessId\`, D-76); only an owner adds salons to a business, up to 5 it makes itself, and an account can start up to 3 businesses. The ABN is checksum-checked, then looked up on the Australian Business Register. If the business is already in the directory (an unclaimed listing with that ABN), claim it instead: the 409's \`hint\` names the listing's ID (\`sln_…\`); GET /v1/salons/{id}/claim-options shows it. A new salon isn't checked yet (D-62): its jobs go live, but it can't see applicants' numbers or reach people who haven't applied until Salon Staff check it, usually within a working day of its first job. Needs a salon's account (D-61).`,
    tags: TAGS,
    request: jsonBody(
      salonSchema.extend({
        businessId: z.string().optional().openapi({
          description:
            "Which business it joins (D-76): the ID of one you own (from GET /v1/employer/businesses), or `new` for a business of its own with you as its owner. Left out: the one business you own, or a new one if you own none. Someone who owns several says which.",
          example: "new",
        }),
      }),
    ),
    responses: {
      201: json(MySalonSchema, "Your salon"),
      400: errors[400],
      401: errors[401],
      409: problemResponse("The business's listing should be claimed instead"),
    },
  }),
  async (c) => {
    const session = await requireSalonAccount(c);
    const input = c.req.valid("json");
    if (!isValidAbn(input.abn)) throw abnProblem();
    const salons = salonsFor(await c.get("db")());
    const listing = await salons.unclaimedListingByAbn(input.abn);
    if (listing) {
      throw new ApiError("conflict", {
        detail: `${listing.name} is already in our directory with that ABN`,
        hint: `Claim it instead of adding it again: search for ${listing.name} when you add your salon (listing ${encodeId("salon", listing.id)}, GET /v1/salons/{id}/claim-options).`,
      });
    }
    if (c.get("dryRun")) {
      const preview = { salon: previewSalon(input), role: "owner" as const, canPay: true };
      return c.json(
        mySalonJson(c.env, await freeListingsOf(c), { ...preview, business: null }),
        201,
      );
    }
    const { businessId: chosen, ...details } = input;
    const abn = await abnFor(c, details.abn, details.name, session.user.id);
    const salon = await salons.create(
      session.user.id,
      details,
      abn,
      userActor(c, session.user.id),
      businessChoiceFrom(chosen),
    );
    const mine = await salons.membership(session.user.id, salon.id);
    if (!mine) throw new Error("A salon just made is reached by whoever made it");
    return c.json(mySalonJson(c.env, await freeListingsOf(c), mine), 201);
  },
);

employerRoutes.openapi(
  createRoute({
    method: "get",
    path: "/v1/employer/salons",
    summary: "Your salons",
    description:
      "Every salon you reach (D-76), oldest first, with your role in its business, whether you can pay, and how many conversations have messages its team hasn't read.",
    tags: TAGS,
    responses: {
      200: json(
        z.object({ items: z.array(MySalonWithInboxSchema) }).openapi("MySalons"),
        "Your salons",
      ),
      401: errors[401],
    },
  }),
  async (c) => {
    const session = await requireSalonAccount(c);
    const desk = await employerDesk(await c.get("db")(), session.user.id);
    const unread = await desk.unreadBySalon();
    const freeListings = await freeListingsOf(c);
    return c.json(
      {
        items: desk.salons.map((mine) => ({
          ...mySalonJson(c.env, freeListings, mine),
          unreadMessages: unread.get(mine.salon.id) ?? 0,
        })),
      },
      200,
    );
  },
);

employerRoutes.openapi(
  createRoute({
    method: "get",
    path: "/v1/employer/salons/{salonId}",
    summary: "One of your salons",
    description:
      "Its details, public `path`, listing credits, whether it can publish a job now (`entitlement`) and your `role`.",
    tags: TAGS,
    request: { params: SalonParams },
    responses: {
      200: json(MySalonWithInboxSchema, "Your salon"),
      401: errors[401],
      404: problemResponse("Not one of your salons"),
    },
  }),
  async (c) => {
    const { salon, membership } = await requireSalon(c, c.req.valid("param").salonId);
    const unreadMessages = await salonConversations(await c.get("db")(), salon.id).unreadCount();
    return c.json(
      { ...mySalonJson(c.env, await freeListingsOf(c), membership), unreadMessages },
      200,
    );
  },
);

employerRoutes.openapi(
  createRoute({
    method: "patch",
    path: "/v1/employer/salons/{salonId}",
    summary: "Change a salon's details",
    description:
      "Owners only. Send only what changes; a blank or null website, Instagram or about clears it. A new name, suburb or state gives the salon (and its jobs) a new address; the old ones redirect. A new ABN is checked again. `listed: false` takes the salon's page out of the directory (D-38); its jobs still show.",
    tags: TAGS,
    request: { params: SalonParams, ...jsonBody(salonUpdateSchema) },
    responses: {
      200: json(MySalonSchema, "Your salon"),
      400: errors[400],
      401: errors[401],
      403: problemResponse("Only owners change a salon's details"),
      404: problemResponse("Not one of your salons"),
    },
  }),
  async (c) => {
    const { salon, scope, actor, membership, session } = await requireSalon(
      c,
      c.req.valid("param").salonId,
      "owner",
    );
    const input = c.req.valid("json");
    const changes = Object.fromEntries(
      Object.entries(input).filter(([, value]) => value !== undefined),
    ) as SalonUpdate;
    const abnChanged = changes.abn !== undefined && changes.abn !== salon.abn;
    if (abnChanged && !isValidAbn(changes.abn as string)) throw abnProblem();
    if (c.get("dryRun")) {
      const preview = { ...salon };
      for (const [key, value] of Object.entries(changes)) {
        (preview as Record<string, unknown>)[key] = value ?? null;
      }
      return c.json(
        mySalonJson(c.env, await freeListingsOf(c), { ...membership, salon: preview }),
        200,
      );
    }
    // A new name is checked against the ABN again, like a new ABN: a verified salon can't
    // rename itself into someone else's.
    const renamed = changes.name !== undefined && changes.name !== salon.name;
    const abnNow = (changes.abn as string | undefined) ?? salon.abn;
    const abn =
      abnNow && (abnChanged || (renamed && salon.abnStatus === "verified"))
        ? await abnFor(
            c,
            abnNow,
            (changes.name as string | undefined) ?? salon.name,
            session.user.id,
            salon.id,
            abnChanged ? undefined : salon,
          )
        : null;
    const updated = await scope.update(changes, abn, actor);
    return c.json(
      mySalonJson(c.env, await freeListingsOf(c), { ...membership, salon: updated }),
      200,
    );
  },
);

// ---------------------------------------------------------------------------
// The salon's pictures (D-22)
// ---------------------------------------------------------------------------

const PICTURES = {
  logo: {
    summary: "Set the salon's logo",
    description:
      "Shown on its page, its jobs and in the directory. Square works best (at least 400×400). A JPG, PNG, WebP or HEIC image of 8MB or less, as the `file` field of a multipart form. Replaces (and deletes) the earlier one. Owners only.",
  },
  hero: {
    summary: "Set the picture across the top of the salon's page",
    description:
      "A wide photo of the salon (at least 1600×600 works best; it's cropped to fit). A JPG, PNG, WebP or HEIC image of 8MB or less, as the `file` field of a multipart form. Replaces (and deletes) the earlier one. Owners only.",
  },
} as const;

for (const kind of ["logo", "hero"] as const) {
  employerRoutes.openapi(
    createRoute({
      method: "post",
      path: `/v1/employer/salons/{salonId}/${kind}`,
      summary: PICTURES[kind].summary,
      description: PICTURES[kind].description,
      tags: TAGS,
      request: { params: SalonParams, ...formBody(z.object({ file: FileField })) },
      responses: {
        200: json(MySalonSchema, "Your salon"),
        400: errors[400],
        401: errors[401],
        403: problemResponse("Only owners change a salon's pictures"),
        404: problemResponse("Not one of your salons"),
        413: problemResponse("Too large"),
        415: problemResponse("Not an image"),
      },
    }),
    async (c) => {
      const { scope, actor, membership, session } = await requireSalon(
        c,
        c.req.valid("param").salonId,
        "owner",
      );
      const { file } = c.req.valid("form");
      // Before the dry run too: it reads the whole file like the real thing.
      await requireUploadAllowance(c.env, session.user.id);
      if (c.get("dryRun")) {
        await inspectPicture(file);
        return c.json(mySalonJson(c.env, await freeListingsOf(c), membership), 200);
      }
      const { key } = await storeUpload(c.env, file, { bucket: "public", allow: ["image"] });
      try {
        const { salon: updated, previousKey } = await scope.setPicture(kind, key, actor);
        await deleteUploads(c.env, "public", [previousKey]);
        return c.json(
          mySalonJson(c.env, await freeListingsOf(c), { ...membership, salon: updated }),
          200,
        );
      } catch (error) {
        await deleteUploads(c.env, "public", [key]);
        throw error;
      }
    },
  );

  employerRoutes.openapi(
    createRoute({
      method: "delete",
      path: `/v1/employer/salons/{salonId}/${kind}`,
      summary: kind === "logo" ? "Remove the salon's logo" : "Remove the salon's top picture",
      description: "Owners only. The file is deleted.",
      tags: TAGS,
      request: { params: SalonParams },
      responses: {
        200: json(MySalonSchema, "Your salon"),
        401: errors[401],
        403: problemResponse("Only owners change a salon's pictures"),
        404: problemResponse("Not one of your salons"),
      },
    }),
    async (c) => {
      const { salon, scope, actor, membership } = await requireSalon(
        c,
        c.req.valid("param").salonId,
        "owner",
      );
      if (c.get("dryRun")) {
        return c.json(
          mySalonJson(c.env, await freeListingsOf(c), {
            ...membership,
            salon: { ...salon, [kind === "logo" ? "logoKey" : "heroKey"]: null },
          }),
          200,
        );
      }
      const { salon: updated, previousKey } = await scope.setPicture(kind, null, actor);
      await deleteUploads(c.env, "public", [previousKey]);
      return c.json(
        mySalonJson(c.env, await freeListingsOf(c), { ...membership, salon: updated }),
        200,
      );
    },
  );
}

// ---------------------------------------------------------------------------
// Jobs
// ---------------------------------------------------------------------------

const JobParams = SalonParams.extend({ id: pathParam("id", "job_01k6q2x8h4f7tbn3m9vz5cdr0e") });
const JOB_HINT =
  "List the salon's jobs with GET /v1/employer/salons/{salonId}/jobs and use an `id` from there.";
const jobIdFrom = (value: string) => idFrom("job", value, "job at your salon", JOB_HINT);

const listingNeeded = (salon: Salon, business: Business, freeListings: boolean) => {
  const entitlement = entitlementFor(salon, business, freeListings);
  if (entitlement.ok) return null;
  return entitlement.reason === "suspended"
    ? new ApiError("salon_suspended", {
        detail: `Your salon is ${salon.status}${salon.statusReason ? `: ${salon.statusReason}` : ""}`,
        hint: "Contact support@salonstaff.com.au to sort it out.",
      })
    : new ApiError("listing_needed", {
        detail: "You need a listing to publish this job",
        hint: "Save it as a draft, then pay and publish with POST /v1/employer/salons/{salonId}/jobs/{id}/checkout, or ask an owner to pay with POST …/jobs/{id}/payment-requests.",
      });
};

const withCounts = (job: Job): SalonJob => ({ ...job, applicants: 0, newApplicants: 0 });

employerRoutes.openapi(
  createRoute({
    method: "get",
    path: "/v1/employer/salons/{salonId}/jobs",
    summary: "A salon's jobs",
    description:
      "Newest first, drafts included, with how many people applied and how many are new.",
    tags: TAGS,
    request: { params: SalonParams },
    responses: {
      200: json(z.object({ items: z.array(SalonJobSchema) }).openapi("SalonJobs"), "Your jobs"),
      401: errors[401],
      404: problemResponse("Not one of your salons"),
    },
  }),
  async (c) => {
    const { salon, scope } = await requireSalon(c, c.req.valid("param").salonId);
    const jobs = await scope.jobs();
    const requests = await waitingRequestsFor(
      await c.get("db")(),
      jobs.map((job) => job.id),
    );
    return c.json({ items: jobs.map((job) => salonJobJson(c.env, salon, job, requests)) }, 200);
  },
);

const notifyField = z.array(z.string()).max(100).nullable().openapi({
  description:
    "Who is emailed about new applications: `userId`s of people who reach the salon, from GET /v1/employer/salons/{salonId}/team. Null (the default) is everyone who reaches it, including people who join later.",
});

const NewJobBody = jobInputSchema
  .and(
    z.object({
      publish: z.boolean().default(false).openapi({
        description: "Publish straight away (uses the free period, the plan or a credit).",
      }),
      notifyUserIds: notifyField.optional(),
    }),
  )
  .openapi("NewJob");

/** The job's chosen people, checked to be on the team. Undefined keeps what the job has. */
async function notifyFrom(
  team: SalonTeam,
  value: string[] | null | undefined,
): Promise<string[] | null | undefined> {
  if (value === undefined || value === null) return value;
  const ids = [...new Set(value.map((v) => decodeId("user", v)))];
  const onTeam = ids.includes(null) ? [] : await team.onTeam(ids as string[]);
  if (ids.includes(null) || onTeam.length !== ids.length) {
    throw new ApiError("validation_failed", {
      detail: "Someone in `notifyUserIds` isn't on the salon's team",
      hint: "Use `userId`s from GET /v1/employer/salons/{salonId}/team, or null for everyone.",
      errors: [{ path: "notifyUserIds", message: "Not on the team" }],
    });
  }
  return onTeam;
}

employerRoutes.openapi(
  createRoute({
    method: "post",
    path: "/v1/employer/salons/{salonId}/jobs",
    summary: "Post a job",
    description: `Saved as a draft, or published for ${PRICING.listingDurationDays} days with \`publish: true\`. Publishing is free while listings are free; otherwise it uses a free period we gave the business, then one of its listings (D-76). With none of those it's refused (\`listing_needed\`) and nothing is saved. \`description\` and \`requirements\` are formatted text (D-54; see \`JobDetail\`). The title, description and requirements may not hold a phone number, email address, link or social media handle: people apply through Salon Staff, and it's refused (\`validation_failed\`, the field in \`errors\`).`,
    tags: TAGS,
    request: { params: SalonParams, ...jsonBody(NewJobBody) },
    responses: {
      201: json(SalonJobSchema, "The job"),
      400: errors[400],
      401: errors[401],
      402: problemResponse("A listing credit is needed to publish"),
      403: problemResponse("The salon is suspended"),
      404: problemResponse("Not one of your salons"),
    },
  }),
  async (c) => {
    const { salon, scope, team, actor, businessRow } = await requireSalon(
      c,
      c.req.valid("param").salonId,
    );
    const { publish, notifyUserIds: notifyParam, ...input } = c.req.valid("json");
    await requireOfferedRoles(await c.get("db")(), "role", [input.role]);
    const notifyUserIds = (await notifyFrom(team, notifyParam)) ?? null;
    if (publish) {
      const problem = listingNeeded(salon, businessRow, await freeListingsOf(c));
      if (problem) throw problem;
    }
    if (c.get("dryRun")) {
      const now = new Date();
      const preview: Job = {
        ...input,
        payMin: input.payMin ?? null,
        payMax: input.payMax ?? null,
        minYearsExperience: input.minYearsExperience ?? null,
        requirements: input.requirements ?? null,
        id: NIL_UUID,
        salonId: salon.id,
        slug: slugify(`${input.title} ${salon.name}`),
        suburbSlug: slugify(input.suburb),
        status: "draft",
        featured: false,
        paidVia: null,
        publishedAt: null,
        expiresAt: null,
        removedAt: null,
        removedReason: null,
        notifyUserIds,
        latitude: null,
        longitude: null,
        createdAt: now,
        updatedAt: now,
      };
      return c.json(salonJobJson(c.env, salon, withCounts(preview)), 201);
    }
    let job = await scope.createJob(input, actor, notifyUserIds);
    if (publish) {
      const published = await scope.publish(job.id, await freeListingsOf(c), actor);
      job = published.job;
      if (published.first) announceJob(c, job.id);
    }
    return c.json(salonJobJson(c.env, salon, withCounts(job)), 201);
  },
);

employerRoutes.openapi(
  createRoute({
    method: "get",
    path: "/v1/employer/salons/{salonId}/jobs/{id}",
    summary: "One of your jobs",
    tags: TAGS,
    request: { params: JobParams },
    responses: { 200: json(SalonJobSchema, "The job"), 401: errors[401], 404: errors[404] },
  }),
  async (c) => {
    const { salon, scope } = await requireSalon(c, c.req.valid("param").salonId);
    const job = await scope.job(jobIdFrom(c.req.valid("param").id));
    const requests = await waitingRequestsFor(await c.get("db")(), [job.id]);
    return c.json(salonJobJson(c.env, salon, job, requests), 200);
  },
);

/** A job's fields that can be emptied: null in a PATCH clears them (left out keeps them). */
const CLEARABLE = new Set(["payMin", "payMax", "minYearsExperience", "requirements"]);

/**
 * Every field of a job, each optional: what a PATCH may send. Defaults are dropped first: zod
 * would otherwise fill them in, and a PATCH of only the pay would reset `hidePay` and the rest.
 * The optional ones also take null, which clears them: without it a blank pay, minimum or
 * requirements read as "not sent", and the old value stayed.
 */
const JobChanges = z
  .object({
    ...Object.fromEntries(
      Object.entries(jobInputSchema.shape).map(([key, field]) => [
        key,
        field instanceof z.ZodDefault
          ? field.unwrap()
          : CLEARABLE.has(key)
            ? (field as z.ZodTypeAny).nullable()
            : field,
      ]),
    ),
    notifyUserIds: notifyField,
  })
  .partial()
  .openapi("JobChanges");

const asInput = (job: Job): JobInput => ({
  title: job.title,
  role: job.role,
  employmentType: job.employmentType,
  payMin: job.payMin ?? undefined,
  payMax: job.payMax ?? undefined,
  payPeriod: job.payPeriod,
  hidePay: job.hidePay,
  minYearsExperience: job.minYearsExperience ?? undefined,
  hideMinYearsExperience: job.hideMinYearsExperience,
  showSalonLink: job.showSalonLink,
  showOtherJobs: job.showOtherJobs,
  suburb: job.suburb,
  state: job.state,
  postcode: job.postcode,
  description: job.description,
  requirements: job.requirements ?? undefined,
  requireQualification: job.requireQualification,
});

employerRoutes.openapi(
  createRoute({
    method: "patch",
    path: "/v1/employer/salons/{salonId}/jobs/{id}",
    summary: "Change a job",
    description:
      "Send only what changes. A new title, suburb or state gives a published ad a new address; the old one redirects.",
    tags: TAGS,
    request: { params: JobParams, ...jsonBody(JobChanges) },
    responses: {
      200: json(SalonJobSchema, "The job"),
      400: errors[400],
      401: errors[401],
      404: errors[404],
    },
  }),
  async (c) => {
    const { salon, scope, team, actor } = await requireSalon(c, c.req.valid("param").salonId);
    const jobId = jobIdFrom(c.req.valid("param").id);
    const current = await scope.job(jobId);
    const { notifyUserIds: notifyParam, ...body } = c.req.valid("json");
    const notifyUserIds = await notifyFrom(team, notifyParam);
    // Left out keeps a field; null clears it (an empty value replaces the current one).
    const changes = Object.fromEntries(
      Object.entries(body)
        .filter(([, value]) => value !== undefined)
        .map(([key, value]) => [key, value ?? undefined]),
    );
    const merged = jobInputSchema.safeParse({ ...asInput(current), ...changes });
    if (!merged.success) {
      throw new ApiError("validation_failed", {
        hint: "Fix the fields listed in `errors` and send the request again.",
        errors: merged.error.issues.map((issue) => ({
          path: issue.path.join("."),
          message: issue.message,
        })),
      });
    }
    // A job keeps a role that's since been retired; it can't be given one (D-72).
    await requireOfferedRoles(await c.get("db")(), "role", [merged.data.role], [current.role]);
    if (c.get("dryRun")) {
      return c.json(
        salonJobJson(c.env, salon, {
          ...current,
          ...merged.data,
          payMin: merged.data.payMin ?? null,
          payMax: merged.data.payMax ?? null,
          minYearsExperience: merged.data.minYearsExperience ?? null,
          requirements: merged.data.requirements ?? null,
          ...(notifyUserIds === undefined ? {} : { notifyUserIds }),
        }),
        200,
      );
    }
    await scope.updateJob(jobId, merged.data, actor, notifyUserIds);
    return c.json(salonJobJson(c.env, salon, await scope.job(jobId)), 200);
  },
);

employerRoutes.openapi(
  createRoute({
    method: "post",
    path: "/v1/employer/salons/{salonId}/jobs/{id}/publish",
    summary: "Publish or relist a job",
    description: `Live for ${PRICING.listingDurationDays} days from now. Free while listings are free; otherwise uses a free period we gave the business, then one of its listings (taken in the same step, D-76). With none, pay and publish (POST …/jobs/{id}/checkout) or ask an owner to pay (POST …/jobs/{id}/payment-requests). A job that's already live is left alone and nothing is charged. Relisting starts it unfeatured.`,
    tags: TAGS,
    request: { params: JobParams },
    responses: {
      200: json(SalonJobSchema, "The job"),
      401: errors[401],
      402: problemResponse("A listing credit is needed"),
      403: problemResponse("The salon is suspended"),
      404: errors[404],
    },
  }),
  async (c) => {
    const { salon, scope, actor, businessRow } = await requireSalon(
      c,
      c.req.valid("param").salonId,
    );
    const jobId = jobIdFrom(c.req.valid("param").id);
    if (c.get("dryRun")) {
      const job = await scope.job(jobId);
      // As the real publish: a job staff took down stays down (security audit T-02).
      if (job.removedAt) {
        throw new ApiError("forbidden", {
          detail: `Salon Staff took this job down${job.removedReason ? `: ${job.removedReason}` : ""}`,
          hint: "Contact support@salonstaff.com.au if you think this is a mistake.",
        });
      }
      const problem = listingNeeded(salon, businessRow, await freeListingsOf(c));
      if (problem && job.status !== "published") throw problem;
      return c.json(salonJobJson(c.env, salon, job), 200);
    }
    const { first } = await scope.publish(jobId, await freeListingsOf(c), actor);
    // Job seekers nearby hear about it once, the first time it goes live (D-48).
    if (first) announceJob(c, jobId);
    return c.json(salonJobJson(c.env, await scope.get(), await scope.job(jobId)), 200);
  },
);

employerRoutes.openapi(
  createRoute({
    method: "post",
    path: "/v1/employer/salons/{salonId}/jobs/{id}/close",
    summary: "Close a job",
    description: "Stops applications. The ad keeps its address, marked closed.",
    tags: TAGS,
    request: { params: JobParams },
    responses: { 200: json(SalonJobSchema, "The job"), 401: errors[401], 404: errors[404] },
  }),
  async (c) => {
    const { salon, scope, actor } = await requireSalon(c, c.req.valid("param").salonId);
    const jobId = jobIdFrom(c.req.valid("param").id);
    if (c.get("dryRun")) {
      return c.json(
        salonJobJson(c.env, salon, { ...(await scope.job(jobId)), status: "closed" }),
        200,
      );
    }
    await scope.close(jobId, actor);
    return c.json(salonJobJson(c.env, salon, await scope.job(jobId)), 200);
  },
);

// ---------------------------------------------------------------------------
// Applicants and candidates
// ---------------------------------------------------------------------------

employerRoutes.openapi(
  createRoute({
    method: "get",
    path: "/v1/employer/salons/{salonId}/jobs/{id}/applicants",
    summary: "Who applied for a job",
    description:
      "Newest first, with each person's profile summary and verification. Opening the list marks new applications as viewed (`isNew` says which were new).",
    tags: TAGS,
    request: { params: JobParams },
    responses: {
      200: json(
        z.object({ job: SalonJobSchema, items: z.array(ApplicantSchema) }).openapi("Applicants"),
        "The applicants",
      ),
      401: errors[401],
      403: salonRefused,
      404: errors[404],
    },
  }),
  async (c) => {
    const { salon, scope, actor } = await requireActiveSalon(c, c.req.valid("param").salonId);
    const jobId = jobIdFrom(c.req.valid("param").id);
    const { job: row, applicants } = await scope.applicants(jobId, {
      markViewed: true,
      actor,
    });
    // The list was built with the counts' own rules (not banned, not withdrawn), and its new
    // applications have just become viewed: no second read of the job.
    const job: SalonJob = {
      ...row,
      applicants: applicants.length,
      newApplicants: applicants.filter((a) => a.application.status === "submitted").length,
    };
    return c.json(
      {
        job: salonJobJson(c.env, salon, job),
        items: applicants.map((row) => applicantJson(c.env, row)),
      },
      200,
    );
  },
);

employerRoutes.openapi(
  createRoute({
    method: "patch",
    path: "/v1/employer/salons/{salonId}/applications/{id}",
    summary: "Move an application along",
    description:
      "Every change is a note in your conversation with them (D-51); they see it only if they're told. They're told (push and email, or SMS for a mobile-only account, as their settings allow) if you send `notify: true`; left out, they're told about shortlisted, interview, hired and declined (D-39). `message`, only with telling them, goes in the conversation after the note and in the notice. `closeConversation` closes the conversation so they can't write back.",
    tags: TAGS,
    request: {
      params: SalonParams.extend({ id: pathParam("id", "app_01k6q2x8h4f7tbn3m9vz5cdr0e") }),
      ...jsonBody(applicationStatusSchema),
    },
    responses: {
      200: json(
        z
          .object({ id: z.string(), status: SalonApplicationStatusSchema })
          .openapi("ApplicationStatusChanged"),
        "The new status",
      ),
      400: errors[400],
      401: errors[401],
      403: salonRefused,
      404: errors[404],
      409: problemResponse("They don't take messages: move them without one"),
    },
  }),
  async (c) => {
    const { salon, scope, actor, session } = await requireActiveSalon(
      c,
      c.req.valid("param").salonId,
    );
    const param = c.req.valid("param").id;
    const id = idFrom(
      "application",
      param,
      "application",
      "List a job's applicants with GET /v1/employer/salons/{salonId}/jobs/{id}/applicants.",
    );
    const { status, notify: tell, message, closeConversation } = c.req.valid("json");
    if (message && tell === false) {
      throw new ApiError("validation_failed", {
        detail: "A message goes only with telling them",
        hint: "Send `notify: true` with `message`, or leave `message` out.",
        errors: [{ path: "message", message: "Tick Tell them to send a message" }],
      });
    }
    if (c.get("dryRun")) {
      await scope.application(id);
      return c.json({ id: param, status }, 200);
    }
    const current = await scope.application(id);
    const told = statusChangeTold({ from: current.status, to: status, notify: tell });
    const result = await scope.setApplicationStatus(id, status, actor, {
      told,
      senderId: session.user.id,
      message: message || undefined,
      closeConversation,
    });
    let present = new Set<string>();
    for (const added of result.added) {
      const delivered = await deliver(c, result.room, added);
      if (added.kind === "text") present = delivered.present;
    }
    if (told && !present.has(result.contact.userId)) {
      const label = labelFor(APPLICATION_STATUSES, status);
      notify(c, result.contact, {
        topic: "applications",
        subject: `Update on your application: ${result.job.title}`,
        title: `${salon.name} updated your application`,
        body: message
          ? `Your application for "${result.job.title}" is now: ${label}.\n\n${message}`
          : `Your application for "${result.job.title}" is now: ${label}.`,
        action: message ? "Reply" : "See your applications",
        url: appUrl(c, message ? "/inbox" : "/applications"),
      });
    }
    return c.json({ id: param, status }, 200);
  },
);

const CandidateParams = SalonParams.extend({
  userId: pathParam("userId", "usr_01k6q2x8h4f7tbn3m9vz5cdr0e"),
});
const candidateHint =
  "Open a job's applicants, or a profile shared with you, and use its `candidateId`.";
const noCandidate = () =>
  new ApiError("not_found", { detail: "No profile you can see has that ID", hint: candidateHint });

employerRoutes.openapi(
  createRoute({
    method: "get",
    path: "/v1/employer/salons/{salonId}/candidates/{userId}",
    summary: "A candidate's full profile",
    description:
      "Someone who applied to one of your jobs, or, once your salon's ABN is verified, whose profile is open to salons and not hidden from yours (D-13, S-03): their full profile, verification, endorsements, how you can contact them (`contact`) and their applications to your salon. Referees' contact details come only with an application, and only where the referee agreed.",
    tags: TAGS,
    request: { params: CandidateParams },
    responses: {
      200: json(CandidateSchema, "The candidate"),
      401: errors[401],
      403: salonRefused,
      404: problemResponse("No profile you can see has that ID"),
    },
  }),
  async (c) => {
    const { scope } = await requireActiveSalon(c, c.req.valid("param").salonId);
    const userId = idFrom("user", c.req.valid("param").userId, "candidate", candidateHint);
    const candidate = await scope.candidate(userId);
    if (!candidate) throw noCandidate();
    return c.json(candidateJson(c.env, userId, candidate), 200);
  },
);

employerRoutes.openapi(
  createRoute({
    method: "post",
    path: "/v1/employer/salons/{salonId}/candidates/{userId}/phone",
    summary: "See a candidate's mobile",
    description:
      "Their verified mobile, only if their `contact.phone` is true. A salon we haven't checked yet sees no numbers (D-62, `contact.phoneAfterCheck`: a 403). Each look is recorded and shown in your conversation with them (D-19), so they know who looked. Your salon can look at 50 numbers a day; looking at the same one again that day doesn't count. With `dry_run` the answer says a look is allowed but `phone` is empty.",
    tags: TAGS,
    request: { params: CandidateParams },
    responses: {
      200: json(
        z
          .object({ phone: z.string().openapi({ example: "+61412345678" }) })
          .openapi("CandidatePhone"),
        "Their mobile",
      ),
      401: errors[401],
      403: problemResponse(
        "Your salon can't contact job seekers now, or we haven't checked it yet (D-62): numbers show once we have",
      ),
      404: problemResponse("No profile you can see has that ID"),
      409: problemResponse("They don't share their number"),
      429: problemResponse("Today's limit reached"),
    },
  }),
  async (c) => {
    const { scope, salon, session, actor } = await requireActiveSalon(
      c,
      c.req.valid("param").salonId,
    );
    const userId = idFrom("user", c.req.valid("param").userId, "candidate", candidateHint);
    if (c.get("dryRun")) {
      // Says whether a look would be allowed. Never the number: a look is recorded and counted.
      const found = visibleOrThrow(await scope.access(userId));
      if (found.access.phoneAfterCheck) throw numberAfterCheck();
      if (!found.access.phone) {
        throw new ApiError("conflict", {
          detail: "This person doesn't share their number",
          hint: "Send them a message instead.",
        });
      }
      return c.json({ phone: "" }, 200);
    }
    const { contact, added } = await scope.viewNumber(userId, session.user.id, actor);
    // Their open conversation shows the look straight away.
    if (added) {
      await broadcast(c, roomOf(salon.id, userId), {
        type: "message",
        message: messageJson(c.env, added),
      });
    }
    return c.json({ phone: contact.phoneNumber ?? "" }, 200);
  },
);
