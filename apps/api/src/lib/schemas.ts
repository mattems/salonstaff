/**
 * Response shapes shared by the `/v1` routes, and small helpers for declaring routes. Field names
 * are camelCase, like the request schemas in `@salonstaff/shared`.
 */
import { z } from "@hono/zod-openapi";
import {
  ACCOUNT_KINDS,
  APPLICATION_STATUS_VALUES,
  AU_STATE_VALUES,
  CLAIM_OWNER_DAYS,
  CONTACT_BY_VALUES,
  EMPLOYMENT_TYPE_VALUES,
  ENDORSEMENT_RELATIONSHIP_VALUES,
  ID_CHECK_METHODS,
  JOB_ROLE_GROUP_VALUES,
  JOB_ROLE_VALUE_RE,
  MESSAGE_KINDS,
  PAY_PERIOD_VALUES,
  PROFILE_VISIBILITY_VALUES,
  RIGHT_TO_WORK_BASIS_VALUES,
  RIGHT_TO_WORK_VALUES,
  SALON_APPLICATION_STATUS_VALUES,
  SHARE_PAGE_STYLE_VALUES,
  VERIFICATION_SCORE_PARTS,
  VERIFICATION_STATUSES,
} from "@salonstaff/shared";
import { orNull, problemResponse } from "./openapi";

// ---------------------------------------------------------------------------
// Route helpers
// ---------------------------------------------------------------------------

export const json = <T extends z.ZodType>(schema: T, description: string) => ({
  description,
  content: { "application/json": { schema } },
});

export const jsonBody = <T extends z.ZodType>(schema: T) => ({
  body: { content: { "application/json": { schema } }, required: true },
});

export const formBody = <T extends z.ZodType>(schema: T) => ({
  body: { content: { "multipart/form-data": { schema } }, required: true },
});

/** A file field in a multipart form. */
export const FileField = z.instanceof(File).openapi({
  type: "string",
  format: "binary",
  description: "JPG, PNG, WebP or HEIC, 8MB at most.",
});

export const errors = {
  400: problemResponse("The request is not valid"),
  401: problemResponse("Not signed in"),
  403: problemResponse("Not allowed for this account"),
  404: problemResponse("Not found"),
  409: problemResponse("In conflict with the current state"),
};

export const pathParam = (name: string, example: string) =>
  z.string().openapi({ param: { name, in: "path" }, example });

/** The `{salonId}` in an employer route (D-11). */
export const SalonParams = z.object({
  salonId: pathParam("salonId", "sln_01k6q2x8h4f7tbn3m9vz5cdr0e"),
});

export const Deleted = z.object({ deleted: z.literal(true) }).openapi("Deleted");

export const UrlResponse = z
  .object({ url: z.string().openapi({ description: "Send the person here." }) })
  .openapi("RedirectUrl");

export const pageOf = <T extends z.ZodType>(item: T, name: string) =>
  z
    .object({
      items: z.array(item),
      page: z.number().int(),
      pageSize: z.number().int(),
      total: z.number().int(),
      pageCount: z.number().int(),
    })
    .openapi(name);

export const PageQuery = z.coerce
  .number()
  .int()
  .min(1)
  .max(500)
  .default(1)
  .openapi({ description: "1 for the first page.", example: 1 });

// ---------------------------------------------------------------------------
// Enums
// ---------------------------------------------------------------------------

export const AuStateSchema = z.enum(AU_STATE_VALUES).openapi({ example: "NSW" });
export const JobRoleSchema = z.string().regex(JOB_ROLE_VALUE_RE).openapi({
  example: "colourist",
  description: "A job role's `value`, from GET /v1/site/job-roles (D-72).",
});
export const EmploymentTypeSchema = z.enum(EMPLOYMENT_TYPE_VALUES);
export const PayPeriodSchema = z.enum(PAY_PERIOD_VALUES);
export const ApplicationStatusSchema = z.enum(APPLICATION_STATUS_VALUES);
/** What a salon sees and sets: all but `withdrawn` (D-27). */
export const SalonApplicationStatusSchema = z.enum(SALON_APPLICATION_STATUS_VALUES);
export const CheckStatusSchema = z.enum(VERIFICATION_STATUSES);
export const RightToWorkBasisSchema = z.enum(RIGHT_TO_WORK_BASIS_VALUES);
export const Timestamp = z
  .string()
  .openapi({ format: "date-time", example: "2026-11-25T03:00:00.000Z" });

// ---------------------------------------------------------------------------
// People
// ---------------------------------------------------------------------------

export const VerificationSchema = z
  .object({
    identity: CheckStatusSchema,
    rightToWork: CheckStatusSchema,
    qualification: CheckStatusSchema,
    level: z.number().int().min(0).max(2).openapi({
      description: "0 not verified, 1 ID verified, 2 work-ready (ID and right to work).",
    }),
    references: z
      .object({
        identity: z.string().optional(),
        rightToWork: z.string().optional(),
        qualification: z.string().optional(),
      })
      .openapi({
        description:
          "Verification IDs of passed checks (`SSV-7K3M-9QXA`). Only these are kept, never documents.",
      }),
    nameMatched: z
      .boolean()
      .nullable()
      .openapi({ description: "Whether the name on the ID matched the profile when checked." }),
    identityVerifiedAt: Timestamp.nullable(),
    qualificationTitle: z.string().nullable(),
    rightToWorkBasis: RightToWorkBasisSchema.nullable().openapi({
      description: "Once right to work is verified: the basis staff checked.",
    }),
    rightToWorkCheckedVia: z.string().nullable().openapi({
      example: "VEVO",
      description: "Once right to work is verified: how (`VEVO` for a visa, else `ID document`).",
    }),
    mobile: z.boolean().openapi({ description: "The account has a verified mobile." }),
    email: z.boolean().openapi({ description: "The account has a verified email." }),
    score: z
      .number()
      .int()
      .min(0)
      .max(100)
      .openapi({
        example: 65,
        description: `Verification score out of 100 (D-41). ${VERIFICATION_SCORE_PARTS}; only checks passed count. Separate from \`level\` (the badge).`,
      }),
  })
  .openapi("Verification");

