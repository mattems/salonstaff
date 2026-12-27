/**
 * One signed-in person's own data: their account, job seeker profile and its sections, checks,
 * applications and saved jobs. Everything here is scoped to `userId`.
 */
import {
  type AboutStyle,
  ApiError,
  type ApplyInput,
  AWAITING_DECISION_STATUSES,
  CONTACT_LIMITS,
  type EducationInput,
  type EndorsementRequestInput,
  type ExperienceInput,
  type JobRoleInfo,
  nameChangeExpiresIdentity,
  noteBody,
  PROFILE_LIMITS,
  PROGRESSED_STATUSES,
  type ProfileDetailsInput,
  type ProfileSettingsInput,
  type SeekerProfileInput,
  type SiteSettings,
  shareCode,
  uuidv7,
  WITHDRAWABLE_STATUSES,
} from "@salonstaff/shared";
import {
  and,
  asc,
  count,
  countDistinct,
  desc,
  eq,
  gt,
  gte,
  inArray,
  isNotNull,
  isNull,
  max,
  ne,
  notInArray,
  or,
  sql,
} from "drizzle-orm";
import { type Actor, type Executor, recordAudit } from "./audit";
import {
  type CheckSummary,
  type EducationCheck,
  educationChecks,
  evidenceOf,
  summarise,
  verifiedContactFor,
  verifiedContactOf,
} from "./checks";
import { codeLimits } from "./code-limits";
import {
  addMessage,
  type ConversationMessage,
  conversationFor,
  findConversation,
  roomOf,
  setConversationClosed,
} from "./conversation-rows";
import {
  blockedBySalonSql,
  lastTextFromSql,
  seekerConversations,
  seekerUnreadSql,
} from "./conversations";
import type { Db } from "./index";
import { readJobRoles } from "./job-roles";
import { blockSalon, isBlockedBySalon } from "./reports";
import { type MySalon, salonsFor } from "./salon";
import {
  applications,
  auditLog,
  conversations,
  jobs,
  portfolioItems,
  type profileContacts,
  profileViews,
  salonClaims,
  salonMembers,
  salons,
  savedJobs,
  seekerChecks,
  seekerEducation,
  seekerEndorsements,
  seekerExperience,
  seekerHiddenSalons,
  seekerProfiles,
  shareLinkVisits,
  users,
} from "./schema";
import { readSiteSettings } from "./site-settings";
import { releaseSalonsOf } from "./team";
import { type JobWithSalon, liveJob, publicJob } from "./visibility";

export type User = typeof users.$inferSelect;
export type SeekerProfile = typeof seekerProfiles.$inferSelect;
export type Experience = typeof seekerExperience.$inferSelect;
export type Education = typeof seekerEducation.$inferSelect;
export type PortfolioItem = typeof portfolioItems.$inferSelect;
export type Application = typeof applications.$inferSelect;
export type Endorsement = typeof seekerEndorsements.$inferSelect;
export type ProfileContact = typeof profileContacts.$inferSelect;
type Salon = typeof salons.$inferSelect;

export interface FullProfile {
  profile: SeekerProfile;
  experience: Experience[];
  /** With each entry's qualification check, if one was sent. */
  education: (Education & { check: EducationCheck | null })[];
  portfolio: PortfolioItem[];
  checks: CheckSummary;
  /** Shown endorsements only, newest first, with the referee's salon on Salon Staff if any. */
  endorsements: ShownEndorsement[];
}

export interface ShownEndorsement {
  endorsement: Endorsement;
  refereeSalon: Pick<Salon, "name" | "state" | "suburbSlug" | "slug" | "listed"> | null;
}

/** Shown endorsements for a profile, newest first. */
export async function shownEndorsementsOf(
  db: Executor,
  userId: string,
): Promise<ShownEndorsement[]> {
  return db
    .select({
      endorsement: seekerEndorsements,
      refereeSalon: {
        name: salons.name,
        state: salons.state,
        suburbSlug: salons.suburbSlug,
        slug: salons.slug,
        listed: salons.listed,
      },
    })
    .from(seekerEndorsements)
    .leftJoin(salons, eq(salons.id, seekerEndorsements.refereeSalonId))
    .where(and(eq(seekerEndorsements.userId, userId), eq(seekerEndorsements.status, "shown")))
    .orderBy(desc(seekerEndorsements.writtenAt));
}

/** A person's whole profile, as they and the salons they applied to see it. */
export async function fullProfileOf(db: Executor, userId: string): Promise<FullProfile | null> {
  const [profile] = await db.select().from(seekerProfiles).where(eq(seekerProfiles.userId, userId));
  if (!profile) return null;
  const [experience, education, portfolio, checkRows, endorsements, contact] = await Promise.all([
    db.select().from(seekerExperience).where(eq(seekerExperience.userId, userId)),
    db
      .select()
      .from(seekerEducation)
      .where(eq(seekerEducation.userId, userId))
      .orderBy(sql`${seekerEducation.year} desc nulls last`, desc(seekerEducation.createdAt)),
    db
      .select()
      .from(portfolioItems)
      .where(eq(portfolioItems.userId, userId))
      .orderBy(asc(portfolioItems.sortOrder), asc(portfolioItems.createdAt)),
    db.select().from(seekerChecks).where(eq(seekerChecks.userId, userId)),
    shownEndorsementsOf(db, userId),
    verifiedContactFor(db, userId),
  ]);
  // Current roles (no end month) first, then the most recent.
  experience.sort(
    (a, b) =>
      (a.endMonth ? 1 : 0) - (b.endMonth ? 1 : 0) ||
      b.startMonth.localeCompare(a.startMonth) ||
      b.createdAt.getTime() - a.createdAt.getTime(),
  );
  const checkOf = educationChecks(checkRows);
  return {
    profile,
    experience,
    education: education.map((e) => ({ ...e, check: checkOf.get(e.id) ?? null })),
    portfolio,
    checks: summarise(checkRows, contact),
    endorsements,
  };
}

const noProfile = () =>
  new ApiError("conflict", {
    detail: "Save your basic details first",
    hint: "Send your name, location and roles with PUT /v1/me/profile, then add the rest.",
  });

