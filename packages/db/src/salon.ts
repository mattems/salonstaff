/**
 * Salons. `salonsFor(db)` finds and creates them; `salonScope(db, salonId)` is everything one
 * salon's team may read and change: settings, jobs, publishing, applicants and billing (who on the
 * team may do what is decided by the API, D-11). A salon sees only people who applied to its own jobs.
 */
import {
  ApiError,
  type ApplicationStatus,
  type AuState,
  BRAND,
  type ContactLimit,
  contactLimitReached,
  entitlementOf,
  type JobInput,
  jobBaseSlug,
  LIMITS,
  noteBody,
  PRICING,
  type SalonAccess,
  type SalonApplicationStatus,
  type SalonInput,
  type SalonUpdate,
  salonAccessTo,
  slugify,
  type VerificationStatus,
} from "@salonstaff/shared";
import { and, count, desc, eq, gt, inArray, isNull, ne, type SQL, sql } from "drizzle-orm";
import { type Actor, type Executor, recordAudit } from "./audit";
import { type CheckSummary, summariesFor } from "./checks";
import {
  addMessage,
  type ConversationMessage,
  conversationFor,
  findConversation,
  roomOf,
  setConversationClosed,
} from "./conversation-rows";
import type { Db } from "./index";
import {
  applications,
  jobs,
  payments,
  profileContacts,
  profileViews,
  type SalonRole,
  salonMembers,
  salons,
  seekerHiddenSalons,
  seekerProfiles,
  users,
} from "./schema";
import {
  type Application,
  type FullProfile,
  fullProfileOf,
  handle,
  type SeekerProfile,
} from "./seeker";
import { placeSlug, retryOnSlugClash, samePlace, writeRedirect } from "./slugs";
import { addMember } from "./team";
import { isLive, type Job, type Salon, unclaimed } from "./visibility";

export type Payment = typeof payments.$inferSelect;
export type PaymentKind = Payment["kind"];

const DAY_MS = 24 * 60 * 60 * 1000;

/** The ABN's state after an Australian Business Register lookup (or none). */
export interface AbnCheck {
  status: VerificationStatus;
  entityName: string | null;
  /** Every name the register has for the ABN (the entity and its business names). */
  names?: string[];
}

export interface Contact {
  /** Their account, for push notifications to their phones (D-15). */
  userId: string;
  /** May be a stand-in address (an account made with a mobile number): check with `isStandInEmail`. */
  email: string;
  phoneNumber: string | null;
}

export interface Applicant {
  application: Application;
  /** Still `submitted` when the salon opened the list: new to them. */
  isNew: boolean;
  user: { id: string } & Contact;
  profile: SeekerProfile | null;
  checks: CheckSummary;
}

export interface Candidate extends FullProfile {
  contact: Contact;
  /** What this salon may do (D-13): never includes the contact details themselves. */
  access: SalonAccess;
  /** Their applications to this salon's jobs. */
  applications: (Application & { jobTitle: string })[];
}

export const CONTACT_LIMIT_DETAIL: Record<ContactLimit, string> = {
  salon_messages: "Your salon has messaged today's limit of new people",
  salon_reveals: "Your salon has viewed today's limit of numbers",
  same_person: "You've already messaged this person today, and they haven't replied",
};

export const notFoundCandidate = () =>
  new ApiError("not_found", {
    detail: "No profile you can see has that ID",
    hint: "Open a job's applicants, or a profile shared with you, and use its `candidateId`.",
  });

/** A salon we haven't checked yet reaches only the people who applied to it (D-62). */
export const uncheckedSalon = () =>
  new ApiError("forbidden", {
    detail: "We're still checking your salon",
    hint: "Until we've checked your salon (usually within a working day) you can see and write to the people who applied to your jobs, but not anyone else.",
  });

/** A salon we haven't checked yet sees no numbers (D-62). */
export const numberAfterCheck = () =>
  new ApiError("forbidden", {
    detail: "Numbers show once we've checked your salon",
    hint: "We check every new salon, usually within a working day. Until then, message them here.",
  });

/**
 * The person, if the salon may see them; otherwise why not: an unchecked salon is told we're
 * checking it, and anything else is not found.
 */
export function visibleOrThrow<T extends { access: SalonAccess }>(found: T | null): T {
  if (found?.access.view) return found;
  if (found?.access.needsCheck) throw uncheckedSalon();
  throw notFoundCandidate();
}

/**
 * What a salon may do with a person's profile (D-13, D-19), or null for nobody (no profile, or
 * banned).
 */
