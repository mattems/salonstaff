import {
  type AccountKind,
  type ApplicationStatus,
  type AuState,
  type ContactBy,
  type EmploymentType,
  type EndorsementRelationship,
  type JobRole,
  type JobRoleGroup,
  type MessageKind,
  type NotificationTopic,
  type PayPeriod,
  type ProfileVisibility,
  type ReportAbout,
  type ReportOutcome,
  type ReportReason,
  type RightToWork,
  type SharePageStyle,
  uuidv7,
  type VerificationStatus,
} from "@salonstaff/shared";
import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  date,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

const ts = (name: string) => timestamp(name, { withTimezone: true });
const createdAt = () => ts("created_at").notNull().defaultNow();
const updatedAt = () =>
  ts("updated_at")
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date());
/** Primary keys are UUIDv7; the API shows them with a prefix (`encodeId`). */
const id = () =>
  uuid("id")
    .primaryKey()
    .$defaultFn(() => uuidv7());

/**
 * No longer read or written (D-32, which ended the launch free period); drop later.
 * The launch terms an ABN was given (D-05), kept apart from the salon so they're given once: a
 * salon made again with the same ABN, or another one with it, gets the same free period, not a
 * new one.
 */
export const launchTermsGiven = pgTable("launch_terms", {
  abn: text("abn").primaryKey(),
  freeUntil: ts("free_until").notNull(),
  createdAt: createdAt(),
});

/**
 * Job roles (D-72), managed in the admin portal. `value` is what `jobs.role` and
 * `seeker_profiles.roles` hold and never changes; `slug` is the role's /jobs/{slug} URL now.
 * Retired roles aren't offered for new jobs or profiles; nothing is ever deleted.
 */