/** "@jess", "https://www.tiktok.com/@jess/" → "jess". */
export const handle = (value: string | undefined) =>
  value
    ?.replace(/^https?:\/\/(www\.)?(instagram|tiktok)\.com\//i, "")
    .replace(/^@+/, "")
    .replace(/\/+$/, "") || null;

/** The profile columns the basics form sets. */
export const profileValues = (input: SeekerProfileInput) => ({
  firstName: input.firstName,
  lastName: input.lastName,
  headline: input.headline ?? null,
  about: input.about ?? null,
  suburb: input.suburb,
  state: input.state,
  postcode: input.postcode,
  roles: input.roles,
  yearsExperience: input.yearsExperience,
  instagram: handle(input.instagram),
  tiktok: handle(input.tiktok),
  rightToWork: input.rightToWork,
  openToWork: input.openToWork,
});

const dedupe = (tags: string[]) => [...new Map(tags.map((t) => [t.toLowerCase(), t])).values()];

export interface Account {
  user: User;
  profile: SeekerProfile | null;
  checks: CheckSummary;
  /** The salons they're on the team of (D-11), in the order they joined. */
  salons: MySalon[];
  /** Salon messages they haven't read (D-19). */
  unreadMessages: number;
  /** Their applications a salon moved on since they last opened their applications (D-43). */
  applicationUpdates: number;
  /**
   * A salon account's claims waiting for a code or for staff (D-22, D-61), newest first, so a
   * claim with staff isn't mistaken for having no salon yet. A job seeker's account has none.
   */
  pendingClaims: PendingClaim[];
  /** The site-wide switches (D-29), so the website and app know what to offer. */
  features: SiteSettings;
  /** The job roles (D-72), retired ones too, in staff's order: the app's pickers and labels. */
  jobRoles: JobRoleInfo[];
}

export interface PendingClaim {
  id: string;
  status: "pending_email" | "pending_owners" | "pending_review";
  salon: { id: string; name: string };
  createdAt: Date;
}

/** How their search is going, for their profile page (D-43). */
export interface MyActivity {
  /** Applications still in play (`applicationIsActive`, D-50). */
  activeApplications: number;
  /** Conversations where the salon wrote last and they can reply (`awaitingReply`, D-50). */
  awaitingReply: number;
  /** Applications they've sent and not withdrawn. */
  applications: number;
  /** Of those, the ones a salon has opened or moved on. */
  seenBySalons: number;
  /** Salons that opened their profile in the last 30 days, counted once a day each. */
  profileViews: number;
  /** Different people who opened their share link in the last 30 days (D-49). */
  linkVisitors: number;
}

/** Statuses that are the salon's doing, so they count as seen and as updates. */
const SALON_STATUSES_EXCLUDED = ["submitted", "withdrawn"] as const;

export interface MyApplication extends JobWithSalon {
  application: Application;
  /** The salon's messages they haven't read (D-17). */
  unread: number;
}

/** The jobs in a list that someone has applied for (and not withdrawn) and saved, by job ID. */
export interface JobMarks {
  applied: ReadonlySet<string>;
  saved: ReadonlySet<string>;
}

/** Nobody signed in, or nothing to mark. */
export const NO_JOB_MARKS: JobMarks = { applied: new Set(), saved: new Set() };

/** `ids` must be every one of `theirs`, once each, or it's refused (`conflict`). */
function requireWholePortfolio(theirs: string[], ids: string[]): void {
  const mine = new Set(theirs);
  const whole =
    new Set(ids).size === ids.length && ids.length === mine.size && ids.every((id) => mine.has(id));
  if (!whole) {
    throw new ApiError("conflict", {
      detail: "That isn't the list of your portfolio photos as it is now",
      hint: "Get your profile again (GET /v1/me/profile) and send every portfolio `id`, once each, in the order you want.",
    });
  }
}

export function seeker(db: Db, userId: string) {
  const profileRow = async (tx: Executor = db) => {
    const [row] = await tx.select().from(seekerProfiles).where(eq(seekerProfiles.userId, userId));
    return row ?? null;
  };
  const requireProfile = async (tx: Executor) => {
    const row = await profileRow(tx);
    if (!row) throw noProfile();
    return row;
  };
  /**
   * The profile was changed or checked: its `updated_at` is when it was last known to be current
   * (D-24), so adding or removing portfolio photos, experience or qualifications counts too.
   */
  const touch = (tx: Executor) =>
    tx
      .update(seekerProfiles)
      .set({ updatedAt: new Date() })
      .where(eq(seekerProfiles.userId, userId));

  return {
    async account(): Promise<Account | null> {
      const [user] = await db.select().from(users).where(eq(users.id, userId));
      if (!user) return null;
      const [
        profile,
        checkRows,
        mySalons,
        unreadMessages,
        features,
        jobRoles,
        [updates],
        claimRows,
      ] = await Promise.all([
        profileRow(),
        db.select().from(seekerChecks).where(eq(seekerChecks.userId, userId)),
        salonsFor(db).ofUser(userId),
        seekerConversations(db, userId).unreadCount(),
        readSiteSettings(db),
        readJobRoles(db),
        db
          .select({ n: count() })
          .from(applications)
          .where(
            and(
              eq(applications.seekerId, userId),
              notInArray(applications.status, [...SALON_STATUSES_EXCLUDED]),
              user.applicationsSeenAt
                ? gt(applications.statusChangedAt, user.applicationsSeenAt)
                : isNotNull(applications.statusChangedAt),
            ),
          ),
        user.kind === "salon"
          ? db
              .select({
                id: salonClaims.id,
                status: salonClaims.status,
                createdAt: salonClaims.createdAt,
                salon: { id: salons.id, name: salons.name },
              })
              .from(salonClaims)
              .innerJoin(salons, eq(salons.id, salonClaims.salonId))
              .where(
                and(
                  eq(salonClaims.userId, userId),
                  inArray(salonClaims.status, [
                    "pending_email",
                    "pending_owners",
                    "pending_review",
                  ]),
                ),
              )
              .orderBy(desc(salonClaims.createdAt))
          : Promise.resolve([]),
      ]);
      return {
        user,
        profile,
        checks: summarise(checkRows, verifiedContactOf(user)),
        salons: mySalons,
        // The inbox: their conversations with salons (D-19).
        unreadMessages,
        applicationUpdates: updates?.n ?? 0,
        pendingClaims: claimRows.map((row) => ({
          ...row,
          status:
            row.status === "pending_review" || row.status === "pending_owners"
              ? row.status
              : "pending_email",
        })),
        features,
        jobRoles,
      };
    },

    profile: () => profileRow(),
    fullProfile: () => fullProfileOf(db, userId),

    /**
     * Changes the account's name: what a salon's team and invite emails show. A job seeker's name
     * follows their profile instead, so they change it there.
     */
    async rename(name: string, actor: Actor): Promise<User> {
      return db.transaction(async (tx) => {
        const [before] = await tx.select().from(users).where(eq(users.id, userId)).for("update");
        if (!before) throw new ApiError("unauthenticated", { hint: "Sign in again." });
        if (await profileRow(tx)) {
          throw new ApiError("conflict", {
            detail: "Your name comes from your job seeker profile",
            hint: "Change your first and last name with PUT /v1/me/profile.",
          });
        }
        if (before.name === name) return before;
        const [row] = await tx.update(users).set({ name }).where(eq(users.id, userId)).returning();
        await recordAudit(tx, actor, {
          action: "user.renamed",
          targetType: "user",
          targetId: userId,
          before: { name: before.name },
          after: { name },
        });
        return row as User;
      });
    },

    /**
     * A salon account's phone (D-61): optional, as typed, never verified or a way in. Null clears
     * it. A job seeker's account has its verified mobile instead.
     */
    async setContactPhone(phone: string | null, actor: Actor): Promise<void> {
      await db.transaction(async (tx) => {
        const [before] = await tx.select().from(users).where(eq(users.id, userId)).for("update");
        if (!before) throw new ApiError("unauthenticated", { hint: "Sign in again." });
        if (before.kind !== "salon") {
          throw new ApiError("conflict", {
            detail: "Job seekers have their verified mobile instead",
            hint: "Change your mobile with POST /v1/me/mobile.",
          });
        }
        if (before.contactPhone === phone) return;
        await tx
          .update(users)
          .set({ contactPhone: phone, updatedAt: new Date() })
          .where(eq(users.id, userId));
        await recordAudit(tx, actor, {
          action: "user.contact_phone_changed",
          targetType: "user",
          targetId: userId,
          before: { contactPhone: before.contactPhone },
          after: { contactPhone: phone },
        });
      });
    },

    /**
     * Creates or replaces the basics. The account's name follows the profile's. A new name after
     * the ID check passed expires that check: they verify their ID again (D-16).
     */
    async saveProfile(input: SeekerProfileInput, actor: Actor): Promise<SeekerProfile> {
      const values = profileValues(input);
      return db.transaction(async (tx) => {
        const before = await profileRow(tx);
        if (before && nameChangeExpiresIdentity(before, input)) {
          const expired = await tx
            .update(seekerChecks)
            .set({ status: "expired", updatedAt: new Date() })
            .where(
              and(
                eq(seekerChecks.userId, userId),
                eq(seekerChecks.kind, "identity"),
                eq(seekerChecks.status, "verified"),
              ),
            )
            .returning({ id: seekerChecks.id });
          for (const check of expired) {
            await recordAudit(tx, actor, {
              action: "check.expired",
              targetType: "check",
              targetId: check.id,
              reason: "name_changed",
            });
          }
        }
        const [row] = await tx
          .insert(seekerProfiles)
          .values({ userId, ...values })
          .onConflictDoUpdate({ target: seekerProfiles.userId, set: values })
          .returning();
        await tx
          .update(users)
          .set({ name: `${input.firstName} ${input.lastName}` })
          .where(eq(users.id, userId));
        await recordAudit(tx, actor, {
          action: before ? "profile.updated" : "profile.created",
          targetType: "user",
          targetId: userId,
        });
        return row as SeekerProfile;
      });
    },

    async saveDetails(input: ProfileDetailsInput, actor: Actor): Promise<void> {
      await db.transaction(async (tx) => {
        await requireProfile(tx);
        await tx
          .update(seekerProfiles)
          .set({
            specialties: dedupe(input.specialties),
            brands: dedupe(input.brands),
            availableDays: [...new Set(input.availableDays)],
            employmentTypes: [...new Set(input.employmentTypes)],
            availableFrom: input.availableFrom ?? null,
            travelKm: input.travelKm ?? null,
            payMin: input.payMin ?? null,
            payPeriod: input.payPeriod,
          })
          .where(eq(seekerProfiles.userId, userId));
        await recordAudit(tx, actor, {
          action: "profile.details_updated",
          targetType: "user",
          targetId: userId,
        });
      });
    },

    /**
     * Who sees the profile and how salons may contact them (D-13). Going public makes a share
     * code the first time.
     */
    /** "Yes, it's still current" (D-24): marks the profile as checked now, without changing it. */
    async confirmCurrent(actor: Actor): Promise<SeekerProfile> {
      return db.transaction(async (tx) => {
        await requireProfile(tx);
        const [row] = await tx
          .update(seekerProfiles)
          .set({ updatedAt: new Date() })
          .where(eq(seekerProfiles.userId, userId))
          .returning();
        await recordAudit(tx, actor, {
          action: "profile.confirmed_current",
          targetType: "user",
          targetId: userId,
        });
        return row as SeekerProfile;
      });
    },

    /**
     * When AI last wrote them a headline and about (D-26), or null if it never has. A draft whose
     * writer failed (`profile.about_draft_failed`) doesn't count.
     */
    async lastAboutDraftAt(executor: Executor = db): Promise<Date | null> {
      const [row] = await executor
        .select({ at: auditLog.occurredAt })
        .from(auditLog)
        .where(
          and(
            eq(auditLog.actorId, userId),
            eq(auditLog.action, "profile.about_drafted"),
            sql`not exists (select 1 from ${auditLog} f where f.actor_id = ${userId}
              and f.action = 'profile.about_draft_failed' and f.after->>'draft' = ${auditLog.after}->>'draft')`,
          ),
        )
        .orderBy(desc(auditLog.occurredAt))
        .limit(1);
      return row?.at ?? null;
    },

    /**
     * Takes their turn at an AI draft (D-26), in the style they chose, before the writer is asked:
     * two requests at once can't both get one. Null when `allowed` says the last one was too
     * recent. Returns the draft's ID, for `aboutDraftFailed` if the writer then fails. Nothing on
     * the profile changes until they save it; what was written isn't kept.
     */
    async reserveAboutDraft(
      actor: Actor,
      model: string,
      style: AboutStyle,
      allowed: (last: Date | null) => boolean,
    ): Promise<string | null> {
      return db.transaction(async (tx) => {
        await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`about-draft:${userId}`}))`);
        if (!allowed(await this.lastAboutDraftAt(tx))) return null;
        const draft = uuidv7();
        await recordAudit(tx, actor, {
          action: "profile.about_drafted",
          targetType: "user",
          targetId: userId,
          after: { model, style, draft },
        });
        return draft;
      });
    },

    /** The writer didn't answer: the draft taken by `reserveAboutDraft` doesn't count. */
    async aboutDraftFailed(actor: Actor, draft: string): Promise<void> {
      await recordAudit(db, actor, {
        action: "profile.about_draft_failed",
        targetType: "user",
        targetId: userId,
        after: { draft },
      });
    },

    async saveSettings(input: ProfileSettingsInput, actor: Actor): Promise<SeekerProfile> {
      return db.transaction(async (tx) => {
        const before = await requireProfile(tx);
        const after = {
          visibility: input.visibility ?? before.visibility,
          contactBy: input.contactBy ?? before.contactBy,
          shareStyle: input.shareStyle ?? before.shareStyle,
          shareCode:
            (input.visibility ?? before.visibility) === "public" && !before.shareCode
              ? shareCode()
              : before.shareCode,
        };
        const [row] = await tx
          .update(seekerProfiles)
          .set(after)
          .where(eq(seekerProfiles.userId, userId))
          .returning();
        if (
          after.visibility !== before.visibility ||
          after.contactBy !== before.contactBy ||
          after.shareStyle !== before.shareStyle
        ) {
          await recordAudit(tx, actor, {
            action: "profile.settings_changed",
            targetType: "user",
            targetId: userId,
            before: {
              visibility: before.visibility,
              contactBy: before.contactBy,
              shareStyle: before.shareStyle,
            },
            after: {
              visibility: after.visibility,
              contactBy: after.contactBy,
              shareStyle: after.shareStyle,
            },
          });
        }
        return row as SeekerProfile;
      });
    },

    /** A new share code: the old link stops working. */
    async renewShareCode(actor: Actor): Promise<SeekerProfile> {
      return db.transaction(async (tx) => {
        await requireProfile(tx);
        const [row] = await tx
          .update(seekerProfiles)
          .set({ shareCode: shareCode() })
          .where(eq(seekerProfiles.userId, userId))
          .returning();
        await recordAudit(tx, actor, {
          action: "profile.share_link_renewed",
          targetType: "user",
          targetId: userId,
        });
        return row as SeekerProfile;
      });
    },

    // ---------- Hidden salons and who contacted them (D-13) ----------

    /** Salons they hid from, and whether they also blocked each (D-28). */
    async hiddenSalons(): Promise<{ salon: Salon; blocked: boolean }[]> {
      const rows = await db
        .select({ salon: salons, blockedAt: seekerHiddenSalons.blockedAt })
        .from(seekerHiddenSalons)
        .innerJoin(salons, eq(salons.id, seekerHiddenSalons.salonId))
        .where(eq(seekerHiddenSalons.userId, userId))
        .orderBy(asc(salons.name));
      return rows.map((r) => ({ salon: r.salon, blocked: r.blockedAt !== null }));
    },

    /** Whether this salon has blocked them (D-81): they can't apply for its jobs. */
    blockedBy: (salonId: string): Promise<boolean> => isBlockedBySalon(db, salonId, userId),

    /** Blocks a salon or unblocks it (D-28; see `blockSalon`). False if there's no such salon. */
    block(salonId: string, blocked: boolean, actor: Actor): Promise<boolean> {
      return db.transaction((tx) => blockSalon(tx, userId, salonId, blocked, actor));
    },

    /**
     * Hides the profile from a salon, or shows it again (which also unblocks it). False if there's
     * no such salon.
     */
    async hideFrom(salonId: string, hidden: boolean, actor: Actor): Promise<boolean> {
      return db.transaction(async (tx) => {
        const [salon] = await tx
          .select({ id: salons.id })
          .from(salons)
          .where(eq(salons.id, salonId));
        if (!salon) return false;
        const changed = hidden
          ? await tx
              .insert(seekerHiddenSalons)
              .values({ userId, salonId })
              .onConflictDoNothing()
              .returning()
          : await tx
              .delete(seekerHiddenSalons)
              .where(
                and(eq(seekerHiddenSalons.userId, userId), eq(seekerHiddenSalons.salonId, salonId)),
              )
              .returning();
        if (changed.length > 0) {
          await recordAudit(tx, actor, {
            action: hidden ? "profile.hidden_from_salon" : "profile.shown_to_salon",
            targetType: "salon",
            targetId: salonId,
          });
        }
        return true;
      });
    },

    // ---------- Endorsements (D-13) ----------

    async endorsements(): Promise<Endorsement[]> {
      return db
        .select()
        .from(seekerEndorsements)
        .where(eq(seekerEndorsements.userId, userId))
        .orderBy(desc(seekerEndorsements.createdAt));
    },

    /**
     * Records a request; the caller emails the link whose token hashes to `tokenHash`. Refused
     * for their own address, an address already asked, and past the limits.
     */
    async requestEndorsement(
      input: EndorsementRequestInput,
      tokenHash: string,
      actor: Actor,
    ): Promise<{ endorsement: Endorsement; profile: SeekerProfile }> {
      return db.transaction(async (tx) => {
        const profile = await requireProfile(tx);
        // Locks the profile so two requests at once can't both pass the limits.
        await tx
          .select()
          .from(seekerProfiles)
          .where(eq(seekerProfiles.userId, userId))
          .for("update");
        const [me] = await tx
          .select({ email: users.email })
          .from(users)
          .where(eq(users.id, userId));
        const email = input.refereeEmail.toLowerCase();
        if (me?.email.toLowerCase() === email) {
          throw new ApiError("validation_failed", {
            detail: "You can't endorse yourself",
            hint: "Ask someone you've worked with, at their own address.",
            errors: [{ path: "refereeEmail", message: "That's your own email" }],
          });
        }
        const existing = await tx
          .select()
          .from(seekerEndorsements)
          .where(eq(seekerEndorsements.userId, userId));
        if (existing.some((e) => e.refereeEmail === email)) {
          throw new ApiError("conflict", {
            detail: "You've already asked that person",
            hint: "Each person can endorse you once. Remove the earlier one to ask again.",
            errors: [{ path: "refereeEmail", message: "You've already asked this person" }],
          });
        }
        const waiting = existing.filter((e) => e.status === "requested").length;
        if (waiting >= PROFILE_LIMITS.endorsementRequests) {
          throw new ApiError("conflict", {
            detail: `You have ${waiting} requests waiting for an answer`,
            hint: "Remove one you don't expect back before asking someone else.",
          });
        }
        const dayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
        if (
          existing.filter((e) => e.createdAt > dayAgo).length >=
          CONTACT_LIMITS.endorsementRequestsPerDay
        ) {
          throw new ApiError("rate_limited", {
            detail: `You can ask ${CONTACT_LIMITS.endorsementRequestsPerDay} people a day`,
            hint: "Try again tomorrow.",
          });
        }
        const [row] = await tx
          .insert(seekerEndorsements)
          .values({
            userId,
            refereeEmail: email,
            refereeName: input.refereeName,
            note: input.note ?? null,
            tokenHash,
            tokenExpiresAt: new Date(
              Date.now() + CONTACT_LIMITS.endorsementLinkDays * 24 * 60 * 60 * 1000,
            ),
          })
          .returning();
        const endorsement = row as Endorsement;
        await recordAudit(tx, actor, {
          action: "endorsement.requested",
          targetType: "endorsement",
          targetId: endorsement.id,
        });
        return { endorsement, profile };
      });
    },

    /**
     * Sends a waiting request again: the caller emails a new link whose token hashes to
     * `tokenHash` (the old link stops working, and the new one has the full time to run). Only
     * while nobody has written it, and `CONTACT_LIMITS.endorsementResendsPerDay` a day for each
     * request, counted like codes are (`codeLimits`). With `write` false it only checks.
     */
    async resendEndorsement(
      id: string,
      tokenHash: string,
      actor: Actor,
      write = true,
    ): Promise<{ endorsement: Endorsement; profile: SeekerProfile }> {
      return db.transaction(async (tx) => {
        const profile = await requireProfile(tx);
        const [row] = await tx
          .select()
          .from(seekerEndorsements)
          .where(and(eq(seekerEndorsements.id, id), eq(seekerEndorsements.userId, userId)))
          .for("update");
        if (!row) {
          throw new ApiError("not_found", {
            detail: "You have no endorsement with that ID",
            hint: "List your endorsements with GET /v1/me/endorsements and use an `id` from there.",
          });
        }
        if (row.status !== "requested") {
          throw new ApiError("conflict", {
            detail: `${row.refereeName} has already written this endorsement`,
            hint: "Only a request that's still waiting can be sent again.",
          });
        }
        // The first email counts too: not within a day of asking, then once a day.
        const dayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
        const allowed =
          row.createdAt <= dayAgo &&
          (await codeLimits(tx).allow(
            `endorsement-resend:${id}`,
            { perHour: 1, perDay: CONTACT_LIMITS.endorsementResendsPerDay },
            write,
          ));
        if (!allowed) {
          throw new ApiError("rate_limited", {
            detail: "This request was sent in the last 24 hours",
            hint: "Give them a day to answer, then send it again.",
          });
        }
        if (!write) return { endorsement: row, profile };
        const [updated] = await tx
          .update(seekerEndorsements)
          .set({
            tokenHash,
            tokenExpiresAt: new Date(
              Date.now() + CONTACT_LIMITS.endorsementLinkDays * 24 * 60 * 60 * 1000,
            ),
          })
          .where(eq(seekerEndorsements.id, id))
          .returning();
        await recordAudit(tx, actor, {
          action: "endorsement.resent",
          targetType: "endorsement",
          targetId: id,
        });
        return { endorsement: updated as Endorsement, profile };
      });
    },

    /** Shows or hides a written endorsement. Null if it isn't theirs or isn't written yet. */
    async showEndorsement(id: string, shown: boolean, actor: Actor): Promise<Endorsement | null> {
      return db.transaction(async (tx) => {
        await tx
          .select()
          .from(seekerProfiles)
          .where(eq(seekerProfiles.userId, userId))
          .for("update");
        const [row] = await tx
          .select()
          .from(seekerEndorsements)
          .where(and(eq(seekerEndorsements.id, id), eq(seekerEndorsements.userId, userId)));
        if (!row || row.status === "requested") return null;
        const status = shown ? "shown" : "hidden";
        if (row.status === status) return row;
        if (shown) {
          const [{ n } = { n: 0 }] = await tx
            .select({ n: count() })
            .from(seekerEndorsements)
            .where(
              and(eq(seekerEndorsements.userId, userId), eq(seekerEndorsements.status, "shown")),
            );
          if (n >= PROFILE_LIMITS.endorsements) {
            throw new ApiError("conflict", {
              detail: `You can show up to ${PROFILE_LIMITS.endorsements} endorsements`,
              hint: "Hide one before showing another.",
            });
          }
        }
        const [updated] = await tx
          .update(seekerEndorsements)
          .set({ status })
          .where(eq(seekerEndorsements.id, id))
          .returning();
        await recordAudit(tx, actor, {
          action: shown ? "endorsement.shown" : "endorsement.hidden",
          targetType: "endorsement",
          targetId: id,
        });
        return updated as Endorsement;
      });
    },

    /** Deletes one of their endorsements or requests (its link stops working). */
    async removeEndorsement(id: string, actor: Actor): Promise<boolean> {
      return db.transaction(async (tx) => {
        const [row] = await tx
          .delete(seekerEndorsements)
          .where(and(eq(seekerEndorsements.id, id), eq(seekerEndorsements.userId, userId)))
          .returning({ id: seekerEndorsements.id });
        if (row) {
          await recordAudit(tx, actor, {
            action: "endorsement.removed",
            targetType: "endorsement",
            targetId: id,
          });
        }
        return Boolean(row);
      });
    },

    /** Fails unless there is a profile to attach pictures and sections to. */
    async requireProfile(): Promise<SeekerProfile> {
      return requireProfile(db);
    },

    /**
     * Sets (or, with null, removes) the person's picture; returns the old one's key for the caller
     * to delete. It's their profile's photo when they have a profile, and the account's otherwise
     * (a salon's team, D-31). A job seeker makes their profile first.
     */
    async setPhoto(key: string | null, actor: Actor): Promise<{ previousKey: string | null }> {
      return db.transaction(async (tx) => {
        const [user] = await tx.select().from(users).where(eq(users.id, userId)).for("update");
        if (!user) throw new ApiError("unauthenticated", { hint: "Sign in again." });
        const profile = await profileRow(tx);
        if (!profile) {
          // Without a profile it's the account's picture, for someone on a salon's team.
          const [member] = await tx
            .select({ salonId: salonMembers.salonId })
            .from(salonMembers)
            .where(eq(salonMembers.userId, userId))
            .limit(1);
          if (!member) throw noProfile();
        }
        if (profile) {
          await tx
            .update(seekerProfiles)
            .set({ photoKey: key })
            .where(eq(seekerProfiles.userId, userId));
        } else {
          await tx.update(users).set({ photoKey: key }).where(eq(users.id, userId));
        }
        await recordAudit(tx, actor, {
          action: key ? "profile.photo_set" : "profile.photo_removed",
          targetType: "user",
          targetId: userId,
        });
        return { previousKey: profile ? profile.photoKey : user.photoKey };
      });
    },

    /** The key of the person's picture (see `setPhoto`), or null. */
    async photoKey(): Promise<string | null> {
      const [row] = await db
        .select({
          account: users.photoKey,
          profile: seekerProfiles.photoKey,
          hasProfile: seekerProfiles.userId,
        })
        .from(users)
        .leftJoin(seekerProfiles, eq(seekerProfiles.userId, users.id))
        .where(eq(users.id, userId));
      if (!row) return null;
      return row.hasProfile ? row.profile : row.account;
    },

    async portfolioCount(): Promise<number> {
      const [row] = await db
        .select({ n: count() })
        .from(portfolioItems)
        .where(eq(portfolioItems.userId, userId));
      return row?.n ?? 0;
    },

    async addPortfolioItem(
      input: { imageKey: string; caption?: string | undefined },
      actor: Actor,
    ): Promise<PortfolioItem> {
      return db.transaction(async (tx) => {
        await requireProfile(tx);
        // Locks the profile so two uploads at once can't both take the last place.
        await tx
          .select()
          .from(seekerProfiles)
          .where(eq(seekerProfiles.userId, userId))
          .for("update");
        const [{ n, last } = { n: 0, last: null }] = await tx
          .select({ n: count(), last: max(portfolioItems.sortOrder) })
          .from(portfolioItems)
          .where(eq(portfolioItems.userId, userId));
        if (n >= PROFILE_LIMITS.portfolio) {
          throw new ApiError("conflict", {
            detail: `You can add up to ${PROFILE_LIMITS.portfolio} portfolio photos`,
            hint: "Remove a photo (DELETE /v1/me/portfolio/{id}) before adding another.",
          });
        }
        const [row] = await tx
          .insert(portfolioItems)
          .values({
            userId,
            imageKey: input.imageKey,
            caption: input.caption?.trim() || null,
            // After the last, wherever removals and reordering left it.
            sortOrder: last === null ? 0 : last + 1,
          })
          .returning();
        const item = row as PortfolioItem;
        await touch(tx);
        await recordAudit(tx, actor, {
          action: "profile.portfolio_added",
          targetType: "portfolio_item",
          targetId: item.id,
        });
        return item;
      });
    },

    /** What `reorderPortfolio` checks, for a dry run: throws if `ids` isn't the whole portfolio. */
    async checkPortfolioOrder(ids: string[]): Promise<void> {
      const rows = await db
        .select({ id: portfolioItems.id })
        .from(portfolioItems)
        .where(eq(portfolioItems.userId, userId));
      requireWholePortfolio(
        rows.map((r) => r.id),
        ids,
      );
    },

    /** Changes a portfolio picture's caption (blank clears it); null if it isn't theirs. */
    async updatePortfolioItem(
      id: string,
      input: { caption: string | null },
      actor: Actor,
    ): Promise<PortfolioItem | null> {
      return db.transaction(async (tx) => {
        const [row] = await tx
          .update(portfolioItems)
          .set({ caption: input.caption?.trim() || null })
          .where(and(eq(portfolioItems.id, id), eq(portfolioItems.userId, userId)))
          .returning();
        if (!row) return null;
        await touch(tx);
        await recordAudit(tx, actor, {
          action: "profile.portfolio_updated",
          targetType: "portfolio_item",
          targetId: id,
        });
        return row;
      });
    },

    /**
     * Puts their portfolio in this order: `ids` must be every one of their pictures, once each,
     * so a list that's out of date (one added or removed elsewhere) is refused, not half applied.
     */
    async reorderPortfolio(ids: string[], actor: Actor): Promise<void> {
      await db.transaction(async (tx) => {
        const rows = await tx
          .select({ id: portfolioItems.id })
          .from(portfolioItems)
          .where(eq(portfolioItems.userId, userId))
          .for("update");
        requireWholePortfolio(
          rows.map((r) => r.id),
          ids,
        );
        for (const [sortOrder, id] of ids.entries()) {
          await tx.update(portfolioItems).set({ sortOrder }).where(eq(portfolioItems.id, id));
        }
        await touch(tx);
        await recordAudit(tx, actor, {
          action: "profile.portfolio_reordered",
          targetType: "user",
          targetId: userId,
        });
      });
    },

    /** Removes one of their portfolio pictures; returns its key, or null if it isn't theirs. */
    async removePortfolioItem(id: string, actor: Actor): Promise<string | null> {
      return db.transaction(async (tx) => {
        const [row] = await tx
          .delete(portfolioItems)
          .where(and(eq(portfolioItems.id, id), eq(portfolioItems.userId, userId)))
          .returning();
        if (!row) return null;
        await touch(tx);
        await recordAudit(tx, actor, {
          action: "profile.portfolio_removed",
          targetType: "portfolio_item",
          targetId: id,
        });
        return row.imageKey;
      });
    },

    async addExperience(input: ExperienceInput, actor: Actor): Promise<Experience> {
      return db.transaction(async (tx) => {
        await requireProfile(tx);
        const [{ n } = { n: 0 }] = await tx
          .select({ n: count() })
          .from(seekerExperience)
          .where(eq(seekerExperience.userId, userId));
        if (n >= PROFILE_LIMITS.experience) {
          throw new ApiError("conflict", {
            detail: `You can list up to ${PROFILE_LIMITS.experience} roles`,
            hint: "Remove an older role before adding another.",
          });
        }
        const [row] = await tx
          .insert(seekerExperience)
          .values({
            userId,
            salonName: input.salonName,
            title: input.title,
            location: input.location ?? null,
            startMonth: input.startMonth,
            endMonth: input.endMonth ?? null,
            description: input.description ?? null,
          })
          .returning();
        const item = row as Experience;
        await touch(tx);
        await recordAudit(tx, actor, {
          action: "profile.experience_added",
          targetType: "experience",
          targetId: item.id,
        });
        return item;
      });
    },

    /** Replaces a role's details; null when it isn't one of yours. */
    async updateExperience(
      id: string,
      input: ExperienceInput,
      actor: Actor,
    ): Promise<Experience | null> {
      return db.transaction(async (tx) => {
        const [row] = await tx
          .update(seekerExperience)
          .set({
            salonName: input.salonName,
            title: input.title,
            location: input.location ?? null,
            startMonth: input.startMonth,
            endMonth: input.endMonth ?? null,
            description: input.description ?? null,
          })
          .where(and(eq(seekerExperience.id, id), eq(seekerExperience.userId, userId)))
          .returning();
        if (!row) return null;
        await touch(tx);
        await recordAudit(tx, actor, {
          action: "profile.experience_updated",
          targetType: "experience",
          targetId: id,
        });
        return row;
      });
    },

    async removeExperience(id: string, actor: Actor): Promise<boolean> {
      return db.transaction(async (tx) => {
        const [row] = await tx
          .delete(seekerExperience)
          .where(and(eq(seekerExperience.id, id), eq(seekerExperience.userId, userId)))
          .returning({ id: seekerExperience.id });
        if (row) {
          await touch(tx);
          await recordAudit(tx, actor, {
            action: "profile.experience_removed",
            targetType: "experience",
            targetId: id,
          });
        }
        return Boolean(row);
      });
    },

    async addEducation(input: EducationInput, actor: Actor): Promise<Education> {
      return db.transaction(async (tx) => {
        await requireProfile(tx);
        const [{ n } = { n: 0 }] = await tx
          .select({ n: count() })
          .from(seekerEducation)
          .where(eq(seekerEducation.userId, userId));
        if (n >= PROFILE_LIMITS.education) {
          throw new ApiError("conflict", {
            detail: `You can list up to ${PROFILE_LIMITS.education} qualifications`,
            hint: "Remove one before adding another.",
          });
        }
        const [row] = await tx
          .insert(seekerEducation)
          .values({
            userId,
            qualification: input.qualification,
            institution: input.institution ?? null,
            year: input.year ?? null,
          })
          .returning();
        const item = row as Education;
        await touch(tx);
        await recordAudit(tx, actor, {
          action: "profile.education_added",
          targetType: "education",
          targetId: item.id,
        });
        return item;
      });
    },

    /**
     * Replaces a qualification's details; null when it isn't one of yours. Refused once its
     * certificate is verified or waiting for staff: the check is for the entry as it was sent,
     * so changing it would leave a verified tick on something nobody checked.
     */
    async updateEducation(
      id: string,
      input: EducationInput,
      actor: Actor,
      /** False: only whether it could be changed (a dry run), changing nothing. */
      write = true,
    ): Promise<Education | null> {
      return db.transaction(async (tx) => {
        const [before] = await tx
          .select()
          .from(seekerEducation)
          .where(and(eq(seekerEducation.id, id), eq(seekerEducation.userId, userId)))
          .for("update");
        if (!before) return null;
        const checksOnIt = await tx
          .select({ status: seekerChecks.status })
          .from(seekerChecks)
          .where(and(eq(seekerChecks.educationId, id), eq(seekerChecks.kind, "qualification")));
        if (checksOnIt.some((c) => c.status === "verified")) {
          throw new ApiError("conflict", {
            detail: "This qualification is verified, so it can't be changed",
            hint: "To list something different, add it as a new qualification (POST /v1/me/education). Removing this one removes its verification.",
          });
        }
        if (checksOnIt.some((c) => c.status === "pending" || c.status === "requires_input")) {
          throw new ApiError("conflict", {
            detail:
              "This qualification's certificate is waiting for review, so it can't be changed",
            hint: "Wait for the decision (usually within two business days), then change it.",
          });
        }
        if (!write) return before;
        const [row] = await tx
          .update(seekerEducation)
          .set({
            qualification: input.qualification,
            institution: input.institution ?? null,
            year: input.year ?? null,
          })
          .where(eq(seekerEducation.id, id))
          .returning();
        await touch(tx);
        await recordAudit(tx, actor, {
          action: "profile.education_updated",
          targetType: "education",
          targetId: id,
        });
        return row as Education;
      });
    },

    async removeEducation(id: string, actor: Actor): Promise<boolean> {
      return db.transaction(async (tx) => {
        const [row] = await tx
          .delete(seekerEducation)
          .where(and(eq(seekerEducation.id, id), eq(seekerEducation.userId, userId)))
          .returning({ id: seekerEducation.id });
        if (row) {
          await touch(tx);
          await recordAudit(tx, actor, {
            action: "profile.education_removed",
            targetType: "education",
            targetId: id,
          });
        }
        return Boolean(row);
      });
    },

    // ---------- Applications and saved jobs ----------

    async activity(): Promise<MyActivity> {
      const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
      const [[sent], [active], [waiting], [views], [visitors]] = await Promise.all([
        db
          .select({
            applications: count(),
            seen: sql<number>`count(*) filter (where ${notInArray(applications.status, [...SALON_STATUSES_EXCLUDED])})`.mapWith(
              Number,
            ),
          })
          .from(applications)
          .where(and(eq(applications.seekerId, userId), ne(applications.status, "withdrawn"))),
        // `applicationIsActive` in SQL: taken further, or waiting on the salon while the job is live.
        db
          .select({ n: count() })
          .from(applications)
          .innerJoin(jobs, eq(jobs.id, applications.jobId))
          .innerJoin(salons, eq(salons.id, jobs.salonId))
          .where(
            and(
              eq(applications.seekerId, userId),
              or(
                inArray(applications.status, [...PROGRESSED_STATUSES]),
                and(inArray(applications.status, [...AWAITING_DECISION_STATUSES]), liveJob()),
              ),
            ),
          ),
        // `awaitingReply` in SQL: the newest text message is the salon's, the salon is active and
        // neither has blocked the other.
        db
          .select({ n: count() })
          .from(conversations)
          .innerJoin(salons, eq(salons.id, conversations.salonId))
          .leftJoin(
            seekerHiddenSalons,
            and(
              eq(seekerHiddenSalons.userId, userId),
              eq(seekerHiddenSalons.salonId, conversations.salonId),
            ),
          )
          .where(
            and(
              eq(conversations.seekerId, userId),
              eq(salons.status, "active"),
              isNull(seekerHiddenSalons.blockedAt),
              sql`not ${blockedBySalonSql}`,
              sql`${lastTextFromSql} = 'salon'`,
            ),
          ),
        db
          .select({ n: count() })
          .from(profileViews)
          .where(and(eq(profileViews.seekerId, userId), gte(profileViews.day, since))),
        db
          .select({ n: countDistinct(shareLinkVisits.visitor) })
          .from(shareLinkVisits)
          .where(and(eq(shareLinkVisits.seekerId, userId), gte(shareLinkVisits.day, since))),
      ]);
      return {
        activeApplications: active?.n ?? 0,
        awaitingReply: waiting?.n ?? 0,
        applications: sent?.applications ?? 0,
        seenBySalons: sent?.seen ?? 0,
        profileViews: views?.n ?? 0,
        linkVisitors: visitors?.n ?? 0,
      };
    },

    /**
     * They opened their applications (D-43): clears the Applications tab's badge. A read marker,
     * like a conversation's, so no audit line.
     */
    async markApplicationsSeen(): Promise<void> {
      await db.update(users).set({ applicationsSeenAt: new Date() }).where(eq(users.id, userId));
    },

    async applications(): Promise<MyApplication[]> {
      const rows = await db
        .select({ application: applications, job: jobs, salon: salons, unread: seekerUnreadSql })
        .from(applications)
        .innerJoin(jobs, eq(jobs.id, applications.jobId))
        .innerJoin(salons, eq(salons.id, jobs.salonId))
        .where(eq(applications.seekerId, userId))
        .orderBy(desc(applications.createdAt));
      return rows;
    },

    /** Saved jobs that still have a public page (closed ones included, marked by the caller). */
    async saved(): Promise<JobWithSalon[]> {
      return db
        .select({ job: jobs, salon: salons })
        .from(savedJobs)
        .innerJoin(jobs, eq(jobs.id, savedJobs.jobId))
        .innerJoin(salons, eq(salons.id, jobs.salonId))
        .where(and(eq(savedJobs.userId, userId), publicJob()))
        .orderBy(desc(savedJobs.createdAt));
    },

    /**
     * Which of these jobs they've applied for (and not withdrawn) and which they've saved, in
     * two reads however many jobs there are: for marking a list.
     */
    async jobMarks(jobIds: string[]): Promise<JobMarks> {
      if (jobIds.length === 0) return NO_JOB_MARKS;
      const [applied, saved] = await Promise.all([
        db
          .select({ jobId: applications.jobId })
          .from(applications)
          .where(
            and(
              eq(applications.seekerId, userId),
              inArray(applications.jobId, jobIds),
              ne(applications.status, "withdrawn"),
            ),
          ),
        db
          .select({ jobId: savedJobs.jobId })
          .from(savedJobs)
          .where(and(eq(savedJobs.userId, userId), inArray(savedJobs.jobId, jobIds))),
      ]);
      return {
        applied: new Set(applied.map((row) => row.jobId)),
        saved: new Set(saved.map((row) => row.jobId)),
      };
    },

    async viewerState(
      jobId: string,
    ): Promise<{ applied: boolean; saved: boolean; applicationId: string | null }> {
      const [applied, saved] = await Promise.all([
        db
          .select({ id: applications.id })
          .from(applications)
          .where(
            and(
              eq(applications.jobId, jobId),
              eq(applications.seekerId, userId),
              // A withdrawn application can be sent again (D-27).
              ne(applications.status, "withdrawn"),
            ),
          ),
        db
          .select({ id: savedJobs.jobId })
          .from(savedJobs)
          .where(and(eq(savedJobs.jobId, jobId), eq(savedJobs.userId, userId))),
      ]);
      return {
        applied: applied.length > 0,
        saved: saved.length > 0,
        // The one that isn't withdrawn: there's at most one application per job.
        applicationId: applied[0]?.id ?? null,
      };
    },

    async save(jobId: string, saved: boolean, actor: Actor): Promise<void> {
      await db.transaction(async (tx) => {
        const changed = saved
          ? await tx.insert(savedJobs).values({ userId, jobId }).onConflictDoNothing().returning()
          : await tx
              .delete(savedJobs)
              .where(and(eq(savedJobs.userId, userId), eq(savedJobs.jobId, jobId)))
              .returning();
        if (changed.length > 0) {
          await recordAudit(tx, actor, {
            action: saved ? "job.saved" : "job.unsaved",
            targetType: "job",
            targetId: jobId,
          });
        }
      });
    },

    /** Applications sent in the last 24 hours, for the daily limit. */
    async applicationsToday(): Promise<number> {
      const [row] = await db
        .select({ n: count() })
        .from(applications)
        .where(
          and(
            eq(applications.seekerId, userId),
            gt(applications.createdAt, new Date(Date.now() - 24 * 60 * 60 * 1000)),
          ),
        );
      return row?.n ?? 0;
    },

    /**
     * Records an application. Eligibility is the caller's job (`eligibilityOf`); this only refuses
     * a second application to the same job, even when two arrive at once. One they withdrew is
     * sent again instead (D-27): new again, with the new cover note, dated now (so it counts
     * towards the day's applications and shows as new to the salon).
     */
    async apply(jobId: string, input: ApplyInput, actor: Actor): Promise<Application> {
      return db.transaction(async (tx) => {
        // Applying reopens a conversation the salon closed (D-51).
        const reopen = async () => {
          const [job] = await tx
            .select({ salonId: jobs.salonId })
            .from(jobs)
            .where(eq(jobs.id, jobId));
          const found = job ? await findConversation(tx, job.salonId, userId) : null;
          if (found?.closedAt) {
            await setConversationClosed(tx, {
              conversationId: found.id,
              closed: false,
              from: "seeker",
              by: userId,
            });
          }
        };
        const [again] = await tx
          .update(applications)
          .set({ status: "submitted", coverNote: input.coverNote ?? null, createdAt: new Date() })
          .where(
            and(
              eq(applications.jobId, jobId),
              eq(applications.seekerId, userId),
              eq(applications.status, "withdrawn"),
            ),
          )
          .returning();
        if (again) {
          await recordAudit(tx, actor, {
            action: "application.resubmitted",
            targetType: "application",
            targetId: again.id,
            before: { status: "withdrawn" },
            after: { status: "submitted", jobId, confirmsWorkRights: input.confirmsWorkRights },
          });
          await reopen();
          return again;
        }
        const [row] = await tx
          .insert(applications)
          .values({ jobId, seekerId: userId, coverNote: input.coverNote ?? null })
          .onConflictDoNothing()
          .returning();
        if (!row) {
          throw new ApiError("conflict", {
            detail: "You've already applied for this job",
            hint: "See where it's up to with GET /v1/me/applications.",
          });
        }
        await recordAudit(tx, actor, {
          action: "application.submitted",
          targetType: "application",
          targetId: row.id,
          // Their tick box (D-08): they live in Australia and have the right to work here.
          after: { jobId, confirmsWorkRights: input.confirmsWorkRights },
        });
        await reopen();
        return row;
      });
    },

    /**
     * Takes back one of their applications (D-27): its status becomes `withdrawn`, and the salon
     * no longer sees it or the access applying gave them. Only while it's undecided
     * (`WITHDRAWABLE_STATUSES`). Returns it with its job, for telling the salon.
     */
    async withdraw(
      applicationId: string,
      actor: Actor,
    ): Promise<{
      application: Application;
      job: typeof jobs.$inferSelect;
      /** The note in their conversation with the salon (D-51), for the live room; null if it was already withdrawn. */
      note: ConversationMessage | null;
      room: string;
    }> {
      return db.transaction(async (tx) => {
        const [row] = await tx
          .select({ application: applications, job: jobs })
          .from(applications)
          .innerJoin(jobs, eq(jobs.id, applications.jobId))
          .where(and(eq(applications.id, applicationId), eq(applications.seekerId, userId)))
          .for("update", { of: applications });
        if (!row) {
          throw new ApiError("not_found", {
            detail: "You have no application with that ID",
            hint: "List your applications with GET /v1/me/applications and use an `id` from there.",
          });
        }
        const { status } = row.application;
        const room = roomOf(row.job.salonId, userId);
        if (status === "withdrawn") return { ...row, note: null, room };
        if (!WITHDRAWABLE_STATUSES.includes(status)) {
          throw new ApiError("conflict", {
            detail:
              status === "hired"
                ? "You were hired for this job, so it can't be withdrawn"
                : "The salon has already decided on this application",
            hint: "Message the salon from your inbox instead.",
          });
        }
        const [updated] = await tx
          .update(applications)
          .set({ status: "withdrawn" })
          .where(eq(applications.id, applicationId))
          .returning();
        await recordAudit(tx, actor, {
          action: "application.withdrawn",
          targetType: "application",
          targetId: applicationId,
          before: { status },
          after: { status: "withdrawn" },
        });
        // A note in the conversation with the salon, both sides see it (D-51).
        const note = await addMessage(tx, {
          conversationId: await conversationFor(tx, row.job.salonId, userId),
          from: "seeker",
          kind: "withdrawn",
          senderId: userId,
          body: noteBody("withdrawn"),
          applicationId,
        });
        return { application: updated as Application, job: row.job, note, room };
      });
    },

    // ---------- Deleting the account ----------

    /**
     * Permanently deletes the person and everything attached to them. They leave every salon's team;
     * where they were the last owner, a directory listing they claimed goes back to being unclaimed
     * and a salon they created is deleted with its jobs.
     * Returns the stored files the caller must delete.
     */
    async deleteAccount(actor: Actor): Promise<{ mediaKeys: string[]; privateKeys: string[] }> {
      return db.transaction(async (tx) => {
        const [user] = await tx.select().from(users).where(eq(users.id, userId)).for("update");
        if (!user) return { mediaKeys: [], privateKeys: [] };
        const [profile, portfolio, checkRows] = await Promise.all([
          profileRow(tx),
          tx.select().from(portfolioItems).where(eq(portfolioItems.userId, userId)),
          tx.select().from(seekerChecks).where(eq(seekerChecks.userId, userId)),
        ]);
        const { deleted: created } = await releaseSalonsOf(
          tx,
          userId,
          actor,
          "The owner deleted their account",
        );
        await tx.delete(users).where(eq(users.id, userId));
        await recordAudit(tx, actor, {
          action: "user.deleted",
          targetType: "user",
          targetId: userId,
          reason: "Deleted their own account",
        });
        const mediaKeys = [
          profile?.photoKey,
          user.photoKey,
          ...portfolio.map((p) => p.imageKey),
          ...created.flatMap((s) => [s.logoKey, s.heroKey]),
        ].filter((key): key is string => Boolean(key));
        const privateKeys = checkRows.flatMap(evidenceOf);
        return { mediaKeys, privateKeys };
      });
    },
  };
}

export type SeekerScope = ReturnType<typeof seeker>;