export async function salonAccessOf(
  tx: Executor,
  salonId: string,
  userId: string,
): Promise<{ access: SalonAccess; contact: Contact; applied: boolean } | null> {
  const [person] = await tx
    .select({
      email: users.email,
      phoneNumber: users.phoneNumber,
      suspendedAt: users.suspendedAt,
      visibility: seekerProfiles.visibility,
      contactBy: seekerProfiles.contactBy,
      hidden: seekerHiddenSalons.salonId,
      blockedAt: seekerHiddenSalons.blockedAt,
    })
    .from(users)
    .innerJoin(seekerProfiles, eq(seekerProfiles.userId, users.id))
    .leftJoin(
      seekerHiddenSalons,
      and(eq(seekerHiddenSalons.userId, users.id), eq(seekerHiddenSalons.salonId, salonId)),
    )
    .where(eq(users.id, userId));
  if (!person || person.suspendedAt) return null;
  const [salon] = await tx
    .select({ checkedAt: salons.checkedAt })
    .from(salons)
    .where(eq(salons.id, salonId));
  const [applied] = await tx
    .select({ id: applications.id })
    .from(applications)
    .innerJoin(jobs, eq(jobs.id, applications.jobId))
    .where(
      and(
        eq(applications.seekerId, userId),
        eq(jobs.salonId, salonId),
        ne(applications.status, "withdrawn"),
      ),
    )
    .limit(1);
  const access = salonAccessTo({
    visibility: person.visibility,
    applied: Boolean(applied),
    hiddenFromSalon: person.hidden !== null,
    blockedSalon: person.blockedAt !== null,
    contactBy: person.contactBy,
    hasMobile: Boolean(person.phoneNumber),
    salonChecked: Boolean(salon?.checkedAt),
  });
  return {
    access,
    contact: { userId, email: person.email, phoneNumber: person.phoneNumber },
    applied: Boolean(applied),
  };
}

/** A salon someone is on the team of, with their role there. */
export interface MySalon {
  salon: Salon;
  role: SalonRole;
  /** Its owners besides this person: what `salonOnAccountDeletion` needs. */
  otherOwners: number;
}

/** The owners of the salon in the current row of `salon_members`, not counting that member. */
const otherOwnersSql = sql<number>`(select count(*)::int from salon_members o where o.salon_id = "salon_members"."salon_id" and o.role = 'owner' and o.user_id <> "salon_members"."user_id")`;

export interface SalonJob extends Job {
  applicants: number;
  newApplicants: number;
}

const salonValues = (input: SalonInput) => ({
  name: input.name,
  abn: input.abn,
  contactName: input.contactName,
  phone: input.phone,
  website: input.website ?? null,
  instagram: handle(input.instagram),
  tiktok: handle(input.tiktok),
  suburb: input.suburb,
  state: input.state,
  postcode: input.postcode,
  about: input.about ?? null,
});

const jobValues = (input: JobInput) => ({
  title: input.title,
  role: input.role,
  employmentType: input.employmentType,
  payMin: input.payMin ?? null,
  payMax: input.payMax ?? null,
  payPeriod: input.payPeriod,
  hidePay: input.hidePay,
  minYearsExperience: input.minYearsExperience ?? null,
  hideMinYearsExperience: input.hideMinYearsExperience,
  showSalonLink: input.showSalonLink,
  showOtherJobs: input.showOtherJobs,
  suburb: input.suburb,
  state: input.state,
  postcode: input.postcode,
  description: input.description,
  requirements: input.requirements ?? null,
  requireQualification: input.requireQualification,
});

const notFoundJob = () =>
  new ApiError("not_found", {
    detail: "Your salon has no job with that ID",
    hint: "List your jobs with GET /v1/employer/salons/{salonId}/jobs and use an `id` from there.",
  });

const notFoundApplication = () =>
  new ApiError("not_found", {
    detail: "No application with that ID for your salon's jobs",
    hint: "List a job's applicants with GET /v1/employer/salons/{salonId}/jobs/{id}/applicants.",
  });