export const SeekerProfileSchema = z
  .object({
    firstName: z.string(),
    lastName: z.string(),
    headline: z.string().nullable(),
    about: z.string().nullable(),
    suburb: z.string(),
    state: AuStateSchema,
    postcode: z.string(),
    roles: z.array(JobRoleSchema),
    yearsExperience: z.number().int(),
    instagram: z.string().nullable(),
    tiktok: z.string().nullable(),
    rightToWork: z.enum(RIGHT_TO_WORK_VALUES),
    openToWork: z.boolean(),
    photoUrl: z.string().nullable(),
    specialties: z.array(z.string()),
    brands: z.array(z.string()),
    availableDays: z.array(z.string()),
    employmentTypes: z.array(EmploymentTypeSchema),
    availableFrom: z.string().nullable(),
    travelKm: z.number().int().nullable(),
    payMin: z
      .number()
      .nullable()
      .openapi({ description: "The least they'd take, per `payPeriod`. Null: not saying." }),
    payPeriod: PayPeriodSchema,
    updatedAt: z.string().datetime().openapi({
      description:
        "When the profile was last changed (any part of it) or its owner said it's still current (D-24).",
      example: "2026-11-25T03:00:00.000Z",
    }),
  })
  .openapi("SeekerProfile");

export const ExperienceSchema = z
  .object({
    id: z.string().openapi({ example: "exp_01k6q2x8h4f7tbn3m9vz5cdr0e" }),
    salonName: z.string(),
    title: z.string(),
    location: z.string().nullable(),
    startMonth: z.string().openapi({ example: "2022-03" }),
    endMonth: z.string().nullable(),
    description: z.string().nullable(),
  })
  .openapi("Experience");

export const EducationSchema = z
  .object({
    id: z.string().openapi({ example: "edu_01k6q2x8h4f7tbn3m9vz5cdr0e" }),
    qualification: z.string(),
    institution: z.string().nullable(),
    year: z.number().int().nullable(),
    verification: z
      .object({
        status: CheckStatusSchema,
        reference: z.string().nullable().openapi({
          description: "The verification ID (`SSV-…`) once passed. Not on share pages.",
        }),
      })
      .nullable()
      .openapi({
        description:
          "The qualification check for this entry (POST /v1/me/checks/qualification with its `id`). Null if none was sent.",
      }),
  })
  .openapi("Education");

export const PortfolioItemSchema = z
  .object({
    id: z.string().openapi({ example: "pfi_01k6q2x8h4f7tbn3m9vz5cdr0e" }),
    imageUrl: z.string(),
    caption: z.string().nullable(),
  })
  .openapi("PortfolioItem");

export const EndorsementRelationshipSchema = z.enum(ENDORSEMENT_RELATIONSHIP_VALUES);

export const EndorsementSchema = z
  .object({
    id: z.string().openapi({ example: "end_01k6q2x8h4f7tbn3m9vz5cdr0e" }),
    refereeName: z.string(),
    refereeTitle: z.string().nullable().openapi({ example: "Salon owner" }),
    salonName: z.string().nullable().openapi({ description: "Where they worked together." }),
    relationship: EndorsementRelationshipSchema.nullable(),
    body: z.string(),
    writtenAt: Timestamp,
    onSalonStaff: z
      .object({
        name: z.string(),
        path: z.string().nullable().openapi({
          description: "The salon's page, or null when it's unlisted (D-38): show its name alone.",
        }),
      })
      .nullable()
      .openapi({
        description:
          "The salon whose team the referee is on here, when they wrote it. Their email address proved it.",
      }),
    contact: z.object({ email: z.string(), phone: z.string().nullable() }).nullable().openapi({
      description:
        "How to reach the referee: only for a salon the person applied to, and only if the referee agreed.",
    }),
  })
  .openapi("Endorsement");

export const FullProfileSchema = z
  .object({
    profile: SeekerProfileSchema,
    experience: z.array(ExperienceSchema),
    education: z.array(EducationSchema),
    portfolio: z.array(PortfolioItemSchema),
    endorsements: z.array(EndorsementSchema),
    verification: VerificationSchema,
  })
  .openapi("FullProfile");

export const ProfileVisibilitySchema = z.enum(PROFILE_VISIBILITY_VALUES).openapi({
  description:
    "`public`: salons can find you and your share link works. `salons`: salons can find you. `hidden`: only salons you apply to.",
});
export const ContactBySchema = z.enum(CONTACT_BY_VALUES);
export const SharePageStyleSchema = z.enum(SHARE_PAGE_STYLE_VALUES).openapi({
  description:
    "How the share page looks (D-60): `editorial` (centred, like a magazine profile), `card` (details in a card beside the work) or `lookbook` (the work up front, then a résumé).",
});

export const ProfileSettingsSchema = z
  .object({
    visibility: ProfileVisibilitySchema,
    contactBy: ContactBySchema,
    shareStyle: SharePageStyleSchema,
    shareCode: z.string().nullable().openapi({ example: "k7x2m9qd4h" }),
    sharePath: z.string().nullable().openapi({
      example: "/p/k7x2m9qd4h",
      description: "Your share page on the website. Null unless your profile is public.",
    }),
  })
  .openapi("ProfileSettings");

export const MyProfileSchema = FullProfileSchema.extend({
  settings: ProfileSettingsSchema,
}).openapi("MyProfile");

export const OwnSalonSummarySchema = z
  .object({
    id: z.string().openapi({ example: "sln_01k6q2x8h4f7tbn3m9vz5cdr0e" }),
    name: z.string(),
    path: z.string(),
    status: z.enum(["active", "suspended", "removed"]),
    role: z.enum(["owner", "manager"]).openapi({ description: "Your role on the salon's team." }),
    onAccountDeletion: z.enum(["deleted", "unclaimed", "kept"]).openapi({
      description:
        "What happens to this salon if you delete your account (DELETE /v1/me). `deleted`: you made it and are its only owner, so it goes with its jobs. `unclaimed`: a directory listing you claimed and are the only owner of, which goes back to being unclaimed. `kept`: it has another owner, or you're a manager.",
    }),
  })
  .openapi("OwnSalonSummary");