export const jobRoles = pgTable(
  "job_roles",
  {
    value: text("value").primaryKey(),
    label: text("label").notNull(),
    slug: text("slug").notNull(),
    group: text("group").$type<JobRoleGroup>().notNull(),
    /** Lists show roles by this, smallest first. */
    position: integer("position").notNull(),
    popular: boolean("popular").notNull().default(false),
    retiredAt: ts("retired_at"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [uniqueIndex("job_roles_slug_idx").on(table.slug)],
);

/**
 * Every slug a role has had, its current one included, so an old /jobs/{slug} address answers
 * with a 301 to the role's current one and is never given to another role.
 */
export const jobRoleSlugs = pgTable(
  "job_role_slugs",
  {
    slug: text("slug").primaryKey(),
    role: text("role")
      .notNull()
      .references(() => jobRoles.value),
    createdAt: createdAt(),
  },
  (table) => [index("job_role_slugs_role_idx").on(table.role)],
);

/**
 * Site-wide switches staff set in the admin portal (D-29), one row per key of `SiteSettings`. A
 * key with no row has its default (`SITE_SETTING_DEFAULTS`). `updated_by` is the staff member.
 */
export const siteSettings = pgTable("site_settings", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull(),
  updatedBy: uuid("updated_by"),
  updatedAt: updatedAt(),
});

/**
 * One row each time a sign-in code is sent to an email or mobile, so one destination can only be
 * sent so many an hour and a day, whoever asks and from wherever. Only a hash of the destination
 * is kept. Rows older than two days are dropped by the cron.
 */
export const codeRequests = pgTable(
  "code_requests",
  {
    id: id(),
    destinationHash: text("destination_hash").notNull(),
    createdAt: createdAt(),
  },
  (table) => [index("code_requests_destination_idx").on(table.destinationHash, table.createdAt)],
);

/**
 * Stored responses for requests sent with an `Idempotency-Key`, so a retry
 * returns the first result instead of repeating the action. Kept for 24 hours.
 */
export const idempotencyKeys = pgTable(
  "idempotency_keys",
  {
    scope: text("scope").notNull(),
    key: text("key").notNull(),
    fingerprint: text("fingerprint").notNull(),
    responseStatus: integer("response_status"),
    responseBody: text("response_body"),
    responseContentType: text("response_content_type"),
    createdAt: createdAt(),
    expiresAt: ts("expires_at").notNull(),
  },
  (table) => [primaryKey({ columns: [table.scope, table.key] })],
);

// ---------------------------------------------------------------------------
// Authentication. The shape of these four tables is dictated by Better Auth
// (property names must match its field names); see packages/auth.
// ---------------------------------------------------------------------------

/** No longer read or written (D-41, D-61); the column goes in a later migration. */
export type UserRole = "seeker" | "employer";

export const users = pgTable(
  "users",
  {
    id: uuid("id").primaryKey(),
    /**
     * A job seeker's or a salon's account (D-61), set when it's made and never changed. The default
     * is only for code deployed before it; every account made since names its kind.
     */
    kind: text("kind").$type<AccountKind>().notNull().default("seeker"),
    name: text("name").notNull(),
    /**
     * Always set: someone who signs up by mobile gets a stand-in address
     * (`…@phone.salonstaff.invalid`, see packages/auth) until they add a real one. Unique per kind:
     * a job seeker's account and a salon's may share one (D-61).
     */
    email: text("email").notNull(),
    emailVerified: boolean("email_verified").notNull().default(false),
    image: text("image"),
    /**
     * The picture of someone without a job seeker profile (a salon's team), in the public media
     * bucket. A job seeker's picture is their profile's `photo_key` instead, as their name is (D-31).
     */
    photoKey: text("photo_key"),
    /**
     * A job seeker's mobile, E.164 (e.g. +61412345678), kept by the phone-number sign-in plugin.
     * Unique per kind; salon accounts never have one (D-61): theirs is `contact_phone`.
     */
    phoneNumber: text("phone_number"),
    phoneNumberVerified: boolean("phone_number_verified").notNull().default(false),
    /**
     * A salon account's phone, as they typed it (D-61): optional, unverified, never a way in. The
     * business is told it when they claim a listing (D-36).
     */
    contactPhone: text("contact_phone"),
    /** No longer read or written (D-41, D-61). Kept until a later migration drops it. */
    role: text("role").$type<UserRole>().notNull().default("seeker"),
    /** Set by staff (a ban). A banned person can't sign in; salons stop seeing their applications. */
    suspendedAt: ts("suspended_at"),
    suspendedReason: text("suspended_reason"),
    /**
     * When they last opened their applications (D-43): salons' status changes after it show as a
     * badge on the Applications tab.
     */
    applicationsSeenAt: ts("applications_seen_at"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("users_kind_email_unique").on(table.kind, table.email),
    uniqueIndex("users_kind_phone_number_unique").on(table.kind, table.phoneNumber),
  ],
);

export const sessions = pgTable(
  "sessions",
  {
    id: uuid("id").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** The value in the session cookie, or the bearer token on mobile. */
    token: text("token").notNull().unique(),
    expiresAt: ts("expires_at").notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [index("sessions_user_id_idx").on(table.userId)],
);

/** One row per way a user signs in with another provider (Google, Apple). */
export const accounts = pgTable(
  "accounts",
  {
    id: uuid("id").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    providerId: text("provider_id").notNull(),
    accountId: text("account_id").notNull(),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: ts("access_token_expires_at"),
    refreshTokenExpiresAt: ts("refresh_token_expires_at"),
    scope: text("scope"),
    password: text("password"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [index("accounts_user_id_idx").on(table.userId)],
);

/** Short-lived, single-use values: email and SMS sign-in codes. */
export const verifications = pgTable(
  "verifications",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: ts("expires_at").notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [index("verifications_identifier_idx").on(table.identifier)],
);

/**
 * A phone that gets push notifications (D-15): one per signed-in app session, so signing out (or the
 * session ending) removes it. The token is Apple's (APNs) device token.
 */
/** Where a phone's pushes go: Apple's push service, or Firebase Cloud Messaging (D-15). */
export type PushPlatform = "ios" | "android";

export const pushDevices = pgTable(
  "push_devices",
  {
    id: id(),
    sessionId: uuid("session_id")
      .notNull()
      .unique()
      .references(() => sessions.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** `ios`: an APNs token. `android`: a Firebase Cloud Messaging token. */
    platform: text("platform").$type<PushPlatform>().notNull(),
    /** A phone has one token; signing in to another account on it moves the token there. */
    token: text("token").notNull().unique(),
    /** Development builds get tokens for Apple's sandbox, which only it accepts. */
    sandbox: boolean("sandbox").notNull().default(false),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [index("push_devices_user_id_idx").on(table.userId)],
);

/**
 * What someone chose to hear about (D-15), one row per topic they've set. No row: push and email
 * both on.
 */
export const notificationPreferences = pgTable(
  "notification_preferences",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    topic: text("topic").$type<NotificationTopic>().notNull(),
    push: boolean("push").notNull(),
    email: boolean("email").notNull(),
    updatedAt: updatedAt(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.topic] })],
);

// ---------------------------------------------------------------------------
// Job seekers
// ---------------------------------------------------------------------------

export const seekerProfiles = pgTable("seeker_profiles", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  firstName: text("first_name").notNull(),
  lastName: text("last_name").notNull(),
  /** Deprecated (D-13): salons see the account's verified mobile. Never read or written; drop later. */
  phone: text("phone"),
  headline: text("headline"),
  about: text("about"),
  suburb: text("suburb").notNull(),
  state: text("state").$type<AuState>().notNull(),
  postcode: text("postcode").notNull(),
  roles: jsonb("roles").$type<JobRole[]>().notNull().default([]),
  yearsExperience: integer("years_experience").notNull().default(0),
  /** Deprecated: qualifications are education entries now. Never read or written; drop later. */
  qualifications: text("qualifications"),
  instagram: text("instagram"),
  tiktok: text("tiktok"),
  rightToWork: text("right_to_work").$type<RightToWork>().notNull(),
  openToWork: boolean("open_to_work").notNull().default(true),
  /** Who sees the profile (D-13). */
  visibility: text("visibility").$type<ProfileVisibility>().notNull().default("salons"),
  /** How salons may contact them (D-13). */
  contactBy: text("contact_by").$type<ContactBy>().notNull().default("both"),
  /** Their share link's code (`/p/{code}`); works only while public. Made when first needed. */
  shareCode: text("share_code").unique(),
  /** How their share page looks (D-60). */
  shareStyle: text("share_style").$type<SharePageStyle>().notNull().default("editorial"),
  /** Object in the public media bucket. */
  photoKey: text("photo_key"),
  specialties: jsonb("specialties").$type<string[]>().notNull().default([]),
  brands: jsonb("brands").$type<string[]>().notNull().default([]),
  availableDays: jsonb("available_days").$type<string[]>().notNull().default([]),
  employmentTypes: jsonb("employment_types").$type<EmploymentType[]>().notNull().default([]),
  /** YYYY-MM-DD, or null for "now". */
  availableFrom: text("available_from"),
  travelKm: integer("travel_km"),
  /** Deprecated (D-13): `payMin`/`payPeriod` replace it. Never read or written; drop later. */
  payExpectation: text("pay_expectation"),
  /** The least they'd take, per `payPeriod`; null when they'd rather not say. */
  payMin: doublePrecision("pay_min"),
  payPeriod: text("pay_period").$type<PayPeriod>().notNull().default("hour"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export type EndorsementStatus = "requested" | "received" | "shown" | "hidden";

/**
 * Endorsements (D-13). The job seeker asks a referee by email; the referee writes it through a
 * one-time link (only its hash is kept). The job seeker shows or hides it, but can't change it.
 */
export const seekerEndorsements = pgTable(
  "seeker_endorsements",
  {
    id: id(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    status: text("status").$type<EndorsementStatus>().notNull().default("requested"),
    /** Lowercase. One endorsement per referee address. */
    refereeEmail: text("referee_email").notNull(),
    /** As the job seeker typed it, then as the referee signed it. */
    refereeName: text("referee_name").notNull(),
    note: text("note"),
    /** SHA-256 of the link's token; cleared once written. */
    tokenHash: text("token_hash").unique(),
    tokenExpiresAt: ts("token_expires_at"),
    refereeTitle: text("referee_title"),
    salonName: text("salon_name"),
    relationship: text("relationship").$type<EndorsementRelationship>(),
    body: text("body"),
    contactOk: boolean("contact_ok").notNull().default(false),
    refereePhone: text("referee_phone"),
    /** A salon whose team the referee's address is on, when they wrote it. */
    refereeSalonId: uuid("referee_salon_id").references(() => salons.id, { onDelete: "set null" }),
    writtenAt: ts("written_at"),
    createdAt: createdAt(),
  },
  (table) => [
    index("seeker_endorsements_user_idx").on(table.userId, table.status),
    uniqueIndex("seeker_endorsements_referee_idx").on(table.userId, table.refereeEmail),
  ],
);

/**
 * Salons a job seeker has hidden their profile from (D-13). Applying there still shows it. With
 * `blocked_at` they also blocked the salon (D-28): no messages or number, even after applying.
 */
export const seekerHiddenSalons = pgTable(
  "seeker_hidden_salons",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    salonId: uuid("salon_id")
      .notNull()
      .references(() => salons.id, { onDelete: "cascade" }),
    blockedAt: ts("blocked_at"),
    createdAt: createdAt(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.salonId] })],
);

/**
 * Job seekers a salon has blocked (D-81): they can't write to it or apply for its jobs, and it
 * can't write to them, until it unblocks them.
 */
export const salonBlockedSeekers = pgTable(
  "salon_blocked_seekers",
  {
    salonId: uuid("salon_id")
      .notNull()
      .references(() => salons.id, { onDelete: "cascade" }),
    seekerId: uuid("seeker_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** Who on the team did it. Null once their account is gone. */
    blockedBy: uuid("blocked_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (table) => [
    primaryKey({ columns: [table.salonId, table.seekerId] }),
    index("salon_blocked_seekers_seeker_idx").on(table.seekerId),
  ],
);

export type ProfileContactKind = "message" | "phone";

/**
 * Every message a salon sent a job seeker through us and every time it revealed their number
 * (D-13): for the job seeker to see, for the daily caps, and for spam reports.
 */
export const profileContacts = pgTable(
  "profile_contacts",
  {
    id: id(),
    seekerId: uuid("seeker_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    salonId: uuid("salon_id")
      .notNull()
      .references(() => salons.id, { onDelete: "cascade" }),
    /** Who on the salon's team; null once they've deleted their account. */
    senderId: uuid("sender_id").references(() => users.id, { onDelete: "set null" }),
    kind: text("kind").$type<ProfileContactKind>().notNull(),
    message: text("message"),
    /** When the job seeker saw it in their inbox; null while unread. */
    readAt: ts("read_at"),
    createdAt: createdAt(),
  },
  (table) => [
    index("profile_contacts_seeker_idx").on(table.seekerId, table.createdAt),
    index("profile_contacts_unread_idx").on(table.seekerId).where(sql`${table.readAt} is null`),
    index("profile_contacts_salon_idx").on(table.salonId, table.kind, table.createdAt),
  ],
);

export const seekerExperience = pgTable(
  "seeker_experience",
  {
    id: id(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    salonName: text("salon_name").notNull(),
    title: text("title").notNull(),
    location: text("location"),
    /** YYYY-MM */
    startMonth: text("start_month").notNull(),
    /** YYYY-MM, null while current */
    endMonth: text("end_month"),
    description: text("description"),
    createdAt: createdAt(),
  },
  (table) => [index("seeker_experience_user_idx").on(table.userId)],
);

export const seekerEducation = pgTable(
  "seeker_education",
  {
    id: id(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    qualification: text("qualification").notNull(),
    institution: text("institution"),
    year: integer("year"),
    createdAt: createdAt(),
  },
  (table) => [index("seeker_education_user_idx").on(table.userId)],
);

export const portfolioItems = pgTable(
  "portfolio_items",
  {
    id: id(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    imageKey: text("image_key").notNull(),
    caption: text("caption"),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: createdAt(),
  },
  (table) => [index("portfolio_items_user_idx").on(table.userId, table.sortOrder)],
);

export type CheckKind = "identity" | "right_to_work" | "qualification";

/**
 * A job seeker's verification checks. Once decided, only the reference (the verification
 * ID salons see, e.g. SSV-7K3M-9QXA), outcome and a minimal result are kept: documents and
 * document numbers are deleted (docs/decisions/D-03-verification-data.md).
 */
export const seekerChecks = pgTable(
  "seeker_checks",
  {
    id: id(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    kind: text("kind").$type<CheckKind>().notNull(),
    reference: text("reference").unique(),
    status: text("status").$type<VerificationStatus>().notNull().default("pending"),
    /**
     * `vericheck`, `stripe` (before D-25), `mock` (local only) or `manual` (reviewed by staff:
     * right to work, a qualification, or an ID check's photos, D-80).
     */
    provider: text("provider").notNull(),
    /** The provider's session ID (Vericheck's `ses_…`). */
    providerRef: text("provider_ref"),
    /** Minimal, non-identifying result, e.g. `{ nameMatched: true }` or `{ basis: "visa" }`. */
    result: jsonb("result").$type<Record<string, unknown>>().notNull().default({}),
    /**
     * A passed Vericheck identity check: Vericheck's signed receipt (a JWS), so the pass can be
     * proved and re-checked later (D-25). Nothing else from Vericheck is kept.
     */
    receipt: text("receipt"),
    /**
     * Vericheck's remembered person (`per_…`): for a selfie-only re-check, and forgotten at
     * Vericheck when the account closes or its checks are reset (D-25).
     */
    personId: text("person_id"),
    /**
     * The evidence in the private bucket, only until a decision is made: a certificate, a VEVO
     * email, or for a manual ID check the photo of their ID (D-80).
     */
    documentKey: text("document_key"),
    /** A manual ID check's selfie holding their ID (D-80), likewise only until a decision. */
    selfieKey: text("selfie_key"),
    /** For a qualification: the education entry it verifies. Kept (null) if the entry is removed. */
    educationId: uuid("education_id").references(() => seekerEducation.id, {
      onDelete: "set null",
    }),
    reviewedBy: uuid("reviewed_by"),
    reviewNote: text("review_note"),
    decidedAt: ts("decided_at"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    index("seeker_checks_user_idx").on(table.userId, table.kind),
    index("seeker_checks_provider_ref_idx").on(table.providerRef),
    index("seeker_checks_pending_idx").on(table.status, table.createdAt),
    index("seeker_checks_education_idx").on(table.educationId),
    index("seeker_checks_person_idx").on(table.personId),
  ],
);

/**
 * Webhook deliveries already handled, so a retry (same ID) changes nothing. Recorded in the same
 * transaction as what the event did. The cron deletes them after 30 days, long after any retry.
 */
export const webhookEvents = pgTable(
  "webhook_events",
  {
    /** Who sent it: `vericheck`. */
    source: text("source").notNull(),
    /** The delivery's ID (`webhook-id`), the same on every retry. */
    eventId: text("event_id").notNull(),
    type: text("type").notNull(),
    createdAt: createdAt(),
  },
  (table) => [
    primaryKey({ columns: [table.source, table.eventId] }),
    index("webhook_events_created_idx").on(table.createdAt),
  ],
);

/** Staff notes on a person. A flag blocks nothing; a ban (`users.suspended_at`) does. */
export const userFlags = pgTable(
  "user_flags",
  {
    id: id(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    reason: text("reason").notNull(),
    createdBy: uuid("created_by").notNull(),
    resolvedAt: ts("resolved_at"),
    createdAt: createdAt(),
  },
  (table) => [index("user_flags_user_idx").on(table.userId)],
);

// ---------------------------------------------------------------------------
// Salons, the directory and claims
// ---------------------------------------------------------------------------

export type SalonStatus = "active" | "suspended" | "removed";

/**
 * A business (D-76): one team and one bill for one or more salons. Made with its first salon,
 * added or claimed, and named after it. An account is on at most one business's team.
 */
export const businesses = pgTable("businesses", {
  id: id(),
  /** What invoices and invites are made out to. Owners can rename it. */
  name: text("name").notNull(),
  /** A free period staff gave the business (D-32). */
  freeUntil: ts("free_until"),
  /** Listings bought, or given by staff, not used yet: any of its salons' jobs can use one. */
  listingCredits: integer("listing_credits").notNull().default(0),
  /** One Stripe customer for every salon: its saved card, its invoices. */
  stripeCustomerId: text("stripe_customer_id"),
  /** Who started it, for `LIMITS.businessesPerAccount`. Null for those made by migration 0036. */
  createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export type Business = typeof businesses.$inferSelect;

export const salons = pgTable(
  "salons",
  {
    id: id(),
    /** Its business (D-76). Null: an unclaimed directory listing. */
    businessId: uuid("business_id").references(() => businesses.id, { onDelete: "set null" }),
    /**
     * Deprecated (D-11): who manages a salon is `salonMembers`. Never read or written; migration
     * 0004 copied it there. Dropped by a later migration.
     */
    ownerId: uuid("owner_id").references(() => users.id, { onDelete: "set null" }),
    name: text("name").notNull(),
    /** URL: /salons/{state}/{suburb_slug}/{slug}. Unique within a suburb. */
    slug: text("slug").notNull(),
    suburbSlug: text("suburb_slug").notNull(),
    abn: text("abn"),
    abnStatus: text("abn_status").$type<VerificationStatus>().notNull().default("not_started"),
    abnEntityName: text("abn_entity_name"),
    contactName: text("contact_name"),
    phone: text("phone"),
    /** The business's own published email. Claim links are sent here. */
    email: text("email"),
    website: text("website"),
    /** Handles, without the @. */
    instagram: text("instagram"),
    tiktok: text("tiktok"),
    address: text("address"),
    suburb: text("suburb").notNull(),
    state: text("state").$type<AuState>().notNull(),
    postcode: text("postcode").notNull(),
    about: text("about"),
    logoKey: text("logo_key"),
    /** The wide picture across the top of the salon's page. */
    heroKey: text("hero_key"),
    /** No longer read or written (D-32); drop later. */
    founding: boolean("founding").notNull().default(false),
    /**
     * These three are no longer read or written (D-76): a business's free period, listings and
     * Stripe customer are on `businesses`. Migration 0036 copied them there. Drop later.
     */
    freeUntil: ts("free_until"),
    listingCredits: integer("listing_credits").notNull().default(0),
    stripeCustomerId: text("stripe_customer_id"),
    /** The three subscription columns are no longer read or written (D-32); drop later. */
    stripeSubscriptionId: text("stripe_subscription_id"),
    subscriptionStatus: text("subscription_status"),
    subscriptionCurrentPeriodEnd: ts("subscription_current_period_end"),
    status: text("status").$type<SalonStatus>().notNull().default("active"),
    statusReason: text("status_reason"),
    /**
     * Off (D-38): the salon's page, its place in the directory and the sitemap are gone, but its jobs
     * still show, with its name and no link to it. Its team turns it off on the salon's details.
     */
    listed: boolean("listed").notNull().default(true),
    /** `owner`: made by its owner. `directory`: added by us, claimable. */
    source: text("source").$type<"owner" | "directory">().notNull().default("owner"),
    claimedAt: ts("claimed_at"),
    /**
     * When we knew whoever runs it really does (D-62): claimed by a code to the listing's own
     * email, mobile or landline, or approved by staff. Until then its jobs go live but it can't see
     * applicants' numbers or reach people who haven't applied. Null: not checked.
     */
    checkedAt: ts("checked_at"),
    /** How it was checked: `email-code`, `email-link`, `sms-code`, `call-code`, or a staff ID. */
    checkedBy: text("checked_by"),
    /**
     * The suburb's centre (else the postcode's), for "near me" search. Set by the database from
     * `localities`/`postcodes` whenever the place changes (trigger `set_coordinates`); never written by code.
     */
    latitude: doublePrecision("latitude"),
    longitude: doublePrecision("longitude"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("salons_path_uq").on(table.state, table.suburbSlug, table.slug),
    index("salons_owner_idx").on(table.ownerId),
    index("salons_abn_idx").on(table.abn),
    index("salons_directory_idx").on(table.status, table.state, table.suburbSlug),
    index("salons_location_idx").on(table.latitude, table.longitude),
    index("salons_business_idx").on(table.businessId),
  ],
);

export type SalonRole = "owner" | "manager";

/**
 * A business's team (D-76). Owners reach every salon, run the team and billing and can always pay;
 * a manager reaches every salon (`allSalons`) or the ones in `salon_members`, and pays only with
 * `canPay`. One row per account: an account is on one business's team.
 */
export const businessMembers = pgTable(
  "business_members",
  {
    businessId: uuid("business_id")
      .notNull()
      .references(() => businesses.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    role: text("role").$type<SalonRole>().notNull(),
    /** Every salon, including ones added later. Always true for an owner. */
    allSalons: boolean("all_salons").notNull().default(true),
    /** May pay with the business's card. Owners always may, whatever this says. */
    canPay: boolean("can_pay").notNull().default(false),
    createdAt: createdAt(),
  },
  (table) => [
    primaryKey({ columns: [table.businessId, table.userId] }),
    // An account can be on several businesses (D-76, revised): found by person here.
    index("business_members_user_idx").on(table.userId),
  ],
);

/** An owner's emailed invitation to join a business's team (D-76). Gone once accepted or cancelled. */
export const businessInvites = pgTable(
  "business_invites",
  {
    id: id(),
    businessId: uuid("business_id")
      .notNull()
      .references(() => businesses.id, { onDelete: "cascade" }),
    email: text("email").notNull(),
    role: text("role").$type<SalonRole>().notNull(),
    /** The salons a manager will reach. Null: all of them, including ones added later. */
    salonIds: uuid("salon_ids").array(),
    canPay: boolean("can_pay").notNull().default(false),
    /** SHA-256 of the token in the emailed link. */
    tokenHash: text("token_hash").notNull(),
    expiresAt: ts("expires_at").notNull(),
    invitedBy: uuid("invited_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex("business_invites_token_uq").on(table.tokenHash),
    uniqueIndex("business_invites_email_uq").on(table.businessId, table.email),
  ],
);

/**
 * Which salons each person on a business's team reaches, with their role in the business (D-76;
 * D-11 before it). Every access check reads this. Only `team.ts` writes it (`syncAccess`): owners
 * and all-salons managers get every salon of the business, other managers the ones chosen.
 * A salon with an owner is claimed; one with nobody is an unclaimed directory listing.
 */
export const salonMembers = pgTable(
  "salon_members",
  {
    salonId: uuid("salon_id")
      .notNull()
      .references(() => salons.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    role: text("role").$type<SalonRole>().notNull(),
    createdAt: createdAt(),
  },
  (table) => [
    primaryKey({ columns: [table.salonId, table.userId] }),
    index("salon_members_user_idx").on(table.userId),
  ],
);

/**
 * No longer read or written (D-76): invites are to a business, `business_invites`. Migration 0036
 * copied the open ones there. Drop later.
 */
export const salonInvites = pgTable(
  "salon_invites",
  {
    id: id(),
    salonId: uuid("salon_id")
      .notNull()
      .references(() => salons.id, { onDelete: "cascade" }),
    email: text("email").notNull(),
    role: text("role").$type<SalonRole>().notNull(),
    /** SHA-256 of the token in the emailed link. */
    tokenHash: text("token_hash").notNull(),
    expiresAt: ts("expires_at").notNull(),
    invitedBy: uuid("invited_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex("salon_invites_token_uq").on(table.tokenHash),
    uniqueIndex("salon_invites_email_uq").on(table.salonId, table.email),
  ],
);

/**
 * `pending_email` waits for the claimant to prove control through the listing's own email or
 * mobile (`verify_via`); the name is older than the mobile. `pending_owners`: a claim on a salon
 * that already has owners waits for one of them to say yes (D-62); after `CLAIM_OWNER_DAYS` with
 * no answer it goes to staff (`pending_review`).
 */
export type ClaimStatus =
  "pending_email" | "pending_owners" | "pending_review" | "approved" | "rejected";
/** `phone`: texted to the listing's mobile. `call`: read out in a call to its landline. */
export type ClaimProof = "email" | "phone" | "call";

export const salonClaims = pgTable(
  "salon_claims",
  {
    id: id(),
    salonId: uuid("salon_id")
      .notNull()
      .references(() => salons.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /**
     * The business a listing nobody runs joins when the claim is approved (D-76): one the claimant
     * owns. Null: a new business of theirs. A claim on a salon that's run joins its business.
     */
    businessId: uuid("business_id").references(() => businesses.id, { onDelete: "set null" }),
    /** The ABN the claimant gave: optional when a code proves the claim, needed for a staff check. */
    abn: text("abn"),
    abnEntityName: text("abn_entity_name"),
    contactName: text("contact_name").notNull(),
    phone: text("phone").notNull(),
    status: text("status").$type<ClaimStatus>().notNull(),
    /** SHA-256 of the token in the link emailed to the listing's address. */
    tokenHash: text("token_hash"),
    tokenExpiresAt: ts("token_expires_at"),
    /**
     * Where a `pending_email` claim's proof went: the listing's own `email`, its own mobile
     * (`phone`, by SMS) or landline (`call`, read out). Null for older claims (email) and reviews.
     */
    verifyVia: text("verify_via").$type<ClaimProof>(),
    /** SHA-256 of the claim ID and the six-digit code sent with the proof (both ways). */
    codeHash: text("code_hash"),
    /**
     * `twilio_verify` when Twilio Verify made and checks the code (D-23): then there's no
     * `code_hash`. Null when we made it.
     */
    codeService: text("code_service").$type<"twilio_verify">(),
    /** Wrong codes typed so far; the claim stops taking codes at `CLAIM_CODE_ATTEMPTS`. */
    codeAttempts: integer("code_attempts").notNull().default(0),
    /** When the salon's owners were asked to approve it (`pending_owners`, D-62). */
    ownersAskedAt: ts("owners_asked_at"),
    decidedBy: text("decided_by"),
    decisionNote: text("decision_note"),
    decidedAt: ts("decided_at"),
    createdAt: createdAt(),
  },
  (table) => [index("salon_claims_status_idx").on(table.status, table.createdAt)],
);

// ---------------------------------------------------------------------------
// Jobs and applications
// ---------------------------------------------------------------------------

export type JobStatus = "draft" | "published" | "closed";

export const jobs = pgTable(
  "jobs",
  {
    id: id(),
    salonId: uuid("salon_id")
      .notNull()
      .references(() => salons.id, { onDelete: "cascade" }),
    /** URL: /jobs/{state}/{suburb_slug}/{slug}. Unique within a suburb. */
    slug: text("slug").notNull(),
    suburbSlug: text("suburb_slug").notNull(),
    title: text("title").notNull(),
    role: text("role")
      .$type<JobRole>()
      .notNull()
      .references(() => jobRoles.value),
    employmentType: text("employment_type").$type<EmploymentType>().notNull(),
    payMin: doublePrecision("pay_min"),
    payMax: doublePrecision("pay_max"),
    payPeriod: text("pay_period").$type<PayPeriod>().notNull().default("hour"),
    /** The salon keeps the pay to itself: job seekers, the ad and its JSON-LD don't see it (D-33). */
    hidePay: boolean("hide_pay").notNull().default(false),
    /** The least experience wanted, in years; null: none asked for (D-35). */
    minYearsExperience: integer("min_years_experience"),
    /** The salon keeps the minimum to itself, as with hidden pay (D-35). */
    hideMinYearsExperience: boolean("hide_min_years_experience").notNull().default(false),
    /** The ad links to the salon's page (D-34). */
    showSalonLink: boolean("show_salon_link").notNull().default(true),
    /** The ad lists the salon's other live jobs (D-34). */
    showOtherJobs: boolean("show_other_jobs").notNull().default(true),
    suburb: text("suburb").notNull(),
    state: text("state").$type<AuState>().notNull(),
    postcode: text("postcode").notNull(),
    description: text("description").notNull(),
    requirements: text("requirements"),
    requireQualification: boolean("require_qualification").notNull().default(false),
    /**
     * Who on the salon's team is emailed about new applications (D-11). Null: everyone, including
     * people who join later.
     */
    notifyUserIds: uuid("notify_user_ids").array(),
    /** A published job is live until `expiresAt`, then shows as closed. */
    status: text("status").$type<JobStatus>().notNull().default("draft"),
    /** Shown first while live: bought ($29, D-32) or given by staff. Relisting clears it. */
    featured: boolean("featured").notNull().default(false),
    /** free | free_period | credit | staff (subscription: before D-32) */
    paidVia: text("paid_via"),
    publishedAt: ts("published_at"),
    expiresAt: ts("expires_at"),
    /**
     * Staff took the job down (spam, a scam, discrimination): it's closed, has no public page and
     * its salon can't publish it again. Only staff relisting it clears this.
     */
    removedAt: ts("removed_at"),
    removedReason: text("removed_reason"),
    /**
     * The suburb's centre (else the postcode's), for "near me" search. Set by the database from
     * `localities`/`postcodes` whenever the place changes (trigger `set_coordinates`); never written by code.
     */
    latitude: doublePrecision("latitude"),
    longitude: doublePrecision("longitude"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("jobs_path_uq").on(table.state, table.suburbSlug, table.slug),
    index("jobs_feed_idx").on(table.status, table.expiresAt, table.publishedAt),
    index("jobs_salon_idx").on(table.salonId),
    index("jobs_role_place_idx").on(table.role, table.state, table.suburbSlug),
    index("jobs_location_idx").on(table.latitude, table.longitude),
  ],
);

// ---------------------------------------------------------------------------
// Places: where suburbs and postcodes are, for "near me" search
// ---------------------------------------------------------------------------

/**
 * The centre of every ABS suburb and locality (ASGS 2021, CC BY 4.0), loaded by a migration
 * (tools/directory/localities.ts). Names can repeat within a state ("Alison", NSW, twice), so
 * `postcodes` (the postal areas it lies in) tells them apart.
 */
export const localities = pgTable(
  "localities",
  {
    /** The ABS SAL code. */
    code: text("code").primaryKey(),
    state: text("state").$type<AuState>().notNull(),
    suburb: text("suburb").notNull(),
    suburbSlug: text("suburb_slug").notNull(),
    postcodes: text("postcodes").array().notNull(),
    latitude: doublePrecision("latitude").notNull(),
    longitude: doublePrecision("longitude").notNull(),
  },
  (table) => [index("localities_place_idx").on(table.state, table.suburbSlug)],
);

/** The centre of every ABS postal area (ASGS 2021), for places whose suburb isn't in `localities`. */
export const postcodes = pgTable("postcodes", {
  postcode: text("postcode").primaryKey(),
  latitude: doublePrecision("latitude").notNull(),
  longitude: doublePrecision("longitude").notNull(),
});

/** An old public path that now answers with a 301 to the job's or salon's current one. */
export const slugRedirects = pgTable(
  "slug_redirects",
  {
    path: text("path").primaryKey(),
    kind: text("kind").$type<"job" | "salon">().notNull(),
    targetId: uuid("target_id").notNull(),
    createdAt: createdAt(),
  },
  (table) => [index("slug_redirects_target_idx").on(table.targetId)],
);

export const applications = pgTable(
  "applications",
  {
    id: id(),
    jobId: uuid("job_id")
      .notNull()
      .references(() => jobs.id, { onDelete: "cascade" }),
    seekerId: uuid("seeker_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    coverNote: text("cover_note"),
    status: text("status").$type<ApplicationStatus>().notNull().default("submitted"),
    /** The newest message in its conversation (D-17), for sorting. */
    lastMessageAt: ts("last_message_at"),
    /** When the salon's team last read the conversation: the applicant's messages after it are unread. */
    salonReadAt: ts("salon_read_at"),
    /** When the applicant last read it: the salon's messages after it are unread. */
    seekerReadAt: ts("seeker_read_at"),
    /** When the salon last changed its status (D-43), for the applicant's badge. */
    statusChangedAt: ts("status_changed_at"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("applications_job_seeker_uq").on(table.jobId, table.seekerId),
    index("applications_seeker_idx").on(table.seekerId, table.createdAt),
  ],
);

/** The conversation on an application, between the salon's team and the applicant (D-17). */
export const applicationMessages = pgTable(
  "application_messages",
  {
    id: id(),
    applicationId: uuid("application_id")
      .notNull()
      .references(() => applications.id, { onDelete: "cascade" }),
    from: text("from").$type<"salon" | "seeker">().notNull(),
    /** Who wrote it: the applicant, or someone on the salon's team. Null once their account is gone. */
    senderId: uuid("sender_id").references(() => users.id, { onDelete: "set null" }),
    body: text("body").notNull(),
    createdAt: createdAt(),
  },
  (table) => [
    index("application_messages_application_idx").on(table.applicationId, table.createdAt),
  ],
);

/**
 * The one conversation between a salon's team and a job seeker (D-19), however it started: from an
 * application, or from their profile. Replaces `application_messages` and emailed profile messages.
 */
export const conversations = pgTable(
  "conversations",
  {
    id: id(),
    salonId: uuid("salon_id")
      .notNull()
      .references(() => salons.id, { onDelete: "cascade" }),
    seekerId: uuid("seeker_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** The newest message, for sorting. */
    lastMessageAt: ts("last_message_at").notNull().defaultNow(),
    /** When the salon's team last read it: the job seeker's messages after it are unread. */
    salonReadAt: ts("salon_read_at"),
    /** When the job seeker last read it: the salon's messages after it are unread. */
    seekerReadAt: ts("seeker_read_at"),
    /** Closed by the salon (D-51): the job seeker can't write until it's reopened. */
    closedAt: ts("closed_at"),
    closedBy: uuid("closed_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex("conversations_salon_seeker_uq").on(table.salonId, table.seekerId),
    index("conversations_seeker_idx").on(table.seekerId, table.lastMessageAt),
    index("conversations_salon_idx").on(table.salonId, table.lastMessageAt),
  ],
);

/**
 * A message in a conversation, or a note in it (D-51): the salon looked at the job seeker's number,
 * an application changed status or was withdrawn, or the salon closed or reopened it.
 */
export const conversationMessages = pgTable(
  "conversation_messages",
  {
    id: id(),
    conversationId: uuid("conversation_id")
      .notNull()
      .references(() => conversations.id, { onDelete: "cascade" }),
    from: text("from").$type<"salon" | "seeker">().notNull(),
    kind: text("kind").$type<MessageKind>().notNull().default("text"),
    /** Who wrote it: the job seeker, or someone on the salon's team. Null once their account is gone. */
    senderId: uuid("sender_id").references(() => users.id, { onDelete: "set null" }),
    /** Empty for a number look; a plain line for other notes, for apps that don't know them. */
    body: text("body").notNull().default(""),
    /** For `status_changed`: what the application moved from and to. */
    fromStatus: text("from_status").$type<ApplicationStatus>(),
    toStatus: text("to_status").$type<ApplicationStatus>(),
    /** False for a note only the salon's team sees: a status change the job seeker wasn't told. */
    seekerSees: boolean("seeker_sees").notNull().default(true),
    /** The application it's about, if any. */
    applicationId: uuid("application_id").references(() => applications.id, {
      onDelete: "set null",
    }),
    createdAt: createdAt(),
  },
  (table) => [
    index("conversation_messages_conversation_idx").on(table.conversationId, table.createdAt),
    // For the hourly limit on what one person sends.
    index("conversation_messages_sender_idx").on(table.senderId, table.createdAt),
  ],
);

/**
 * A catch-up of a conversation written with AI for the salon's team (D-30): in the thread for
 * everyone on the team, never shown to the job seeker. Deleted by anyone on the team, or with the
 * conversation.
 */
export const conversationCatchUps = pgTable(
  "conversation_catch_ups",
  {
    id: id(),
    conversationId: uuid("conversation_id")
      .notNull()
      .references(() => conversations.id, { onDelete: "cascade" }),
    /** Who asked for it. Null once their account is gone. */
    askedBy: uuid("asked_by").references(() => users.id, { onDelete: "set null" }),
    summary: text("summary").notNull(),
    points: jsonb("points").$type<string[]>().notNull(),
    /** How many messages it covers: it sits after the last of them. */
    messagesSummarised: integer("messages_summarised").notNull(),
    model: text("model").notNull(),
    createdAt: createdAt(),
  },
  (table) => [index("conversation_catch_ups_conversation_idx").on(table.conversationId)],
);

/** A catch-up someone on the team has folded away, for them only (D-30). */
export const conversationCatchUpHides = pgTable(
  "conversation_catch_up_hides",
  {
    catchUpId: uuid("catch_up_id")
      .notNull()
      .references(() => conversationCatchUps.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
  },
  (table) => [primaryKey({ columns: [table.catchUpId, table.userId] })],
);

/** One message in a report's copy of the conversation (D-28). */
export interface ReportedMessage {
  from: "salon" | "seeker";
  senderName: string;
  body: string;
  createdAt: string;
}

/** The words of what was reported, as they were then (D-81): an ad, a salon's page or a profile. */
export interface ReportedCopy {
  title: string;
  text: string;
}

/**
 * A report to staff (D-28, D-81): from a job seeker about a salon's messages, from anyone signed in
 * about a job ad or a salon's page, or from a salon's team about a job seeker. It keeps a copy of
 * what was reported (the conversation's last messages, or the ad's or page's words), so it still
 * stands if that changes.
 */
export const conversationReports = pgTable(
  "conversation_reports",
  {
    id: id(),
    salonId: uuid("salon_id")
      .notNull()
      .references(() => salons.id, { onDelete: "cascade" }),
    reporterId: uuid("reporter_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** What it's about. `salonId` is the salon reported, or the one reporting a job seeker. */
    about: text("about").$type<ReportAbout>().notNull().default("messages"),
    conversationId: uuid("conversation_id").references(() => conversations.id, {
      onDelete: "set null",
    }),
    /** For `job`: the ad. */
    jobId: uuid("job_id").references(() => jobs.id, { onDelete: "set null" }),
    /** For `job_seeker`: who was reported. The report goes with their account. */
    seekerId: uuid("seeker_id").references(() => users.id, { onDelete: "cascade" }),
    reason: text("reason").$type<ReportReason>().notNull(),
    /** The reporter's own words (needed for `other`). */
    note: text("note").notNull().default(""),
    /** The conversation's last messages when reported, oldest first. */
    messages: jsonb("messages").$type<ReportedMessage[]>().notNull().default([]),
    /** The ad's, page's or profile's words when reported; null for `messages`. */
    copy: jsonb("copy").$type<ReportedCopy>(),
    /** They blocked who they reported (the salon, or the job seeker) with it. */
    blocked: boolean("blocked").notNull().default(false),
    outcome: text("outcome").$type<ReportOutcome>(),
    /** Staff's note on what they did. */
    staffNote: text("staff_note"),
    decidedBy: uuid("decided_by"),
    decidedAt: ts("decided_at"),
    createdAt: createdAt(),
  },
  (table) => [
    index("conversation_reports_open_idx").on(table.decidedAt, table.createdAt),
    index("conversation_reports_salon_idx").on(table.salonId, table.createdAt),
    index("conversation_reports_reporter_idx").on(table.reporterId, table.createdAt),
    index("conversation_reports_seeker_idx").on(table.seekerId, table.createdAt),
  ],
);

export const savedJobs = pgTable(
  "saved_jobs",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    jobId: uuid("job_id")
      .notNull()
      .references(() => jobs.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.jobId] })],
);

export const payments = pgTable("payments", {
  id: id(),
  /**
   * Whose bill it's on (D-76). Set on every payment; null before migration 0036 filled it, or once
   * the business is gone (the payment stays as a record, with its salon).
   */
  businessId: uuid("business_id").references(() => businesses.id, { onDelete: "set null" }),
  /** The salon it was for. */
  salonId: uuid("salon_id")
    .notNull()
    .references(() => salons.id, { onDelete: "cascade" }),
  // salon_plan and founding_plan: Salon Plan payments from before D-32, kept as records.
  kind: text("kind")
    .$type<"single_listing" | "featured" | "salon_plan" | "founding_plan">()
    .notNull(),
  /** The job a `featured` payment features. */
  jobId: uuid("job_id").references(() => jobs.id, { onDelete: "set null" }),
  amountCents: integer("amount_cents").notNull(),
  /** `stripe`, or `mock` locally. */
  provider: text("provider").notNull(),
  checkoutRef: text("checkout_ref").unique(),
  status: text("status").$type<"pending" | "paid" | "failed">().notNull().default("pending"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export type PaymentRequestStatus = "pending" | "paid" | "declined" | "withdrawn";
export type PaymentRequestKind = "single_listing" | "featured";

/**
 * Someone who can't pay asking the owners to (D-76): a listing to publish a job, or featuring it.
 * One waits per job and kind. Paid when a payment for it is; declined by an owner (with a note), or
 * withdrawn by who asked (or when the job or its salon goes elsewhere).
 */
export const paymentRequests = pgTable(
  "payment_requests",
  {
    id: id(),
    businessId: uuid("business_id")
      .notNull()
      .references(() => businesses.id, { onDelete: "cascade" }),
    jobId: uuid("job_id")
      .notNull()
      .references(() => jobs.id, { onDelete: "cascade" }),
    kind: text("kind").$type<PaymentRequestKind>().notNull(),
    requestedBy: uuid("requested_by").references(() => users.id, { onDelete: "set null" }),
    status: text("status").$type<PaymentRequestStatus>().notNull().default("pending"),
    decidedBy: uuid("decided_by").references(() => users.id, { onDelete: "set null" }),
    note: text("note"),
    createdAt: createdAt(),
    decidedAt: ts("decided_at"),
  },
  (table) => [
    uniqueIndex("payment_requests_waiting_uq")
      .on(table.jobId, table.kind)
      .where(sql`${table.status} = 'pending'`),
    index("payment_requests_business_idx").on(table.businessId, table.status),
  ],
);

// ---------------------------------------------------------------------------
// The admin portal (from kaybee). Staff are not users: Cloudflare Access
// proves who they are, by email. A removed staff member keeps their row so the
// audit log can still name them.
// ---------------------------------------------------------------------------

export const staff = pgTable("staff", {
  id: uuid("id").primaryKey(),
  name: text("name").notNull(),
  /** Lowercased. The address they pass Cloudflare Access with. */
  email: text("email").notNull().unique(),
  role: text("role", { enum: ["owner", "support", "readonly"] }).notNull(),
  addedBy: uuid("added_by"),
  reason: text("reason"),
  lastSeenAt: ts("last_seen_at"),
  removedAt: ts("removed_at"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

/** The passkeys a staff member confirms dangerous changes with. Public keys only. */
export const staffPasskeys = pgTable(
  "staff_passkeys",
  {
    id: uuid("id").primaryKey(),
    staffId: uuid("staff_id")
      .notNull()
      .references(() => staff.id, { onDelete: "cascade" }),
    credentialId: text("credential_id").notNull().unique(),
    publicKey: text("public_key").notNull(),
    counter: bigint("counter", { mode: "number" }).notNull().default(0),
    transports: text("transports").array().notNull().default([]),
    name: text("name").notNull(),
    lastUsedAt: ts("last_used_at"),
    createdAt: createdAt(),
  },
  (table) => [index("staff_passkeys_staff_idx").on(table.staffId)],
);

/** Passkey challenges not yet answered. `register` adds a passkey; `confirm` approves one action. */
export const staffConfirmations = pgTable(
  "staff_confirmations",
  {
    id: uuid("id").primaryKey(),
    staffId: uuid("staff_id")
      .notNull()
      .references(() => staff.id, { onDelete: "cascade" }),
    kind: text("kind", { enum: ["register", "confirm"] }).notNull(),
    action: text("action"),
    target: text("target"),
    challenge: text("challenge").notNull(),
    expiresAt: ts("expires_at").notNull(),
    usedAt: ts("used_at"),
    createdAt: createdAt(),
  },
  (table) => [index("staff_confirmations_expires_idx").on(table.expiresAt)],
);

/**
 * Who did what, and when: people, staff and the system. Rows are never updated or deleted,
 * and have no foreign keys so they outlive what they describe.
 */
export const auditLog = pgTable(
  "audit_log",
  {
    id: uuid("id").primaryKey(),
    occurredAt: ts("occurred_at").notNull().defaultNow(),
    actorType: text("actor_type", { enum: ["user", "staff", "system"] }).notNull(),
    actorId: uuid("actor_id"),
    /** e.g. `salon.suspended` */
    action: text("action").notNull(),
    targetType: text("target_type"),
    targetId: text("target_id"),
    before: jsonb("before"),
    after: jsonb("after"),
    ip: text("ip"),
    requestId: text("request_id"),
    reason: text("reason"),
    /** The staff passkey that confirmed it, for changes that need one. */
    confirmedWith: uuid("confirmed_with"),
  },
  (table) => [
    index("audit_log_target_idx").on(table.targetId, table.id),
    index("audit_log_actor_idx").on(table.actorId, table.id),
  ],
);

/**
 * A salon's team opened a job seeker's profile (D-43): at most one row per salon a day, so the
 * job seeker sees how many times salons looked. Never shown with the salon's name.
 */
export const profileViews = pgTable(
  "profile_views",
  {
    seekerId: uuid("seeker_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    salonId: uuid("salon_id")
      .notNull()
      .references(() => salons.id, { onDelete: "cascade" }),
    day: date("day", { mode: "string" }).notNull(),
    createdAt: createdAt(),
  },
  (table) => [primaryKey({ columns: [table.seekerId, table.salonId, table.day] })],
);

/**
 * Someone opened a job seeker's share link (D-49): at most one row per visitor a day, so the job
 * seeker sees how many different people looked in the last 30 days. `visitor` is a keyed hash
 * of the account, or of the IP address and browser when signed out: never the address itself.
 */
export const shareLinkVisits = pgTable(
  "share_link_visits",
  {
    seekerId: uuid("seeker_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    visitor: text("visitor").notNull(),
    day: date("day", { mode: "string" }).notNull(),
    createdAt: createdAt(),
  },
  (table) => [primaryKey({ columns: [table.seekerId, table.visitor, table.day] })],
);