export function salonsFor(db: Db) {
  return {
    async byId(id: string): Promise<Salon | null> {
      const [row] = await db.select().from(salons).where(eq(salons.id, id));
      return row ?? null;
    },

    /** The salons a person is on the team of, in the order they joined. */
    async ofUser(userId: string): Promise<MySalon[]> {
      return db
        .select({ salon: salons, role: salonMembers.role, otherOwners: otherOwnersSql })
        .from(salonMembers)
        .innerJoin(salons, eq(salons.id, salonMembers.salonId))
        .where(eq(salonMembers.userId, userId))
        .orderBy(salonMembers.createdAt, salons.name);
    },

    /** The salon, if the person is on its team. */
    async membership(userId: string, salonId: string): Promise<MySalon | null> {
      const [row] = await db
        .select({ salon: salons, role: salonMembers.role, otherOwners: otherOwnersSql })
        .from(salonMembers)
        .innerJoin(salons, eq(salons.id, salonMembers.salonId))
        .where(and(eq(salonMembers.userId, userId), eq(salonMembers.salonId, salonId)));
      return row ?? null;
    },

    /** An unclaimed directory listing with this ABN: its owner should claim it, not make another. */
    async unclaimedListingByAbn(abn: string): Promise<Salon | null> {
      const [row] = await db
        .select()
        .from(salons)
        .where(
          and(
            eq(salons.abn, abn.replace(/\s+/g, "")),
            eq(salons.source, "directory"),
            unclaimed(),
            eq(salons.status, "active"),
          ),
        )
        .limit(1);
      return row ?? null;
    },

    /** A new salon, owned by the person who makes it. An account can make any number (D-11). */
    /** Whether this person owns a salon with this ABN that's already verified (another location). */
    async ownsVerifiedWithAbn(userId: string, abn: string, exceptSalonId?: string) {
      const [row] = await db
        .select({ id: salons.id })
        .from(salonMembers)
        .innerJoin(salons, eq(salons.id, salonMembers.salonId))
        .where(
          and(
            eq(salonMembers.userId, userId),
            eq(salonMembers.role, "owner"),
            eq(salons.abn, abn),
            eq(salons.abnStatus, "verified"),
            exceptSalonId ? ne(salons.id, exceptSalonId) : undefined,
          ),
        )
        .limit(1);
      return Boolean(row);
    },

    async create(ownerId: string, input: SalonInput, abn: AbnCheck, actor: Actor): Promise<Salon> {
      return retryOnSlugClash(() =>
        db.transaction(async (tx) => {
          // One person's creates happen one at a time, so two at once can't both pass the cap.
          await tx.select({ id: users.id }).from(users).where(eq(users.id, ownerId)).for("update");
          const [made] = await tx
            .select({ n: count() })
            .from(salonMembers)
            .innerJoin(salons, eq(salons.id, salonMembers.salonId))
            .where(
              and(
                eq(salonMembers.userId, ownerId),
                eq(salonMembers.role, "owner"),
                eq(salons.source, "owner"),
              ),
            );
          if ((made?.n ?? 0) >= LIMITS.salonsPerAccount) {
            throw new ApiError("conflict", {
              detail: `One account can create up to ${LIMITS.salonsPerAccount} salons`,
              hint: `Running more locations than that? Contact ${BRAND.supportEmail} and we'll add them.`,
            });
          }
          const place = await placeSlug(tx, "salon", {
            state: input.state,
            suburb: input.suburb,
            base: slugify(input.name),
          });
          const [row] = await tx
            .insert(salons)
            .values({
              ...salonValues(input),
              ...place,
              abnStatus: abn.status,
              abnEntityName: abn.entityName,
              source: "owner",
            })
            .returning();
          const salon = row as Salon;
          await recordAudit(tx, actor, {
            action: "salon.created",
            targetType: "salon",
            targetId: salon.id,
            after: { name: salon.name },
          });
          await addMember(tx, salon.id, ownerId, "owner", actor);
          return salon;
        }),
      );
    },

    /** A directory listing nobody owns yet (staff add these; the seed does too). */
    async addListing(
      input: {
        name: string;
        suburb: string;
        state: AuState;
        postcode: string;
        abn?: string | null | undefined;
        email?: string | null | undefined;
        phone?: string | null | undefined;
        website?: string | null | undefined;
        address?: string | null | undefined;
        about?: string | null | undefined;
      },
      actor: Actor,
    ): Promise<Salon> {
      return retryOnSlugClash(() =>
        db.transaction(async (tx) => {
          const place = await placeSlug(tx, "salon", {
            state: input.state,
            suburb: input.suburb,
            base: slugify(input.name),
          });
          const abn = input.abn?.replace(/\s+/g, "") || null;
          const [row] = await tx
            .insert(salons)
            .values({
              ...place,
              name: input.name,
              suburb: input.suburb,
              state: input.state,
              postcode: input.postcode,
              abn,
              // Not queued for staff: nobody owns the listing yet, and a claim checks the ABN (D-09).
              abnStatus: "not_started",
              email: input.email?.trim().toLowerCase() || null,
              phone: input.phone || null,
              website: input.website || null,
              address: input.address || null,
              about: input.about || null,
              source: "directory",
            })
            .returning();
          const salon = row as Salon;
          await recordAudit(tx, actor, {
            action: "directory.listing_added",
            targetType: "salon",
            targetId: salon.id,
            after: { name: salon.name },
          });
          return salon;
        }),
      );
    },
  };
}

/**
 * What can change on a salon: what an owner changes in their settings, plus the contact details
 * staff keep up to date on directory listings (D-04), any of which they can clear.
 */
export type SalonChanges = Partial<Omit<SalonUpdate, "phone">> & {
  phone?: string | null | undefined;
  email?: string | null | undefined;
  address?: string | null | undefined;
};