/** The site-wide switches (D-29) the website and app follow. */
export const FeaturesSchema = z
  .object({
    idCheck: z.boolean().openapi({
      description:
        "Whether the optional ID check is offered. When false, don't show it or ask for it.",
    }),
    idCheckMethod: z.enum(ID_CHECK_METHODS).openapi({
      description:
        "How the ID check is done while it's offered (D-80): `manual`, a photo of the ID and a selfie holding it, sent with POST /v1/me/checks/identity/photos for staff to check; or `vericheck`, Vericheck's capture screens (POST /v1/me/checks/identity, D-25).",
    }),
    freeListings: z.boolean().openapi({
      description:
        "Whether every salon publishes jobs free right now (D-32). When false, a job needs a listing credit.",
    }),
    listingPriceCents: z.number().int().openapi({
      description:
        "What a job listing costs, in Australian cents with GST included (D-65), once listings aren't free.",
      example: 4900,
    }),
    featuredPriceCents: z.number().int().openapi({
      description:
        "What featuring a live job costs, in Australian cents with GST included (D-65). Paid even while listings are free.",
      example: 2900,
    }),
  })
  .openapi("Features");

export const JobRoleInfoSchema = z
  .object({
    value: z.string().openapi({
      example: "stylist",
      description: "What jobs and profiles store (`role`, `roles`). Never changes.",
    }),
    label: z.string().openapi({ example: "Hairdresser / Stylist" }),
    slug: z.string().openapi({
      example: "hairdresser",
      description: "The role's listing page: /jobs/{slug}. Can change; old ones redirect.",
    }),
    group: z.enum(JOB_ROLE_GROUP_VALUES).openapi({ description: "The heading it goes under." }),
    popular: z.boolean().openapi({
      description: "One of the roles most people look for: show it first, or on its own.",
    }),
    retired: z.boolean().openapi({
      description:
        "No longer offered: leave it out of pickers and filters, except where a job or profile already has it. Its label still names it.",
    }),
  })
  .openapi("JobRoleInfo");

export const JobRolesSchema = z
  .object({
    roles: z.array(JobRoleInfoSchema).openapi({
      description: "Every job role, retired ones too, in the order to show them.",
    }),
  })
  .openapi("JobRoles");

const PendingClaimSchema = z
  .object({
    id: z.string().openapi({ example: "clm_01k6q2x8h4f7tbn3m9vz5cdr0e" }),
    status: z.enum(["pending_email", "pending_owners", "pending_review"]).openapi({
      description:
        "`pending_owners`: the salon's owners are asked to say yes (D-62). `pending_review`: Salon Staff are checking it.",
    }),
    salon: z.object({ id: z.string(), name: z.string() }),
    createdAt: z.string(),
  })
  .openapi("PendingClaim");

export const MeSchema = z
  .object({
    id: z.string().openapi({ example: "usr_01k6q2x8h4f7tbn3m9vz5cdr0e" }),
    kind: z.enum(ACCOUNT_KINDS).openapi({
      description:
        "A job seeker's account or a salon's (D-61), fixed when it's made. A job seeker's signs in with a code to their mobile and has a profile, applications and conversations with salons; a salon's signs in with an email code, Google or Apple and runs its salons (`salons`). Someone who is both has two accounts.",
    }),
    name: z.string(),
    email: z
      .string()
      .nullable()
      .openapi({ description: "Null for an account made with a mobile number and no email yet." }),
    phoneNumber: z.string().nullable().openapi({
      description:
        "A job seeker's verified mobile: how they sign in. Null after \"Lost your number?\" until they add one, and always for a salon's account.",
    }),
    contactPhone: z.string().nullable().openapi({
      description:
        "A salon account's phone (D-61), as typed: optional, unverified and never a way in. Always null for a job seeker, who has `phoneNumber`.",
    }),
    photoUrl: z.string().nullable().openapi({
      description:
        "Your picture (D-31): your job seeker profile's photo if you have a profile, otherwise your account's. Null: show your initials. Set it with POST /v1/me/photo.",
    }),
    createdAt: Timestamp,
    profile: orNull(SeekerProfileSchema),
    verification: VerificationSchema,
    salons: z.array(OwnSalonSummarySchema).openapi({
      description: "The salons you're on the team of, in the order you joined them.",
    }),
    unreadMessages: z.number().int().openapi({
      description:
        "What you haven't seen in your inbox: salons' messages on your applications (GET /v1/me/conversations), and their messages and number views (GET /v1/me/profile/contacts).",
    }),
    applicationUpdates: z.number().int().openapi({
      description:
        "Your applications a salon has moved on (opened, shortlisted, interview, hired or not progressing) since you last opened them (POST /v1/me/applications/seen). For a badge (D-43).",
    }),
    pendingClaims: z.array(PendingClaimSchema).openapi({
      description:
        "A salon account's claims still waiting for the code (`pending_email`) or for staff (`pending_review`), newest first (D-22, D-61): an account with one isn't simply new. See each with GET /v1/salons/{id}/claims/mine. Always empty for a job seeker's account.",
    }),
    features: FeaturesSchema,
    jobRoles: z.array(JobRoleInfoSchema).openapi({
      description:
        "The job roles (D-72), as GET /v1/site/job-roles gives them: for pickers and labels. They change without an app release.",
    }),
  })
  .openapi("Me");

// ---------------------------------------------------------------------------
// Jobs
// ---------------------------------------------------------------------------