export function salonScope(db: Db, salonId: string) {
  const salonRow = async (tx: Executor = db, lock = false) => {
    const query = tx.select().from(salons).where(eq(salons.id, salonId));
    const [row] = lock ? await query.for("update") : await query;
    if (!row) {
      throw new ApiError("not_found", {
        detail: "That salon no longer exists",
        hint: "List your salons with GET /v1/employer/salons.",
      });
    }
    return row;
  };
  const jobRow = async (tx: Executor, jobId: string, lock = false) => {
    const query = tx
      .select()
      .from(jobs)
      .where(and(eq(jobs.id, jobId), eq(jobs.salonId, salonId)));
    const [row] = lock ? await query.for("update") : await query;
    if (!row) throw notFoundJob();
    return row;
  };

  const accessOf = (userId: string, tx: Executor = db) => salonAccessOf(tx, salonId, userId);

  return {
    get: () => salonRow(),

    /**
     * Sets (or with null, removes) the salon's logo or the wide picture across the top of its
     * page. Returns the file it replaced, for the caller to delete once this is saved.
     */
    async setPicture(
      kind: "logo" | "hero",
      key: string | null,
      actor: Actor,
    ): Promise<{ salon: Salon; previousKey: string | null }> {
      return db.transaction(async (tx) => {
        const before = await salonRow(tx, true);
        const column = kind === "logo" ? "logoKey" : "heroKey";
        const previousKey = before[column];
        const [row] = await tx
          .update(salons)
          .set({ [column]: key })
          .where(eq(salons.id, salonId))
          .returning();
        await recordAudit(tx, actor, {
          action: key ? `salon.${kind}_set` : `salon.${kind}_removed`,
          targetType: "salon",
          targetId: salonId,
          before: { [column]: previousKey },
          after: { [column]: key },
        });
        return { salon: row as Salon, previousKey };
      });
    },

    /**
     * Changes the salon's details. A new name, suburb or state gives it a new address, and the
     * old one redirects; its jobs' addresses (which carry the salon's name) follow.
     */
    async update(input: SalonChanges, abn: AbnCheck | null, actor: Actor): Promise<Salon> {
      return retryOnSlugClash(() =>
        db.transaction(async (tx) => {
          const before = await salonRow(tx, true);
          const name = input.name ?? before.name;
          const state = input.state ?? before.state;
          const suburb = input.suburb ?? before.suburb;
          const place = await placeSlug(
            tx,
            "salon",
            { state, suburb, base: slugify(name) },
            before,
          );
          if (!samePlace(place, before)) await writeRedirect(tx, "salon", before, salonId);
          const changes: Partial<typeof salons.$inferInsert> = { ...place };
          for (const [key, value] of Object.entries(input)) {
            if (value === undefined) continue;
            (changes as Record<string, unknown>)[key] =
              (key === "instagram" || key === "tiktok") && value !== null
                ? handle(String(value))
                : value;
          }
          if (abn) {
            changes.abnStatus = abn.status;
            changes.abnEntityName = abn.entityName;
          }
          const [row] = await tx
            .update(salons)
            .set(changes)
            .where(eq(salons.id, salonId))
            .returning();
          const salon = row as Salon;
          if (name !== before.name) {
            for (const job of await tx.select().from(jobs).where(eq(jobs.salonId, salonId))) {
              await moveJob(tx, job, {
                state: job.state,
                suburb: job.suburb,
                base: jobBaseSlug(job.title, name),
              });
            }
          }
          await recordAudit(tx, actor, {
            action: "salon.updated",
            targetType: "salon",
            targetId: salonId,
            before: Object.fromEntries(
              Object.keys(changes).map((key) => [key, before[key as keyof Salon]]),
            ),
            after: changes,
          });
          return salon;
        }),
      );
    },

    // ---------- Jobs ----------

    async jobs(): Promise<SalonJob[]> {
      return jobsWithCounts(db, eq(jobs.salonId, salonId));
    },

    async job(jobId: string): Promise<SalonJob> {
      const [row] = await jobsWithCounts(
        db,
        and(eq(jobs.salonId, salonId), eq(jobs.id, jobId)) as SQL,
      );
      if (!row) throw notFoundJob();
      return row;
    },

    /** `notifyUserIds`: who on the team hears about applications; null (the default) is everyone. */
    async createJob(
      input: JobInput,
      actor: Actor,
      notifyUserIds: string[] | null = null,
    ): Promise<Job> {
      return retryOnSlugClash(() =>
        db.transaction(async (tx) => {
          const salon = await salonRow(tx);
          const place = await placeSlug(tx, "job", {
            state: input.state,
            suburb: input.suburb,
            base: jobBaseSlug(input.title, salon.name),
          });
          const [row] = await tx
            .insert(jobs)
            .values({ ...jobValues(input), ...place, salonId, status: "draft", notifyUserIds })
            .returning();
          const job = row as Job;
          await recordAudit(tx, actor, {
            action: "job.created",
            targetType: "job",
            targetId: job.id,
            after: { title: job.title },
          });
          return job;
        }),
      );
    },

    /** Changes a job. A new title or place gives it a new address; the old one redirects. */
    async updateJob(
      jobId: string,
      input: JobInput,
      actor: Actor,
      notifyUserIds?: string[] | null,
    ): Promise<Job> {
      return retryOnSlugClash(() =>
        db.transaction(async (tx) => {
          const salon = await salonRow(tx);
          const before = await jobRow(tx, jobId, true);
          await moveJob(tx, before, {
            state: input.state,
            suburb: input.suburb,
            base: jobBaseSlug(input.title, salon.name),
          });
          const [row] = await tx
            .update(jobs)
            .set({
              ...jobValues(input),
              ...(notifyUserIds === undefined ? {} : { notifyUserIds }),
            })
            .where(eq(jobs.id, jobId))
            .returning();
          await recordAudit(tx, actor, {
            action: "job.updated",
            targetType: "job",
            targetId: jobId,
            before: { title: before.title, suburb: before.suburb, state: before.state },
            after: { title: input.title, suburb: input.suburb, state: input.state },
          });
          return row as Job;
        }),
      );
    },

    /**
     * Publishes (or relists) a job for 30 days: free while listings are free (`freeListings`, which
     * the caller reads from the site settings), then with a free period
     * staff gave the salon, then a listing credit (D-32). A credit is used up in the same transaction.
     * A job that is already live is left as it is, and nothing is charged. Relisting starts it
     * unfeatured: featured is bought per listing. `first` says it had never been live before.
     */
    async publish(
      jobId: string,
      freeListings: boolean,
      actor: Actor,
    ): Promise<{ job: Job; charged: boolean; first: boolean }> {
      return db.transaction(async (tx) => {
        const salon = await salonRow(tx, true);
        const job = await jobRow(tx, jobId, true);
        // (Security audit T-02, 2026-12-11) Staff took it down: only staff can bring it back.
        if (job.removedAt) {
          throw new ApiError("forbidden", {
            detail: `Salon Staff took this job down${job.removedReason ? `: ${job.removedReason}` : ""}`,
            hint: "Contact support@salonstaff.com.au if you think this is a mistake.",
          });
        }
        if (isLive(job)) return { job, charged: false, first: false };
        const entitlement = entitlementOf(salon, freeListings);
        if (!entitlement.ok) {
          if (entitlement.reason === "suspended") {
            throw new ApiError("salon_suspended", {
              detail: `Your salon is ${salon.status}${salon.statusReason ? `: ${salon.statusReason}` : ""}`,
              hint: "Contact support@salonstaff.com.au to sort it out.",
            });
          }
          throw new ApiError("listing_needed", {
            detail: "You need a listing to publish this job",
            hint: "Buy a listing with POST /v1/employer/salons/{salonId}/billing/checkout, then publish again.",
          });
        }
        if (entitlement.via === "credit") {
          const used = await tx
            .update(salons)
            .set({ listingCredits: sql`${salons.listingCredits} - 1` })
            .where(and(eq(salons.id, salonId), gt(salons.listingCredits, 0)))
            .returning({ id: salons.id });
          if (used.length === 0) {
            throw new ApiError("listing_needed", {
              detail: "You have no listings left",
              hint: "Buy a single listing with POST /v1/employer/salons/{salonId}/billing/checkout, then publish again.",
            });
          }
        }
        const now = new Date();
        const [row] = await tx
          .update(jobs)
          .set({
            status: "published",
            paidVia: entitlement.via,
            featured: false,
            publishedAt: now,
            expiresAt: new Date(now.getTime() + PRICING.listingDurationDays * DAY_MS),
          })
          .where(eq(jobs.id, jobId))
          .returning();
        await recordAudit(tx, actor, {
          action: "job.published",
          targetType: "job",
          targetId: jobId,
          before: { status: job.status },
          after: { status: "published", paidVia: entitlement.via },
        });
        return {
          job: row as Job,
          charged: entitlement.via === "credit",
          // Never live before: the one time job seekers nearby are told about it (D-48).
          first: job.publishedAt === null,
        };
      });
    },

    async close(jobId: string, actor: Actor): Promise<Job> {
      return db.transaction(async (tx) => {
        const before = await jobRow(tx, jobId, true);
        if (before.status === "closed") return before;
        const [row] = await tx
          .update(jobs)
          .set({ status: "closed" })
          .where(eq(jobs.id, jobId))
          .returning();
        await recordAudit(tx, actor, {
          action: "job.closed",
          targetType: "job",
          targetId: jobId,
          before: { status: before.status },
          after: { status: "closed" },
        });
        return row as Job;
      });
    },

    // ---------- Applicants ----------

    /**
     * Who applied for one of the salon's jobs, newest first. Banned people are left out. Opening
     * the list marks new applications as viewed (`markViewed`).
     */
    async applicants(
      jobId: string,
      options: { markViewed: boolean; actor: Actor },
    ): Promise<{ job: Job; applicants: Applicant[] }> {
      const job = await jobRow(db, jobId);
      const rows = await db
        .select({
          application: applications,
          email: users.email,
          phoneNumber: users.phoneNumber,
          profile: seekerProfiles,
        })
        .from(applications)
        .innerJoin(users, eq(users.id, applications.seekerId))
        .leftJoin(seekerProfiles, eq(seekerProfiles.userId, applications.seekerId))
        .where(
          and(
            eq(applications.jobId, jobId),
            isNull(users.suspendedAt),
            ne(applications.status, "withdrawn"),
          ),
        )
        .orderBy(desc(applications.createdAt));
      const fresh = rows.filter((r) => r.application.status === "submitted");
      if (options.markViewed && fresh.length > 0) {
        await db.transaction(async (tx) => {
          await tx
            .update(applications)
            .set({ status: "viewed", statusChangedAt: new Date() })
            .where(
              and(
                eq(applications.jobId, jobId),
                eq(applications.status, "submitted"),
                inArray(
                  applications.id,
                  fresh.map((r) => r.application.id),
                ),
              ),
            );
          await recordAudit(tx, options.actor, {
            action: "applications.viewed",
            targetType: "job",
            targetId: jobId,
            after: { count: fresh.length },
          });
        });
      }
      const checks = await summariesFor(
        db,
        rows.map((r) => r.application.seekerId),
      );
      return {
        job,
        applicants: rows.map((r) => {
          const isNew = r.application.status === "submitted";
          return {
            application: {
              ...r.application,
              status: isNew && options.markViewed ? "viewed" : r.application.status,
            },
            isNew,
            user: {
              id: r.application.seekerId,
              userId: r.application.seekerId,
              email: r.email,
              phoneNumber: r.phoneNumber,
            },
            profile: r.profile,
            checks: checks.get(r.application.seekerId) as CheckSummary,
          };
        }),
      };
    },

    /** One application to this salon's jobs, from someone who isn't banned. */
    async application(applicationId: string): Promise<Application> {
      const [row] = await db
        .select({ application: applications })
        .from(applications)
        .innerJoin(jobs, eq(jobs.id, applications.jobId))
        .innerJoin(users, eq(users.id, applications.seekerId))
        .where(
          and(
            eq(applications.id, applicationId),
            eq(jobs.salonId, salonId),
            isNull(users.suspendedAt),
            ne(applications.status, "withdrawn"),
          ),
        );
      if (!row) throw notFoundApplication();
      return row.application;
    },

    /**
     * Moves an application along (D-51): a note in the conversation with them (only the team sees
     * it unless they're told), with the salon's message after it if they're told, and the
     * conversation closed if asked. Returns what the caller needs to tell the person, and the notes
     * and message for the live conversation.
     */
    async setApplicationStatus(
      applicationId: string,
      status: SalonApplicationStatus,
      actor: Actor,
      options: {
        /** Whether the applicant is told (`statusChangeTold`). */
        told: boolean;
        /** Who on the team made the change: the notes and message are theirs. */
        senderId: string;
        /** Sent with the change, only when they're told. */
        message?: string | undefined;
        closeConversation?: boolean | undefined;
      },
    ): Promise<{
      application: Application;
      before: ApplicationStatus;
      job: Job;
      contact: Contact;
      /** What went into the conversation, oldest first, for the live room. */
      added: ConversationMessage[];
      room: string;
    }> {
      return db.transaction(async (tx) => {
        const [row] = await tx
          .select({
            application: applications,
            job: jobs,
            email: users.email,
            phoneNumber: users.phoneNumber,
          })
          .from(applications)
          .innerJoin(jobs, eq(jobs.id, applications.jobId))
          .innerJoin(users, eq(users.id, applications.seekerId))
          .where(
            and(
              eq(applications.id, applicationId),
              eq(jobs.salonId, salonId),
              isNull(users.suspendedAt),
              ne(applications.status, "withdrawn"),
            ),
          )
          .for("update", { of: applications });
        if (!row) throw notFoundApplication();
        const seekerId = row.application.seekerId;
        const changed = row.application.status !== status;
        const told = changed && options.told;
        const message = told ? options.message?.trim() : undefined;
        if (message) {
          const found = await accessOf(seekerId, tx);
          if (!found?.access.message) {
            throw new ApiError("conflict", {
              detail: "This person doesn't take messages",
              hint: "Move them without a message, or call them if their profile shows a number.",
            });
          }
        }
        const [updated] = await tx
          .update(applications)
          .set(changed ? { status, statusChangedAt: new Date() } : { status })
          .where(eq(applications.id, applicationId))
          .returning();
        const added: ConversationMessage[] = [];
        if (changed || options.closeConversation) {
          const conversationId = await conversationFor(tx, salonId, seekerId);
          if (changed) {
            await recordAudit(tx, actor, {
              action: "application.status_changed",
              targetType: "application",
              targetId: applicationId,
              before: { status: row.application.status },
              after: { status, told, messaged: Boolean(message) },
            });
            added.push(
              await addMessage(tx, {
                conversationId,
                from: "salon",
                kind: "status_changed",
                senderId: options.senderId,
                body: noteBody("status_changed", status),
                applicationId,
                fromStatus: row.application.status,
                toStatus: status,
                seekerSees: told,
              }),
            );
          }
          if (message && !options.closeConversation) {
            // Writing to them reopens a closed conversation, as a message does.
            const reopened = await setConversationClosed(tx, {
              conversationId,
              closed: false,
              from: "salon",
              by: options.senderId,
            });
            if (reopened) added.push(reopened);
          }
          if (message) {
            const sent = await addMessage(tx, {
              conversationId,
              from: "salon",
              senderId: options.senderId,
              body: message,
              applicationId,
            });
            await recordAudit(tx, actor, {
              action: "conversation.message_sent",
              targetType: "conversation",
              targetId: conversationId,
              after: { from: "salon", messageId: sent.id, salonId, seekerId, cold: false },
            });
            added.push(sent);
          }
          if (options.closeConversation) {
            const closed = await setConversationClosed(tx, {
              conversationId,
              closed: true,
              from: "salon",
              by: options.senderId,
            });
            if (closed) {
              await recordAudit(tx, actor, {
                action: "conversation.closed",
                targetType: "conversation",
                targetId: conversationId,
                after: { salonId, seekerId },
              });
              added.push(closed);
            }
          }
        }
        return {
          application: updated as Application,
          before: row.application.status,
          job: row.job,
          contact: { userId: seekerId, email: row.email, phoneNumber: row.phoneNumber },
          added,
          room: roomOf(salonId, seekerId),
        };
      });
    },

    /**
     * Closes or reopens the conversation with someone (D-51). Closed, they can't write to the
     * salon until it's reopened. Returns the note, or null if it was already so.
     */
    async setConversationClosed(
      seekerId: string,
      closed: boolean,
      userId: string,
      actor: Actor,
    ): Promise<{ note: ConversationMessage | null; room: string }> {
      // Closing only stops them writing: allowed with someone the salon can no longer see.
      if (!(await accessOf(seekerId))) throw notFoundCandidate();
      return db.transaction(async (tx) => {
        const found = await findConversation(tx, salonId, seekerId);
        if (!found) {
          throw new ApiError("not_found", {
            detail: "You haven't a conversation with this person yet",
            hint: "Write to them first, or move one of their applications along.",
          });
        }
        const note = await setConversationClosed(tx, {
          conversationId: found.id,
          closed,
          from: "salon",
          by: userId,
        });
        if (note) {
          await recordAudit(tx, actor, {
            action: closed ? "conversation.closed" : "conversation.reopened",
            targetType: "conversation",
            targetId: found.id,
            after: { salonId, seekerId },
          });
        }
        return { note, room: roomOf(salonId, seekerId) };
      });
    },

    access: (userId: string) => accessOf(userId),

    /**
     * A person's full profile, if this salon may see it (D-13): they applied to one of its jobs,
     * or their profile is open to salons and not hidden from this one. Never a banned person.
     */
    async candidate(userId: string): Promise<Candidate | null> {
      const found = await accessOf(userId);
      if (!found?.access.view) {
        if (found?.access.needsCheck) throw uncheckedSalon();
        return null;
      }
      // A profile view for them to see (D-43): one a day per salon. A read, so no audit line.
      await db
        .insert(profileViews)
        .values({ seekerId: userId, salonId, day: new Date().toISOString().slice(0, 10) })
        .onConflictDoNothing();
      const [profile, applied] = await Promise.all([
        fullProfileOf(db, userId),
        db
          .select({ application: applications, jobTitle: jobs.title })
          .from(applications)
          .innerJoin(jobs, eq(jobs.id, applications.jobId))
          .where(
            and(
              eq(applications.seekerId, userId),
              eq(jobs.salonId, salonId),
              ne(applications.status, "withdrawn"),
            ),
          )
          .orderBy(desc(applications.createdAt)),
      ]);
      if (!profile) return null;
      return {
        ...profile,
        contact: found.contact,
        access: found.access,
        applications: applied.map((r) => ({ ...r.application, jobTitle: r.jobTitle })),
      };
    },

    /**
     * A look at a person's verified mobile, within the salon's daily cap (D-13). It's recorded,
     * and shown in their conversation with the salon (D-19). A second look at the same number
     * within a day isn't counted or shown again.
     */
    async viewNumber(
      userId: string,
      senderId: string,
      actor: Actor,
    ): Promise<{ contact: Contact; firstName: string; added: ConversationMessage | null }> {
      return db.transaction(async (tx) => {
        // One salon's looks happen one at a time, so two at once can't both pass the cap.
        const [salon] = await tx.select().from(salons).where(eq(salons.id, salonId)).for("update");
        if (salon?.status !== "active") {
          throw new ApiError("forbidden", {
            detail: "This salon can't contact job seekers right now",
            hint: "Contact support if you think this is a mistake.",
          });
        }
        const found = visibleOrThrow(await accessOf(userId, tx));
        if (found.access.phoneAfterCheck) throw numberAfterCheck();
        if (!found.access.phone) {
          throw new ApiError("conflict", {
            detail: "This person doesn't share their number",
            hint: "Send them a message instead.",
          });
        }
        const dayAgo = new Date(Date.now() - DAY_MS);
        const today = (extra: SQL) =>
          tx
            .select({ n: count() })
            .from(profileContacts)
            .where(
              and(
                eq(profileContacts.salonId, salonId),
                eq(profileContacts.kind, "phone"),
                gt(profileContacts.createdAt, dayAgo),
                extra,
              ),
            )
            .then(([row]) => row?.n ?? 0);
        const [salonToday, personToday, [sender]] = await Promise.all([
          today(sql`true`),
          today(eq(profileContacts.seekerId, userId)),
          // The same person's looks from every salon they're on.
          tx
            .select({ n: count() })
            .from(profileContacts)
            .where(
              and(
                eq(profileContacts.senderId, senderId),
                eq(profileContacts.kind, "phone"),
                gt(profileContacts.createdAt, dayAgo),
              ),
            ),
        ]);
        const [profile] = await tx
          .select({ firstName: seekerProfiles.firstName })
          .from(seekerProfiles)
          .where(eq(seekerProfiles.userId, userId));
        const result = { contact: found.contact, firstName: profile?.firstName ?? "" };
        if (personToday > 0) return { ...result, added: null };
        const limit = contactLimitReached({
          kind: "phone",
          salonToday,
          senderToday: sender?.n ?? 0,
        });
        if (limit) {
          throw new ApiError("rate_limited", {
            detail: CONTACT_LIMIT_DETAIL[limit],
            hint: "Try again tomorrow.",
          });
        }
        const [row] = await tx
          .insert(profileContacts)
          .values({ seekerId: userId, salonId, senderId, kind: "phone" })
          .returning({ id: profileContacts.id });
        const added = await addMessage(tx, {
          conversationId: await conversationFor(tx, salonId, userId),
          from: "salon",
          kind: "number_viewed",
          senderId,
        });
        await recordAudit(tx, actor, {
          action: "profile.number_revealed",
          targetType: "user",
          targetId: userId,
          after: { salonId, contactId: row?.id },
        });
        return { ...result, added };
      });
    },

    /**
     * Who to tell about a new application for one of the salon's jobs: the people the job names, or
     * everyone on the team; only those still on it, and not banned.
     */
    async applicationContacts(job: Pick<Job, "notifyUserIds">): Promise<Contact[]> {
      const chosen = job.notifyUserIds;
      if (chosen && chosen.length === 0) return [];
      return db
        .select({ userId: users.id, email: users.email, phoneNumber: users.phoneNumber })
        .from(salonMembers)
        .innerJoin(users, eq(users.id, salonMembers.userId))
        .where(
          and(
            eq(salonMembers.salonId, salonId),
            isNull(users.suspendedAt),
            chosen ? inArray(salonMembers.userId, chosen) : undefined,
          ),
        );
    },

    // ---------- Billing ----------

    async payments(limit = 20): Promise<Payment[]> {
      return db
        .select()
        .from(payments)
        .where(eq(payments.salonId, salonId))
        .orderBy(desc(payments.createdAt))
        .limit(limit);
    },

    /** One of the salon's payments; another salon's isn't found. */
    async payment(paymentId: string): Promise<Payment> {
      const [row] = await db
        .select()
        .from(payments)
        .where(and(eq(payments.salonId, salonId), eq(payments.id, paymentId)));
      if (!row) {
        throw new ApiError("not_found", {
          detail: "Your salon has no payment with that ID",
          hint: "List your payments with GET /v1/employer/salons/{salonId}/billing and use an `id` from there.",
        });
      }
      return row;
    },

    async setStripeCustomer(customerId: string, actor: Actor): Promise<void> {
      await db.transaction(async (tx) => {
        await tx.update(salons).set({ stripeCustomerId: customerId }).where(eq(salons.id, salonId));
        await recordAudit(tx, actor, {
          action: "salon.stripe_customer_set",
          targetType: "salon",
          targetId: salonId,
        });
      });
    },

    /** A purchase waiting for checkout. `checkoutRef` can be set later, once Stripe has given one. */
    async startPayment(
      input: {
        kind: PaymentKind;
        amountCents: number;
        provider: "stripe" | "mock";
        checkoutRef?: string;
        /** The job a `featured` payment features. */
        jobId?: string;
      },
      actor: Actor,
    ): Promise<Payment> {
      return db.transaction(async (tx) => {
        const [row] = await tx
          .insert(payments)
          .values({
            salonId,
            ...input,
            checkoutRef: input.checkoutRef ?? null,
            jobId: input.jobId ?? null,
          })
          .returning();
        const payment = row as Payment;
        await recordAudit(tx, actor, {
          action: "payment.started",
          targetType: "payment",
          targetId: payment.id,
          after: { kind: input.kind, amountCents: input.amountCents, provider: input.provider },
        });
        return payment;
      });
    },

    /** Checkouts to feature this job that were started and not finished. */
    async openFeaturedCheckouts(
      jobId: string,
    ): Promise<{ id: string; checkoutRef: string | null }[]> {
      return db
        .select({ id: payments.id, checkoutRef: payments.checkoutRef })
        .from(payments)
        .where(
          and(
            eq(payments.salonId, salonId),
            eq(payments.status, "pending"),
            eq(payments.kind, "featured"),
            eq(payments.jobId, jobId),
          ),
        );
    },

    /** Marks an unfinished checkout failed, once it can no longer be paid: a new one replaces it. */
    async endCheckout(paymentId: string, actor: Actor): Promise<void> {
      await db.transaction(async (tx) => {
        const [row] = await tx
          .update(payments)
          .set({ status: "failed" })
          .where(
            and(
              eq(payments.id, paymentId),
              eq(payments.salonId, salonId),
              eq(payments.status, "pending"),
            ),
          )
          .returning({ id: payments.id });
        if (!row) return;
        await recordAudit(tx, actor, {
          action: "payment.failed",
          targetType: "payment",
          targetId: row.id,
          reason: "Replaced by a new checkout",
        });
      });
    },

    async setCheckoutRef(paymentId: string, checkoutRef: string): Promise<void> {
      await db
        .update(payments)
        .set({ checkoutRef })
        .where(and(eq(payments.id, paymentId), eq(payments.salonId, salonId)));
    },
  };
}