export const SalonSummarySchema = z
  .object({
    id: z.string().openapi({ example: "sln_01k6q2x8h4f7tbn3m9vz5cdr0e" }),
    name: z.string(),
    path: z
      .string()
      .openapi({ example: "/salons/new-south-wales/surry-hills/willow-and-ash-hair" }),
    suburb: z.string(),
    state: AuStateSchema,
    logoUrl: z.string().nullable(),
    heroUrl: z.string().nullable().openapi({
      description: "The salon's cover: the wide picture across the top of its page.",
    }),
    verified: z.boolean().openapi({
      description:
        'Checked by Salon Staff (D-62): whoever runs it proved it with a code to its listing\'s own details, or we checked. Shown as "Verified business".',
    }),
    claimed: z.boolean(),
    listed: z.boolean().openapi({
      description:
        "Whether the salon has a page of its own (D-38). When false, `path` isn't found: show its name without a link. Its jobs still show.",
    }),
  })
  .openapi("SalonSummary");

export const JobSummarySchema = z
  .object({
    id: z.string().openapi({ example: "job_01k6q2x8h4f7tbn3m9vz5cdr0e" }),
    slug: z.string(),
    path: z.string().openapi({
      example: "/jobs/new-south-wales/surry-hills/senior-colourist-willow-and-ash-hair",
    }),
    title: z.string(),
    role: JobRoleSchema,
    employmentType: EmploymentTypeSchema,
    payMin: z.number().nullable(),
    payMax: z.number().nullable(),
    payPeriod: PayPeriodSchema,
    pay: z.string().nullable().openapi({
      example: "$38–$45 per hour",
      description: "Null when there's no pay, or the salon hides it (D-33).",
    }),
    suburb: z.string(),
    suburbSlug: z.string(),
    state: AuStateSchema,
    postcode: z.string(),
    featured: z.boolean(),
    closed: z
      .boolean()
      .openapi({ description: "Closed or expired: the ad stays up, marked closed." }),
    publishedAt: Timestamp.nullable(),
    expiresAt: Timestamp.nullable(),
    salon: SalonSummarySchema,
    applied: z.boolean().openapi({
      description:
        "You've applied for it and not withdrawn. Always false when signed out, and on a salon's own view of its jobs.",
    }),
    saved: z.boolean().openapi({
      description: "It's in your saved jobs. Always false when signed out.",
    }),
  })
  .openapi("JobSummary");

const RICH_TEXT =
  "Formatted text (D-54): `**bold**`, `*italic*`, lines starting `- ` (bullets) or `1. ` (numbered), a blank line between paragraphs, and `\\` before a character to keep it as written. Nothing else: no links or HTML. Show it with `parseRichText` from `packages/shared`, or as it is.";

export const JobDetailSchema = JobSummarySchema.extend({
  description: z.string().openapi({ description: RICH_TEXT }),
  requirements: z.string().nullable().openapi({ description: RICH_TEXT }),
  requireQualification: z.boolean(),
  minYearsExperience: z.number().int().nullable().openapi({
    example: 2,
    description:
      "The least experience the salon wants, in years. Null when it asks for none, or hides it (D-35).",
  }),
  showSalonLink: z.boolean().openapi({
    description:
      "Link the salon's name to its page (`salon.path`). The salon chooses, per job (D-34); always false when the salon is unlisted (D-38).",
  }),
}).openapi("JobDetail");

export const ApplyBlockerSchema = z.enum([
  "login",
  "salon_account",
  "applied",
  "salon_blocked",
  "profile",
  "mobile",
  "qualification",
  "closed",
]);

export const ViewerSchema = z
  .object({
    applied: z.boolean(),
    applicationId: z.string().nullable().openapi({
      example: "app_01k6q2x8h4f7tbn3m9vz5cdr0e",
      description:
        "Your application for this job, when you've applied and not withdrawn: open it with GET /v1/me/applications/{id}.",
    }),
    saved: z.boolean(),
    canApply: z.boolean(),
    blocker: ApplyBlockerSchema.nullable().openapi({
      description: "Why you can't apply, so the right next step can be shown.",
    }),
    reason: z.string().nullable(),
  })
  .openapi("JobViewer");

export const JobPageSchema = pageOf(JobSummarySchema, "JobList");

/** A job in search results: how far away it is, when the search was near a point. */
export const JobResultSchema = JobSummarySchema.extend({
  distanceKm: z.number().nullable().openapi({
    description: "Kilometres from the point searched near (between suburb centres), or null.",
  }),
}).openapi("JobResult");

export const BreadcrumbSchema = z
  .object({ name: z.string(), path: z.string() })
  .openapi("Breadcrumb");

export const RedirectSchema = z
  .object({
    kind: z.literal("redirect"),
    redirect: z.string().openapi({ description: "Answer with a 301 to this path." }),
  })
  .openapi("PathRedirect");

// ---------------------------------------------------------------------------
// Applications
// ---------------------------------------------------------------------------

export const MyApplicationSchema = z
  .object({
    id: z.string().openapi({ example: "app_01k6q2x8h4f7tbn3m9vz5cdr0e" }),
    status: ApplicationStatusSchema,
    statusChangedAt: Timestamp.nullable().openapi({
      description:
        "When the salon last moved it on (opened it, shortlisted, interview, hired or not progressing). Null while they haven't.",
    }),
    coverNote: z.string().nullable(),
    createdAt: Timestamp,
    job: JobSummarySchema,
    unreadMessages: z
      .number()
      .int()
      .openapi({ description: "The salon's messages on it you haven't read (D-17)." }),
  })
  .openapi("MyApplication");

/** How a job seeker's search is going, for their profile page (D-43). */
export const MyActivitySchema = z
  .object({
    activeApplications: z.number().int().openapi({
      description:
        "Applications still in play (D-50): shortlisted or at interview, or waiting on the salon while the job is live.",
    }),
    awaitingReply: z.number().int().openapi({
      description:
        "Conversations where the salon wrote last and you can reply (D-50). Not salons you blocked or that are suspended.",
    }),
    applications: z.number().int().openapi({
      description:
        "Applications you've sent and not withdrawn. The app no longer shows it (D-50); kept for older versions.",
    }),
    seenBySalons: z.number().int().openapi({
      description:
        "Of those, the ones a salon has opened or moved on. The app no longer shows it (D-50); kept for older versions.",
    }),
    profileViews: z.number().int().openapi({
      description: "Times salons opened your profile in the last 30 days, once a day per salon.",
    }),
    linkVisitors: z.number().int().openapi({
      description:
        "Different people who opened your share link in the last 30 days (D-49). Not you, link previews or crawlers.",
    }),
  })
  .openapi("MyActivity");

/** One message in the conversation on an application (D-17). */
export const MessageSchema = z
  .object({
    id: z.string().openapi({ example: "msg_01k6q2x8h4f7tbn3m9vz5cdr0e" }),
    from: z
      .enum(["salon", "seeker"])
      .openapi({ description: "The salon's team, or the job seeker." }),
    kind: z.enum(MESSAGE_KINDS).openapi({
      description:
        "`text`, or a note (D-51): `number_viewed` (the salon looked at the job seeker's number, no body), `status_changed` (an application moved from `fromStatus` to `toStatus`; the job seeker sees it only if they were told), `withdrawn` (the job seeker withdrew the application in `about`), `closed` or `reopened` (the salon closed the conversation, or it was reopened). Notes have a plain `body` for apps that don't know them.",
    }),
    fromStatus: ApplicationStatusSchema.nullable().openapi({
      description: "For `status_changed`: where the application was.",
    }),
    toStatus: ApplicationStatusSchema.nullable().openapi({
      description: "For `status_changed`: where it is now.",
    }),
    teamOnly: z.boolean().openapi({
      description:
        "Only the salon's team sees it: a status change the job seeker wasn't told about. Always false for the job seeker.",
    }),
    senderName: z
      .string()
      .nullable()
      .openapi({ description: "The writer's first name; null once their account is gone." }),
    senderPhotoUrl: z.string().nullable().openapi({
      description:
        "The writer's picture (D-31): a job seeker's profile photo, or a team member's own. Null: show their initials.",
    }),
    body: z.string(),
    about: z
      .object({ applicationId: z.string(), jobTitle: z.string() })
      .nullable()
      .openapi({ description: "The application it's about, if any." }),
    createdAt: Timestamp,
  })
  .openapi("Message");

const SendStateSchema = {
  canSend: z.boolean().openapi({ description: "Whether you can write in it now." }),
  sendHint: z.string().nullable().openapi({
    description:
      "Why not, when you can't (the salon hasn't written yet, they don't take messages).",
  }),
};

export const ConversationApplicationSchema = z
  .object({
    id: z.string().openapi({ example: "app_01k6q2x8h4f7tbn3m9vz5cdr0e" }),
    jobId: z.string(),
    jobTitle: z.string(),
    status: ApplicationStatusSchema,
    coverNote: z.string().nullable().openapi({ description: "What they wrote when applying." }),
    createdAt: Timestamp,
  })
  .openapi("ConversationApplication");

export const MyConversationSchema = z
  .object({
    id: z.string().openapi({ example: "cnv_01k6q2x8h4f7tbn3m9vz5cdr0e" }),
    salon: SalonSummarySchema,
    lastMessage: orNull(MessageSchema),
    lastMessageAt: Timestamp,
    unreadMessages: z
      .number()
      .int()
      .openapi({ description: "The salon's messages you haven't read." }),
    hidden: z.boolean().openapi({ description: "You hid your profile from this salon (D-13)." }),
    blocked: z.boolean().openapi({
      description:
        "You blocked this salon (D-28): it can't message you or see your number, and you can't write to it.",
    }),
    awaitingReply: z.boolean().openapi({
      description:
        "The salon wrote last and you can reply (D-50): counted in `awaitingReply` on GET /v1/me/activity. Read or not.",
    }),
    closed: z.boolean().openapi({
      description:
        "The salon closed it (D-51): you can't write until it's reopened, which applying for another of its jobs does.",
    }),
  })
  .openapi("MyConversation");

export const MyConversationThreadSchema = MyConversationSchema.extend({
  applications: z
    .array(ConversationApplicationSchema)
    .openapi({ description: "Your applications to this salon, newest first." }),
  messages: z.array(MessageSchema),
  ...SendStateSchema,
}).openapi("MyConversationThread");

export const MyApplicationDetailSchema = MyApplicationSchema.extend({
  conversationId: z.string().nullable().openapi({
    description:
      "Your conversation with this salon (GET /v1/me/conversations/{id}), once they've written. `unreadMessages` counts its messages you haven't read.",
  }),
}).openapi("MyApplicationDetail");

// ---------------------------------------------------------------------------
// Salons (owner's view)
// ---------------------------------------------------------------------------

export const EntitlementSchema = z
  .object({
    ok: z.boolean().openapi({ description: "Whether a job can be published right now." }),
    via: z.enum(["free", "free_period", "credit"]).nullable().openapi({
      description:
        "`free`: every salon publishes free for now. `free_period`: a free period we gave your business (`freeUntil`). `credit`: one of your business's listings is used.",
    }),
    reason: z.enum(["suspended", "needs_listing"]).nullable(),
  })
  .openapi("Entitlement");