/** Jobs with how many (not banned) people applied, and how many of those are new. */
export async function jobsWithCounts(db: Executor, where: SQL): Promise<SalonJob[]> {
  const rows = await db
    .select({
      job: jobs,
      // Written out in full: Drizzle leaves the table off a column in a one-table query.
      applicants: sql<number>`(select count(*)::int from applications a join users u on u.id = a.seeker_id where a.job_id = "jobs"."id" and a.status <> 'withdrawn' and u.suspended_at is null)`,
      newApplicants: sql<number>`(select count(*)::int from applications a join users u on u.id = a.seeker_id where a.job_id = "jobs"."id" and a.status = 'submitted' and u.suspended_at is null)`,
    })
    .from(jobs)
    .where(where)
    .orderBy(desc(jobs.createdAt));
  return rows.map((r) => ({ ...r.job, applicants: r.applicants, newApplicants: r.newApplicants }));
}

/** Gives a job the slug its title, salon and place call for, redirecting its old public address. */
async function moveJob(
  tx: Executor,
  job: Job,
  wanted: { state: AuState; suburb: string; base: string },
): Promise<void> {
  const place = await placeSlug(tx, "job", wanted, job);
  if (samePlace(place, job)) return;
  // Only an ad that was published has an address anyone could have linked to.
  if (job.publishedAt) await writeRedirect(tx, "job", job, job.id);
  await tx.update(jobs).set(place).where(eq(jobs.id, job.id));
}

export type SalonScope = ReturnType<typeof salonScope>;