export const MySalonSchema = z
  .object({
    id: z.string().openapi({ example: "sln_01k6q2x8h4f7tbn3m9vz5cdr0e" }),
    name: z.string(),
    slug: z.string(),
    path: z.string(),
    abn: z.string().nullable(),
    abnStatus: CheckStatusSchema,
    abnEntityName: z.string().nullable(),
    contactName: z.string().nullable(),
    phone: z.string().nullable(),
    email: z.string().nullable(),
    website: z.string().nullable(),
    instagram: z.string().nullable(),
    tiktok: z.string().nullable(),
    address: z.string().nullable(),
    suburb: z.string(),
    state: AuStateSchema,
    postcode: z.string(),
    about: z.string().nullable(),
    logoUrl: z.string().nullable(),
    heroUrl: z.string().nullable().openapi({
      description: "The wide picture across the top of the salon's page.",
    }),
    status: z.enum(["active", "suspended", "removed"]),
    statusReason: z.string().nullable(),
    listed: z.boolean().openapi({
      description:
        "Whether the salon has a page in the directory (D-38). Owners turn it off with PATCH; its jobs still show, with its name and no link.",
    }),
    checked: z.boolean().openapi({
      description:
        "We've checked that you run the salon (D-62): claimed by a code to its listing's own details, or checked by Salon Staff, usually within a working day of its first job. Until then its jobs go live, but you can't see applicants' numbers or contact people who haven't applied.",
    }),
    source: z.enum(["owner", "directory"]),
    freeUntil: Timestamp.nullable().openapi({
      description: "The end of a free period we gave your business (D-76).",
    }),
    listingCredits: z.number().int().openapi({
      description: "Your business's listings left, for any of its salons' jobs (D-76).",
    }),
    claimedAt: Timestamp.nullable(),
    createdAt: Timestamp,
    entitlement: EntitlementSchema,
    business: z.object({ id: z.string(), name: z.string() }).nullable().openapi({
      description:
        "The business it belongs to (D-76): an account can be on several. Null only in a dry run's preview.",
    }),
    role: z.enum(["owner", "manager"]).openapi({
      description:
        "Your role in its business (D-76). Managers handle jobs and applicants; owners also change the salons' details, the team and billing.",
    }),
    canPay: z.boolean().openapi({
      description:
        "You can pay with the business's card (D-76): an owner, or a manager an owner let pay. Otherwise you ask an owner to (`POST …/jobs/{id}/payment-requests`).",
    }),
  })
  .openapi("MySalon");

export const SalonRoleSchema = z.enum(["owner", "manager"]).openapi("SalonRole");

const SalonIdsField = z
  .array(z.string())
  .nullable()
  .openapi({
    description:
      "The salons they reach (D-76). Null: every salon of the business, including ones added later. Always null for an owner.",
    example: ["sln_01k6q2x8h4f7tbn3m9vz5cdr0e"],
  });

const CanPayField = z.boolean().openapi({
  description: "They can pay with the business's card. Always true for an owner.",
});

export const TeamMemberSchema = z
  .object({
    userId: z.string().openapi({ example: "usr_01k6q2x8h4f7tbn3m9vz5cdr0e" }),
    name: z.string(),
    email: z.string().nullable(),
    photoUrl: z
      .string()
      .nullable()
      .openapi({ description: "Their picture (D-31), or null: show their initials." }),
    role: SalonRoleSchema,
    salonIds: SalonIdsField,
    canPay: CanPayField,
    joinedAt: Timestamp,
    you: z.boolean(),
  })
  .openapi("TeamMember");

export const TeamInviteSchema = z
  .object({
    id: z.string().openapi({ example: "inv_01k6q2x8h4f7tbn3m9vz5cdr0e" }),
    email: z.string(),
    role: SalonRoleSchema,
    salonIds: SalonIdsField,
    canPay: CanPayField,
    expiresAt: Timestamp,
    createdAt: Timestamp,
  })
  .openapi("TeamInvite");

export const OwnerClaimSchema = z
  .object({
    id: z.string().openapi({ example: "clm_01k6q2x8h4f7tbn3m9vz5cdr0e" }),
    name: z.string().openapi({ description: "Who asked, by the name the business is told." }),
    email: z.string().nullable(),
    phone: z.string().openapi({ description: "The phone they gave, as typed (unverified)." }),
    salon: z
      .object({ id: z.string(), name: z.string() })
      .openapi({ description: "The salon they claimed." }),
    createdAt: Timestamp,
  })
  .openapi("OwnerClaim");

export const TeamSchema = z
  .object({
    members: z.array(TeamMemberSchema).openapi({ description: "Owners first." }),
    invites: z.array(TeamInviteSchema).openapi({ description: "Sent and not yet accepted." }),
    claims: z.array(OwnerClaimSchema).openapi({
      description: `People asking to be owners (D-62), for an owner to approve or decline with POST /v1/employer/businesses/{businessId}/team/claims/{claimId}/approve or /decline. Approved, they own the whole business (D-76). After ${CLAIM_OWNER_DAYS} days with no answer, Salon Staff decide. Empty for managers.`,
    }),
  })
  .openapi("Team");

export const PaymentRequestSchema = z
  .object({
    id: z.string().openapi({ example: "prq_01k6q2x8h4f7tbn3m9vz5cdr0e" }),
    kind: z.enum(["single_listing", "featured"]).openapi({
      description: "`single_listing`: a listing to publish the job. `featured`: featuring it.",
    }),
    status: z.enum(["pending", "paid", "declined", "withdrawn"]),
    note: z.string().nullable().openapi({ description: "Why an owner declined, if they said." }),
    job: z.object({ id: z.string(), title: z.string() }),
    salon: z.object({ id: z.string(), name: z.string() }),
    requestedBy: z
      .object({ userId: z.string(), name: z.string() })
      .nullable()
      .openapi({ description: "Who asked. Null if their account is gone." }),
    createdAt: Timestamp,
    decidedAt: Timestamp.nullable(),
  })
  .openapi("PaymentRequest");

export const BusinessSchema = z
  .object({
    id: z.string().openapi({ example: "biz_01k6q2x8h4f7tbn3m9vz5cdr0e" }),
    name: z.string().openapi({ description: "What invoices and invites are made out to." }),
    role: SalonRoleSchema.openapi({ description: "Your role in it." }),
    canPay: CanPayField.openapi({ description: "You can pay with its card." }),
    salonIds: SalonIdsField.openapi({
      description: "The salons you reach. Null: every one of them.",
    }),
    salons: z.number().int().openapi({ description: "How many salons it has." }),
    listingCredits: z.number().int().openapi({
      description: "Listings left, for any of its salons' jobs.",
    }),
    freeUntil: Timestamp.nullable().openapi({
      description: "The end of a free period we gave it.",
    }),
    waitingRequests: z.number().int().openapi({
      description:
        "Requests to pay waiting for an owner: all of them for someone who can pay, else your own.",
    }),
  })
  .openapi("Business");

export const SalonJobSchema = JobDetailSchema.extend({
  showOtherJobs: z.boolean().openapi({
    description: "The ad lists the salon's other live jobs (`otherJobs` on the ad, D-34).",
  }),
  hidePay: z.boolean().openapi({
    description:
      "Job seekers don't see the pay (D-33). The salon still does: `pay`, `payMin` and `payMax` are always filled in here.",
  }),
  hideMinYearsExperience: z.boolean().openapi({
    description:
      "Job seekers don't see the minimum experience (D-35). The salon still does: `minYearsExperience` is always filled in here.",
  }),
  status: z
    .enum(["draft", "published", "expired", "closed"])
    .openapi({ description: "`expired`: published, but its 30 days are up." }),
  paidVia: z.string().nullable(),
  removedReason: z.string().nullable().openapi({
    description:
      "Set when Salon Staff took the job down (security audit T-02): it has no public page and can't be published again.",
  }),
  applicants: z.number().int(),
  newApplicants: z.number().int(),
  notifyUserIds: z.array(z.string()).nullable().openapi({
    description:
      "Who on the team is emailed about new applications. Null: everyone, including people who join later.",
  }),
  paymentRequests: z.array(PaymentRequestSchema).openapi({
    description:
      "Requests to pay for this job waiting for an owner (D-76): a listing to publish it, or featuring it.",
  }),
  createdAt: Timestamp,
  updatedAt: Timestamp,
}).openapi("SalonJob");

export const CandidateSummarySchema = z
  .object({
    id: z.string().openapi({ example: "usr_01k6q2x8h4f7tbn3m9vz5cdr0e" }),
    firstName: z.string(),
    lastName: z.string(),
    headline: z.string().nullable(),
    photoUrl: z.string().nullable(),
    suburb: z.string(),
    state: AuStateSchema,
    roles: z.array(JobRoleSchema),
    yearsExperience: z.number().int(),
    rightToWork: z.enum(RIGHT_TO_WORK_VALUES),
  })
  .openapi("CandidateSummary");

export const ApplicantSchema = z
  .object({
    id: z.string().openapi({ example: "app_01k6q2x8h4f7tbn3m9vz5cdr0e" }),
    status: ApplicationStatusSchema,
    isNew: z.boolean().openapi({ description: "Not seen before this request." }),
    coverNote: z.string().nullable(),
    createdAt: Timestamp,
    candidateId: z.string(),
    candidate: orNull(CandidateSummarySchema),
    verification: VerificationSchema,
  })
  .openapi("Applicant");

/** Which of your salons something belongs to, in lists across all of them (D-20). */
export const SalonRefSchema = z
  .object({
    id: z.string().openapi({ example: "sln_01k6q2x8h4f7tbn3m9vz5cdr0e" }),
    name: z.string(),
  })
  .openapi("SalonRef");

/** An applicant as the salon's team sees them in its list, with the job and the conversation. */
export const SalonApplicantSchema = ApplicantSchema.extend({
  salon: SalonRefSchema,
  job: z.object({
    id: z.string(),
    title: z.string(),
    path: z.string(),
    status: z.enum(["draft", "published", "closed"]),
  }),
  unreadMessages: z
    .number()
    .int()
    .openapi({ description: "Their messages your team hasn't read (D-17)." }),
  lastMessageAt: Timestamp.nullable(),
}).openapi("SalonApplicant");

export const SalonApplicantsSchema = z
  .object({
    items: z.array(SalonApplicantSchema),
    counts: z
      .record(SalonApplicationStatusSchema, z.number().int())
      .openapi({ description: "How many of each status match the other filters." }),
    total: z.number().int().openapi({ description: "How many match, whatever their status." }),
    needsAction: z.number().int().openapi({
      description:
        "How many of them are waiting on you (new or viewed, or with unread replies), whatever their status.",
    }),
    truncated: z
      .boolean()
      .openapi({ description: "More match than were returned: narrow the filters." }),
  })
  .openapi("SalonApplicants");

export const SalonConversationSummarySchema = z
  .object({
    salon: SalonRefSchema,
    candidateId: z.string().openapi({ example: "usr_01k6q2x8h4f7tbn3m9vz5cdr0e" }),
    name: z.string(),
    jobTitle: z.string().nullable().openapi({
      description:
        "The job of their newest application to your salon, which the conversation is about; null if they haven't applied.",
    }),
    photoUrl: z
      .string()
      .nullable()
      .openapi({ description: "Their profile photo, or null: show their initials (D-31)." }),
    lastMessage: orNull(MessageSchema),
    lastMessageAt: Timestamp,
    unreadMessages: z
      .number()
      .int()
      .openapi({ description: "Their messages your team hasn't read." }),
    closed: z.boolean().openapi({
      description: "Your team closed it (D-51): they can't write until it's reopened.",
    }),
  })
  .openapi("SalonConversationSummary");

export const CatchUpSchema = z
  .object({
    id: z.string().openapi({ example: "cup_01k6q2x8h4f7tbn3m9vz5cdr0e" }),
    summary: z.string().openapi({
      description: "Where things stand, in a sentence or two.",
      example: "Jess is keen on the senior colourist role and is coming in for a trial.",
    }),
    points: z.array(z.string()).openapi({
      description:
        "Up to 5 short points: what's agreed, what's still open, who's waiting on whom, the next step.",
      example: [
        "Trial agreed for Saturday at 10am.",
        "Jess asked about weekend hours: not answered yet.",
      ],
    }),
    messagesSummarised: z.number().int().openapi({
      description:
        "How many messages it covers: show it after that many messages in `messages` (oldest first).",
    }),
    askedBy: z
      .string()
      .nullable()
      .openapi({ description: "The name of who asked for it; null once their account is gone." }),
    hidden: z.boolean().openapi({
      description: "You folded it away: show it as one line. Only for you; the team still sees it.",
    }),
    createdAt: z.string().openapi({ format: "date-time" }),
  })
  .openapi("CatchUp", {
    description:
      "A catch-up of the conversation written with AI (D-30). The salon's team sees it in the thread; the job seeker never does.",
  });

export const ContactOptionsSchema = z
  .object({
    message: z.boolean().openapi({
      description:
        "You can write to them in your conversation (POST …/candidates/{userId}/messages, D-19).",
    }),
    phone: z
      .boolean()
      .openapi({ description: "You can see their mobile (POST …/candidates/{userId}/phone)." }),
    phoneAfterCheck: z.boolean().openapi({
      description:
        "They share their number, but your salon isn't checked yet (D-62): it shows once we've checked it. Say so where Show number would be.",
    }),
    blocked: z.boolean().openapi({
      description:
        "Your salon blocked them (D-81): nobody writes until you unblock them (DELETE …/blocked-candidates/{userId}).",
    }),
  })
  .openapi("ContactOptions");

export const CandidateConversationSchema = z
  .object({
    candidateId: z.string().openapi({ example: "usr_01k6q2x8h4f7tbn3m9vz5cdr0e" }),
    name: z.string(),
    photoUrl: z
      .string()
      .nullable()
      .openapi({ description: "Their profile photo, or null: show their initials (D-31)." }),
    candidate: orNull(CandidateSummarySchema).openapi({
      description:
        "Who they are, as your applicants list shows them, while you may see their profile; null once you can't (they withdrew, or hid it). Doesn't count as a profile view (D-43).",
    }),
    verification: VerificationSchema,
    applications: z
      .array(ConversationApplicationSchema)
      .openapi({ description: "Their applications to your salon, newest first." }),
    messages: z.array(MessageSchema),
    catchUps: z.array(CatchUpSchema).openapi({
      description: "Catch-ups written with AI for your team, oldest first (D-30).",
    }),
    contact: ContactOptionsSchema,
    closed: z.boolean().openapi({
      description:
        "Your team closed it (D-51): they can't write back. Writing to them reopens it, as does POST …/conversation/reopen.",
    }),
    ...SendStateSchema,
  })
  .openapi("CandidateConversation");

export const CandidateSchema = FullProfileSchema.extend({
  id: z.string().openapi({ example: "usr_01k6q2x8h4f7tbn3m9vz5cdr0e" }),
  /** No pay: the least they'd take is for matching, never shown to salons (D-24). */
  profile: SeekerProfileSchema.omit({ payMin: true, payPeriod: true }),
  contact: ContactOptionsSchema,
  applications: z.array(
    z.object({
      id: z.string(),
      jobId: z.string(),
      jobTitle: z.string(),
      status: ApplicationStatusSchema,
      createdAt: Timestamp,
    }),
  ),
}).openapi("Candidate");

/** A profile through its share link (D-13): first name and last initial, no contact details. */
export const SharedProfileSchema = z
  .object({
    name: z.string().openapi({ example: "Jess D." }),
    style: SharePageStyleSchema,
    profile: SeekerProfileSchema.omit({
      lastName: true,
      postcode: true,
      rightToWork: true,
      payMin: true,
      payPeriod: true,
    }),
    experience: z.array(ExperienceSchema),
    education: z.array(EducationSchema),
    portfolio: z.array(PortfolioItemSchema),
    endorsements: z.array(EndorsementSchema),
    verification: VerificationSchema.pick({
      identity: true,
      rightToWork: true,
      qualification: true,
      level: true,
      rightToWorkBasis: true,
      rightToWorkCheckedVia: true,
    }),
    viewer: z
      .object({
        salons: z.array(
          z.object({
            id: z.string(),
            name: z.string(),
            candidateId: z.string().openapi({ description: "Their ID in your salon's routes." }),
            contact: ContactOptionsSchema,
          }),
        ),
      })
      .nullable()
      .openapi({
        description:
          "For someone signed in on a salon's team: each salon they can contact this person as. Null for anyone else.",
      }),
  })
  .openapi("SharedProfile");

// ---------------------------------------------------------------------------
// The directory
// ---------------------------------------------------------------------------

export const DirectorySalonSchema = SalonSummarySchema.extend({
  suburbSlug: z.string(),
  about: z.string().nullable(),
  liveJobs: z.number().int(),
  distanceKm: z.number().nullable().openapi({
    description: "Kilometres from the point searched near (between suburb centres), or null.",
  }),
}).openapi("DirectorySalon");

export const SalonListSchema = pageOf(DirectorySalonSchema, "SalonList");

export const ClaimSchema = z
  .object({
    id: z.string().openapi({ example: "clm_01k6q2x8h4f7tbn3m9vz5cdr0e" }),
    salonId: z.string(),
    status: z
      .enum(["pending_email", "pending_owners", "pending_review", "approved", "rejected"])
      .openapi({
        description: `\`pending_email\`: waiting for the code (or link) sent to the listing's own email or mobile (\`via\`). \`pending_owners\`: the salon already has owners, and they're asked to say yes (D-62); after ${CLAIM_OWNER_DAYS} days with no answer, staff decide. \`pending_review\`: staff are checking it.`,
      }),
    via: z.enum(["email", "phone", "call"]).nullable().openapi({
      description:
        "Where the code went while `pending_email`: the listing's email, its mobile (SMS), or its landline or mobile (a call).",
    }),
    sentTo: z.string().nullable().openapi({
      description:
        "Where the code went, masked (`h•••@s•••.com`, `04•• ••• 678`), while `pending_email`.",
    }),
    codeExpiresAt: Timestamp.nullable().openapi({
      description:
        "When the code stops working, while `pending_email`: 48 hours for ours, 10 minutes for Twilio Verify's.",
    }),
    decisionNote: z.string().nullable(),
    createdAt: Timestamp,
    decidedAt: Timestamp.nullable(),
  })
  .openapi("Claim");
