/**
 * Everything the admin portal may read and change. Only routes behind `requireStaff` (and the
 * staff script) use it. The admin's own data (staff, passkeys, audit log) is in staff-office.ts.
 * Every change writes its audit row in the same transaction.
 */
import {
  type AccountKind,
  ApiError,
  AU_STATE_VALUES,
  type AuState,
  decodeId,
  isValidAbn,
  LIMITS,
  nextFreeSlug,
  PRICING,
  playTestAccountOf,
  type ReportOutcome,
  randomBase62,
  type SiteSettings,
  slugify,
  uuidv7,
  type VerificationStatus,
  webAddress,
} from "@salonstaff/shared";
import {
  and,
  count,
  desc,
  eq,
  gt,
  ilike,
  inArray,
  isNotNull,
  isNull,
  lt,
  lte,
  max,
  ne,
  or,
  type SQL,
  sql,
  sum,
} from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { type Actor, type Executor, recordAudit } from "./audit";
import {
  awaitingDoubleCheckSql,
  checks,
  evidenceOf,
  reviewedByStaffSql,
  verificationScoreSql,
} from "./checks";
import type { Db } from "./index";
import { jobRolesOffice } from "./job-roles";
import { contains } from "./like";
import { type SalonChanges, salonScope } from "./salon";
import {
  accounts,
  applications,
  auditLog,
  type Business,
  businesses,
  conversationReports,
  jobs,
  payments,
  portfolioItems,
  type SalonStatus,
  salonClaims,
  salonMembers,
  salons,
  seekerChecks,
  seekerEndorsements,
  seekerProfiles,
  sessions,
  siteSettings,
  userFlags,
  users,
} from "./schema";
import { fullProfileOf } from "./seeker";
import { readSiteSettings } from "./site-settings";
import { staffOffice } from "./staff-office";
import {
  businessTeam,
  membershipsOf,
  moveSalon,
  releaseSalonsOf,
  salonTeam,
  startBusiness,
  unclaimSalon,
} from "./team";
import { claimed, unclaimed } from "./visibility";

const DAY_MS = 24 * 60 * 60 * 1000;

export type AdminUser = typeof users.$inferSelect;
export type AdminSalon = typeof salons.$inferSelect;
export type AdminJob = typeof jobs.$inferSelect;
export type AdminCheck = typeof seekerChecks.$inferSelect;
export type AdminClaim = typeof salonClaims.$inferSelect;
export type AdminFlag = typeof userFlags.$inferSelect;
export type AdminPayment = typeof payments.$inferSelect;
export type AdminReport = typeof conversationReports.$inferSelect;

/** Files to delete from R2 once a change has committed. */
export interface FilesToDelete {
  /** Keys in the public MEDIA bucket. */
  media: string[];
  /** Keys in the PRIVATE bucket. */
  private: string[];
}

/** Statuses a job can be filtered on in the admin portal. */
export const ADMIN_JOB_FILTERS = [
  "live",
  "expired",
  "draft",
  "closed",
  "removed",
  "featured",
] as const;
export type AdminJobFilter = (typeof ADMIN_JOB_FILTERS)[number];

/** Kinds of check staff review by hand. Identity is automatic (Vericheck). */
/** A check still waiting for a decision. */
/** Waiting for staff. A My VEVO check waiting for its email (`requires_input`) isn't, yet (D-08). */
const OPEN_CHECK_STATUSES: VerificationStatus[] = ["pending"];

/** A directory import's header. `name`, `suburb`, `state` and `postcode` are required. */
export const DIRECTORY_CSV_COLUMNS = [
  "name",
  "suburb",
  "state",
  "postcode",
  "address",
  "phone",
  "email",
  "website",
  "instagram",
  "abn",
  "about",
] as const;
const REQUIRED_COLUMNS = ["name", "suburb", "state", "postcode"] as const;
export const DIRECTORY_IMPORT_MAX_ROWS = 5000;

/** The CSV can't be imported at all (as opposed to rows in it being skipped). */
export class DirectoryImportError extends Error {}
/** A salon with that ABN, or the same name and postcode, is already listed. */
export class DuplicateListingError extends Error {}

const live = () => and(eq(jobs.status, "published"), gt(jobs.expiresAt, sql`now()`));

/**
 * A salon waiting for staff to check it (D-62): on Salon Staff, active, not checked yet, and it
 * has posted a job (posting is what puts it in front of job seekers).
 */
const waitingForCheck = () =>
  and(
    claimed(),
    eq(salons.status, "active"),
    isNull(salons.checkedAt),
    sql`exists (select 1 from jobs j where j.salon_id = ${salons.id} and j.published_at is not null)`,
  );
const applicantCount = sql<number>`(select count(*)::int from ${applications} where ${applications.jobId} = ${jobs.id})`;
const openFlagCount = sql<number>`(select count(*)::int from ${userFlags} where ${userFlags.userId} = ${users.id} and ${userFlags.resolvedAt} is null)`;
/** How many salons' teams someone is on (D-11): a salon account with none is still setting up. */
const teamCount = sql<number>`(select count(*)::int from ${salonMembers} where ${salonMembers.userId} = ${users.id})`;
const idVerified = sql<boolean>`exists (select 1 from ${seekerChecks} where ${seekerChecks.userId} = ${users.id} and ${seekerChecks.kind} = 'identity' and ${seekerChecks.status} = 'verified')`;
const liveJobCount = sql<number>`(select count(*)::int from ${jobs} where ${jobs.salonId} = ${salons.id} and ${jobs.status} = 'published' and ${jobs.expiresAt} > now())`;

/** `0412 345 678` and `+61 412 345 678` both find `+61412345678`. */
function phonePattern(q: string): string | null {
  const digits = q.replace(/[\s()-]/g, "");
  if (!/^\+?\d{4,}$/.test(digits)) return null;
  return contains(/^0\d{9}$/.test(digits) ? `+61${digits.slice(1)}` : digits);
}

// ---------------------------------------------------------------------------
// Directory listings
// ---------------------------------------------------------------------------

export interface ListingInput {
  name: string;
  suburb: string;
  state: AuState;
  postcode: string;
  address?: string | undefined;
  phone?: string | undefined;
  email?: string | undefined;
  website?: string | undefined;
  instagram?: string | undefined;
  abn?: string | undefined;
  about?: string | undefined;
}

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

/** Tidies and checks one listing. Returns what's wrong with it as a sentence, or the listing. */
export function cleanListing(raw: Record<string, string | undefined>): ListingInput | string {
  const v = (key: string) => raw[key]?.trim() || undefined;
  const name = v("name");
  const suburb = v("suburb");
  const state = v("state")?.toUpperCase();
  const postcode = v("postcode");
  if (!name) return "The name is missing";
  if (name.length > 200) return "The name is longer than 200 characters";
  if (!suburb) return "The suburb is missing";
  if (!state || !(AU_STATE_VALUES as readonly string[]).includes(state)) {
    return `"${raw.state ?? ""}" isn't a state (use NSW, VIC, QLD, WA, SA, TAS, ACT or NT)`;
  }
  if (!postcode || !/^\d{4}$/.test(postcode))
    return `"${raw.postcode ?? ""}" isn't a 4-digit postcode`;
  const abn = v("abn")?.replace(/\s+/g, "");
  if (abn && !isValidAbn(abn)) return `"${raw.abn}" isn't a valid ABN`;
  const email = v("email")?.toLowerCase();
  if (email && !EMAIL_RE.test(email)) return `"${email}" isn't an email address`;
  return {
    name,
    suburb,
    state: state as AuState,
    postcode,
    address: v("address"),
    phone: v("phone"),
    email,
    // Shown as a link: only a real web address is kept.
    website: webAddress(v("website") ?? "") ?? undefined,
    instagram: v("instagram")?.replace(/^@/, ""),
    abn,
    about: v("about"),
  };
}

/** A small CSV reader: quoted fields, doubled quotes, and commas or line breaks inside quotes. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  const endField = () => {
    row.push(field);
    field = "";
  };
  const endRow = () => {
    endField();
    rows.push(row);
    row = [];
  };
  const body = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  for (let i = 0; i < body.length; i++) {
    const ch = body[i];
    if (quoted) {
      if (ch === '"' && body[i + 1] === '"') {
        field += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") endField();
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && body[i + 1] === "\n") i++;
      endRow();
    } else field += ch;
  }
  if (field || row.length) endRow();
  return rows.filter((r) => r.some((f) => f.trim()));
}

const dupeKey = (name: string, postcode: string) => `${name.trim().toLowerCase()}|${postcode}`;
const placeKey = (state: string, suburbSlug: string) => `${state}/${suburbSlug}`;

function listingRow(input: ListingInput, slug: string, suburbSlug: string) {
  return {
    name: input.name,
    slug,
    suburbSlug,
    suburb: input.suburb,
    state: input.state,
    postcode: input.postcode,
    address: input.address ?? null,
    phone: input.phone ?? null,
    email: input.email ?? null,
    website: input.website ?? null,
    instagram: input.instagram ?? null,
    abn: input.abn ?? null,
    about: input.about ?? null,
    // Not queued for staff: nobody owns the listing yet, and a claim checks the ABN (D-04, D-09).
    abnStatus: "not_started" as VerificationStatus,
    source: "directory" as const,
  };
}

/** The slugs already used in each suburb named, so new listings can take the next free one. */
async function takenSlugs(tx: Executor, places: string[]): Promise<Map<string, Set<string>>> {
  const taken = new Map<string, Set<string>>(places.map((p) => [p, new Set()]));
  if (places.length === 0) return taken;
  const rows = await tx
    .select({ state: salons.state, suburbSlug: salons.suburbSlug, slug: salons.slug })
    .from(salons)
    .where(inArray(sql<string>`${salons.state} || '/' || ${salons.suburbSlug}`, places));
  for (const row of rows) taken.get(placeKey(row.state, row.suburbSlug))?.add(row.slug);
  return taken;
}

/** Listings already there with one of these ABNs, or the same name and postcode. */
async function existingListings(tx: Executor, inputs: ListingInput[]) {
  const abns = [...new Set(inputs.flatMap((i) => (i.abn ? [i.abn] : [])))];
  const keys = [...new Set(inputs.map((i) => dupeKey(i.name, i.postcode)))];
  const found = { abns: new Set<string>(), keys: new Set<string>() };
  if (inputs.length === 0) return found;
  const rows = await tx
    .select({ abn: salons.abn, name: salons.name, postcode: salons.postcode })
    .from(salons)
    .where(
      or(
        abns.length ? inArray(salons.abn, abns) : undefined,
        inArray(sql<string>`lower(${salons.name}) || '|' || ${salons.postcode}`, keys),
      ),
    );
  for (const row of rows) {
    if (row.abn) found.abns.add(row.abn);
    found.keys.add(dupeKey(row.name, row.postcode));
  }
  return found;
}

/** For a query on `salons`: the ID of the salon's longest-standing owner. */
const firstOwnerId = sql`(select m.user_id from salon_members m where m.salon_id = ${salons.id} and m.role = 'owner' order by m.created_at limit 1)`;

/**
 * Deletes someone and everything that is theirs, in the caller's transaction: profile,
 * applications, checks. A salon they made goes too; a directory listing they claimed goes back
 * to unclaimed. Audited as `user.deleted`, with anything in `after` added. Returns the files to
 * delete from R2 once the transaction has committed.
 */
async function deleteUserIn(
  tx: Executor,
  user: AdminUser,
  reason: string | undefined,
  actor: Actor,
  after: Record<string, unknown> = {},
): Promise<FilesToDelete> {
  const [profile] = await tx
    .select({ key: seekerProfiles.photoKey })
    .from(seekerProfiles)
    .where(eq(seekerProfiles.userId, user.id));
  const portfolio = await tx
    .select({ key: portfolioItems.imageKey })
    .from(portfolioItems)
    .where(eq(portfolioItems.userId, user.id));
  const evidence = (
    await tx
      .select({ documentKey: seekerChecks.documentKey, selfieKey: seekerChecks.selfieKey })
      .from(seekerChecks)
      .where(
        and(
          eq(seekerChecks.userId, user.id),
          or(isNotNull(seekerChecks.documentKey), isNotNull(seekerChecks.selfieKey)),
        ),
      )
  ).flatMap((row) => evidenceOf(row).map((key) => ({ key })));
  const { deleted: made, unclaimed: claimedListings } = await releaseSalonsOf(
    tx,
    user.id,
    actor,
    "Their owner's account was deleted by staff",
  );
  await tx.delete(users).where(eq(users.id, user.id));
  await recordAudit(tx, actor, {
    action: "user.deleted",
    targetType: "user",
    targetId: user.id,
    before: { name: user.name, email: user.email },
    after: {
      salons_deleted: made.map((s) => s.id),
      listings_unclaimed: claimedListings.map((s) => s.id),
      ...after,
    },
    reason,
  });
  return {
    media: [
      profile?.key,
      user.photoKey,
      ...portfolio.map((p) => p.key),
      ...made.flatMap((s) => [s.logoKey, s.heroKey]),
    ].filter((key): key is string => Boolean(key)),
    private: evidence.map((e) => e.key).filter((key): key is string => Boolean(key)),
  };
}

/** How many accounts with the cheap signs the Play test accounts list looks at closely (D-59). */
export const PLAY_TEST_CANDIDATES = 500;

// ---------------------------------------------------------------------------

export interface BackOfficeOptions {
  /** App Review's salon account (D-28, `APP_REVIEW_EMAIL`), marked on staff's lists. */
  reviewEmail?: string | null | undefined;
  /** App Review's job seeker account (D-61, `APP_REVIEW_MOBILE`), marked on staff's lists. */
  reviewMobile?: string | null | undefined;
}

/** The job seeker a report is about, beside whoever sent it. */
const reported = alias(users, "reported");

export function backOffice(db: Db, options: BackOfficeOptions = {}) {
  const reviewEmail = options.reviewEmail?.trim().toLowerCase() || null;
  const reviewMobile = options.reviewMobile?.trim() || null;
  /** One of App Review's two accounts (D-28, D-61). */
  const isAppReview = (user: Pick<AdminUser, "kind" | "email" | "phoneNumber">) =>
    user.kind === "salon"
      ? reviewEmail !== null && user.email.toLowerCase() === reviewEmail
      : reviewMobile !== null && user.phoneNumber === reviewMobile;

  async function userById(id: string): Promise<AdminUser | null> {
    const [row] = await db.select().from(users).where(eq(users.id, id)).limit(1);
    return row ?? null;
  }

  /** The salon's longest-standing owner, shown as "the owner" in lists (D-11). */
  async function firstOwnerOf(salonId: string): Promise<AdminUser | null> {
    const [row] = await db
      .select({ user: users })
      .from(salonMembers)
      .innerJoin(users, eq(users.id, salonMembers.userId))
      .where(and(eq(salonMembers.salonId, salonId), eq(salonMembers.role, "owner")))
      .orderBy(salonMembers.createdAt)
      .limit(1);
    return row?.user ?? null;
  }

  async function businessOf(salon: Pick<AdminSalon, "businessId">) {
    if (!salon.businessId) return null;
    const [business] = await db
      .select()
      .from(businesses)
      .where(eq(businesses.id, salon.businessId));
    if (!business) return null;
    const [members, theirSalons] = await Promise.all([
      businessTeam(db, business.id).members(),
      db
        .select({ id: salons.id, name: salons.name, suburb: salons.suburb, state: salons.state })
        .from(salons)
        .where(eq(salons.businessId, business.id))
        .orderBy(salons.createdAt),
    ]);
    return { business, members, salons: theirSalons };
  }

  async function salonById(id: string): Promise<AdminSalon | null> {
    const [row] = await db.select().from(salons).where(eq(salons.id, id)).limit(1);
    return row ?? null;
  }

  /** What is waiting for staff: the counts beside the portal's menu. */
  async function queues() {
    const [[checks], [doubleChecks], [toCheck], [claims], [reports]] = await Promise.all([
      db
        .select({ n: count() })
        .from(seekerChecks)
        .where(and(inArray(seekerChecks.status, OPEN_CHECK_STATUSES), reviewedByStaffSql())),
      db.select({ n: count() }).from(seekerChecks).where(awaitingDoubleCheckSql()),
      db.select({ n: count() }).from(salons).where(waitingForCheck()),
      db.select({ n: count() }).from(salonClaims).where(eq(salonClaims.status, "pending_review")),
      db
        .select({ n: count() })
        .from(conversationReports)
        .where(isNull(conversationReports.decidedAt)),
    ]);
    return {
      pendingChecks: checks?.n ?? 0,
      doubleChecks: doubleChecks?.n ?? 0,
      pendingCheck: toCheck?.n ?? 0,
      pendingClaims: claims?.n ?? 0,
      openReports: reports?.n ?? 0,
    };
  }

  /**
   * What `playTestAccountOf` decides on (D-59), for each of these accounts that exists, with
   * its verdict and what staff see of it. `lock` holds the accounts until the transaction ends.
   */
  async function playTestSignals(
    ex: Executor,
    ids: readonly string[],
    options: { lock?: boolean } = {},
  ) {
    if (!ids.length) return [];
    const people = ex
      .select({
        user: users,
        teamCount,
        applications: sql<number>`(select count(*)::int from ${applications} where ${applications.seekerId} = ${users.id})`,
        checks: sql<number>`(select count(*)::int from ${seekerChecks} where ${seekerChecks.userId} = ${users.id})`,
      })
      .from(users)
      .where(inArray(users.id, [...ids]));
    const found = await (options.lock ? people.for("update", { of: users }) : people);
    if (!found.length) return [];
    const userIds = found.map((row) => row.user.id);
    const providers = await ex
      .select({ userId: accounts.userId, provider: accounts.providerId })
      .from(accounts)
      .where(inArray(accounts.userId, userIds));
    const signedIn = await ex
      .select({
        userId: sessions.userId,
        ip: sessions.ipAddress,
        userAgent: sessions.userAgent,
        at: sessions.createdAt,
      })
      .from(sessions)
      .where(inArray(sessions.userId, userIds))
      .orderBy(desc(sessions.createdAt));
    // Every address they did anything from, kept for good: sessions go 60 days after they end.
    const audited = await ex
      .select({ userId: auditLog.actorId, ip: auditLog.ip, at: max(auditLog.occurredAt) })
      .from(auditLog)
      .where(and(eq(auditLog.actorType, "user"), inArray(auditLog.actorId, userIds)))
      .groupBy(auditLog.actorId, auditLog.ip)
      .orderBy(desc(max(auditLog.occurredAt)));
    return found.map((row) => {
      const id = row.user.id;
      const theirSessions = signedIn.filter((s) => s.userId === id);
      const theirAudit = audited.filter((a) => a.userId === id);
      const verdict = playTestAccountOf({
        email: row.user.email,
        providers: providers.filter((p) => p.userId === id).map((p) => p.provider),
        kind: row.user.kind,
        salons: Number(row.teamCount),
        applications: Number(row.applications),
        checks: Number(row.checks),
        sessions: theirSessions,
        auditIps: theirAudit.map((a) => a.ip),
      });
      const [newestSession] = theirSessions;
      const newestAudit = theirAudit.find((a) => a.ip && a.at);
      return {
        user: row.user,
        verdict,
        lastSignIn: newestSession
          ? { at: newestSession.at, ip: newestSession.ip, userAgent: newestSession.userAgent }
          : newestAudit?.at
            ? { at: newestAudit.at, ip: newestAudit.ip, userAgent: null }
            : null,
        addresses: [
          ...new Set(
            [...theirSessions.map((s) => s.ip), ...theirAudit.map((a) => a.ip)].filter(
              (ip): ip is string => Boolean(ip?.trim()),
            ),
          ),
        ],
      };
    });
  }

  return {
    ...staffOffice(db),
    queues,

    // Job roles (D-72).
    jobRoles: jobRolesOffice(db),

    // Site-wide switches (D-29).
    settings: {
      get: () => readSiteSettings(db),

      /** Changes the settings given, audited (`settings.changed`). Returns them all, after. */
      async set(changes: Partial<SiteSettings>, staffId: string, actor: Actor) {
        return db.transaction(async (tx) => {
          const before = await readSiteSettings(tx);
          for (const [key, value] of Object.entries(changes)) {
            if (value === undefined) continue;
            await tx
              .insert(siteSettings)
              .values({ key, value, updatedBy: staffId })
              .onConflictDoUpdate({
                target: siteSettings.key,
                set: { value, updatedBy: staffId, updatedAt: new Date() },
              });
          }
          const after = await readSiteSettings(tx);
          await recordAudit(tx, actor, {
            action: "settings.changed",
            targetType: "settings",
            before,
            after,
          });
          return after;
        });
      },
    },

    /** The numbers on the overview, and the newest accounts. */
    async overview() {
      const week = new Date(Date.now() - 7 * DAY_MS);
      const one = async (query: Promise<{ n: number | string | null }[]>) =>
        Number((await query)[0]?.n ?? 0);
      const [
        seekers,
        idVerifiedSeekers,
        employers,
        salonsTotal,
        salonsClaimed,
        liveJobs,
        applicationsAll,
        applicationsWeek,
        signupsWeek,
        featuredJobs,
        revenueCents,
        waiting,
        newest,
      ] = await Promise.all([
        one(db.select({ n: count() }).from(users).where(eq(users.kind, "seeker"))),
        one(
          db
            .select({ n: sql<number>`count(distinct ${seekerChecks.userId})::int` })
            .from(seekerChecks)
            .where(and(eq(seekerChecks.kind, "identity"), eq(seekerChecks.status, "verified"))),
        ),
        one(db.select({ n: count() }).from(users).where(eq(users.kind, "salon"))),
        one(db.select({ n: count() }).from(salons)),
        one(db.select({ n: count() }).from(salons).where(claimed())),
        one(db.select({ n: count() }).from(jobs).where(live())),
        one(db.select({ n: count() }).from(applications)),
        one(db.select({ n: count() }).from(applications).where(gt(applications.createdAt, week))),
        one(db.select({ n: count() }).from(users).where(gt(users.createdAt, week))),
        one(
          db
            .select({ n: count() })
            .from(jobs)
            .where(and(live(), eq(jobs.featured, true))),
        ),
        one(
          db
            .select({ n: sum(payments.amountCents) })
            .from(payments)
            .where(eq(payments.status, "paid")),
        ),
        queues(),
        db
          .select({
            id: users.id,
            name: users.name,
            email: users.email,
            createdAt: users.createdAt,
            kind: users.kind,
          })
          .from(users)
          .orderBy(desc(users.id))
          .limit(8),
      ]);
      return {
        seekers,
        idVerifiedSeekers,
        employers,
        salons: {
          total: salonsTotal,
          claimed: salonsClaimed,
          unclaimed: salonsTotal - salonsClaimed,
        },
        liveJobs,
        applications: { week: applicationsWeek, all: applicationsAll },
        signupsWeek,
        featuredJobs,
        revenueCents,
        ...waiting,
        newest,
      };
    },

    // -----------------------------------------------------------------------
    // People
    // -----------------------------------------------------------------------

    users: {
      find: userById,

      /** Job seekers' verification (D-41): each one's score and where each check is up to. */
      verificationOf: (ids: string[]) => checks(db).summariesFor(ids),

      /**
       * Newest first. `q` matches the email, name, phone number or a verification ID
       * (`SSV-…`).
       */
      async search(options: {
        limit: number;
        before?: string | undefined;
        q?: string | undefined;
        /** Only accounts of this kind (D-61). */
        kind?: AccountKind | undefined;
        banned?: boolean | undefined;
        flagged?: boolean | undefined;
        /** Job seekers whose verification score (D-41) is at least, or at most, this. */
        scoreMin?: number | undefined;
        scoreMax?: number | undefined;
      }) {
        const q = options.q?.trim();
        const pattern = q ? contains(q) : undefined;
        const phone = q ? phonePattern(q) : null;
        const byScore = options.scoreMin !== undefined || options.scoreMax !== undefined;
        const score = verificationScoreSql();
        const where = and(
          options.before ? lt(users.id, options.before) : undefined,
          options.kind ? eq(users.kind, options.kind) : undefined,
          // Only job seekers have a score.
          byScore ? eq(users.kind, "seeker") : undefined,
          options.scoreMin !== undefined ? sql`${score} >= ${options.scoreMin}` : undefined,
          options.scoreMax !== undefined ? sql`${score} <= ${options.scoreMax}` : undefined,
          options.banned === undefined
            ? undefined
            : options.banned
              ? isNotNull(users.suspendedAt)
              : isNull(users.suspendedAt),
          options.flagged === undefined
            ? undefined
            : options.flagged
              ? sql`${openFlagCount} > 0`
              : sql`${openFlagCount} = 0`,
          q && pattern
            ? or(
                ilike(users.email, pattern),
                ilike(users.name, pattern),
                ilike(
                  sql`${seekerProfiles.firstName} || ' ' || ${seekerProfiles.lastName}`,
                  pattern,
                ),
                phone ? ilike(users.phoneNumber, phone) : undefined,
                phone ? ilike(seekerProfiles.phone, phone) : undefined,
                sql`exists (select 1 from ${seekerChecks} where ${seekerChecks.userId} = ${users.id} and ${seekerChecks.reference} = ${q.toUpperCase()})`,
              )
            : undefined,
        );
        const rows = await db
          .select({
            user: users,
            firstName: seekerProfiles.firstName,
            lastName: seekerProfiles.lastName,
            openFlags: openFlagCount,
            idVerified,
          })
          .from(users)
          .leftJoin(seekerProfiles, eq(seekerProfiles.userId, users.id))
          .where(where)
          .orderBy(desc(users.id))
          .limit(options.limit);
        return rows.map((row) => ({ ...row, appReview: isAppReview(row.user) }));
      },

      /** Everything staff see on a person's page. */
      async detail(id: string) {
        const [row] = await db
          .select({ user: users, profile: seekerProfiles })
          .from(users)
          .leftJoin(seekerProfiles, eq(seekerProfiles.userId, users.id))
          .where(eq(users.id, id))
          .limit(1);
        if (!row) return null;
        const [checks, applied, owned, flags, [active], full, endorsements, signIns, recent] =
          await Promise.all([
            db
              .select()
              .from(seekerChecks)
              .where(eq(seekerChecks.userId, id))
              .orderBy(desc(seekerChecks.createdAt)),
            db
              .select({
                id: applications.id,
                status: applications.status,
                createdAt: applications.createdAt,
                job: {
                  id: jobs.id,
                  title: jobs.title,
                  state: jobs.state,
                  suburbSlug: jobs.suburbSlug,
                  slug: jobs.slug,
                },
                salon: { id: salons.id, name: salons.name },
              })
              .from(applications)
              .innerJoin(jobs, eq(jobs.id, applications.jobId))
              .innerJoin(salons, eq(salons.id, jobs.salonId))
              .where(eq(applications.seekerId, id))
              .orderBy(desc(applications.createdAt)),
            db
              .select({ salon: salons, role: salonMembers.role })
              .from(salonMembers)
              .innerJoin(salons, eq(salons.id, salonMembers.salonId))
              .where(eq(salonMembers.userId, id))
              .orderBy(salonMembers.createdAt),
            db
              .select()
              .from(userFlags)
              .where(eq(userFlags.userId, id))
              .orderBy(desc(userFlags.createdAt)),
            db
              .select({ n: count() })
              .from(sessions)
              .where(and(eq(sessions.userId, id), gt(sessions.expiresAt, sql`now()`))),
            // The whole profile, as the salons they applied to see it.
            fullProfileOf(db, id),
            // Every endorsement, asked for or written, shown or hidden: staff see them all.
            db
              .select()
              .from(seekerEndorsements)
              .where(eq(seekerEndorsements.userId, id))
              .orderBy(desc(seekerEndorsements.createdAt)),
            // Google or Apple connected (an email or mobile code makes no row).
            db
              .select({ provider: accounts.providerId, createdAt: accounts.createdAt })
              .from(accounts)
              .where(eq(accounts.userId, id))
              .orderBy(accounts.createdAt),
            // Where they signed in from, newest first. Never the token.
            db
              .select({
                ipAddress: sessions.ipAddress,
                userAgent: sessions.userAgent,
                createdAt: sessions.createdAt,
                expiresAt: sessions.expiresAt,
              })
              .from(sessions)
              .where(eq(sessions.userId, id))
              .orderBy(desc(sessions.createdAt))
              .limit(10),
          ]);
        return {
          ...row,
          full,
          endorsements,
          signIns,
          recentSessions: recent,
          appReview: isAppReview(row.user),
          checks,
          applications: applied,
          salons: owned,
          flags,
          activeSessions: active?.n ?? 0,
        };
      },

      async addFlag(user: AdminUser, reason: string, actor: Actor): Promise<AdminFlag> {
        return db.transaction(async (tx) => {
          const [flag] = await tx
            .insert(userFlags)
            .values({ userId: user.id, reason, createdBy: actor.id ?? user.id })
            .returning();
          await recordAudit(tx, actor, {
            action: "user.flagged",
            targetType: "user",
            targetId: user.id,
            after: { flag: flag?.id },
            reason,
          });
          return flag as AdminFlag;
        });
      },

      async findFlag(id: string): Promise<AdminFlag | null> {
        const [row] = await db.select().from(userFlags).where(eq(userFlags.id, id)).limit(1);
        return row ?? null;
      },

      async resolveFlag(flag: AdminFlag, actor: Actor): Promise<AdminFlag> {
        if (flag.resolvedAt) return flag;
        return db.transaction(async (tx) => {
          const [row] = await tx
            .update(userFlags)
            .set({ resolvedAt: new Date() })
            .where(eq(userFlags.id, flag.id))
            .returning();
          await recordAudit(tx, actor, {
            action: "user.flag_resolved",
            targetType: "user",
            targetId: flag.userId,
            before: { flag: flag.id, reason: flag.reason },
          });
          return row as AdminFlag;
        });
      },

      /** Bans someone: they're signed out everywhere at once and can't sign in again. */
      async ban(user: AdminUser, reason: string, actor: Actor): Promise<AdminUser> {
        return db.transaction(async (tx) => {
          const [row] = await tx
            .update(users)
            .set({ suspendedAt: new Date(), suspendedReason: reason })
            .where(eq(users.id, user.id))
            .returning();
          const ended = await tx
            .delete(sessions)
            .where(eq(sessions.userId, user.id))
            .returning({ id: sessions.id });
          await recordAudit(tx, actor, {
            action: "user.banned",
            targetType: "user",
            targetId: user.id,
            after: { sessions_ended: ended.length },
            reason,
          });
          return row as AdminUser;
        });
      },

      async unban(user: AdminUser, actor: Actor): Promise<AdminUser> {
        if (!user.suspendedAt) return user;
        return db.transaction(async (tx) => {
          const [row] = await tx
            .update(users)
            .set({ suspendedAt: null, suspendedReason: null })
            .where(eq(users.id, user.id))
            .returning();
          await recordAudit(tx, actor, {
            action: "user.unbanned",
            targetType: "user",
            targetId: user.id,
            before: { reason: user.suspendedReason },
          });
          return row as AdminUser;
        });
      },

      /** Ends every session. Returns how many there were. */
      async signOutEverywhere(user: AdminUser, actor: Actor): Promise<number> {
        return db.transaction(async (tx) => {
          const ended = await tx
            .delete(sessions)
            .where(eq(sessions.userId, user.id))
            .returning({ id: sessions.id });
          await recordAudit(tx, actor, {
            action: "user.signed_out_everywhere",
            targetType: "user",
            targetId: user.id,
            after: { sessions_ended: ended.length },
          });
          return ended.length;
        });
      },

      /**
       * Local development only (the API offers it nowhere else): a new session as this person, so
       * staff can use the website or the app as them. Returns the session's token, unsigned.
       */
      async signInAs(
        user: AdminUser,
        actor: Actor,
        device: { ipAddress?: string | undefined; userAgent?: string | undefined } = {},
      ): Promise<string> {
        const id = uuidv7();
        const token = randomBase62(24);
        return db.transaction(async (tx) => {
          await tx.insert(sessions).values({
            id,
            userId: user.id,
            token,
            expiresAt: new Date(Date.now() + LIMITS.sessionDays * 24 * 60 * 60 * 1000),
            ipAddress: device.ipAddress ?? "",
            userAgent: device.userAgent ?? "",
          });
          await recordAudit(tx, actor, {
            action: "user.signed_in_as",
            targetType: "user",
            targetId: user.id,
            after: { session: id },
          });
          return token;
        });
      },

      /**
       * Clears every verification check they have (identity, work rights, qualifications), so they
       * start again from not verified. Returns the PRIVATE bucket keys of any certificate or ID
       * photo still waiting for a decision, for the caller to delete.
       */
      /** The people Vericheck remembers for them: forgotten before they or their checks go. */
      rememberedPeople: (user: AdminUser) => checks(db).rememberedPeople(user.id),

      async resetVerifications(
        user: AdminUser,
        actor: Actor,
        reason?: string,
      ): Promise<{ removed: number; evidenceKeys: string[] }> {
        return db.transaction(async (tx) => {
          const removed = await tx
            .delete(seekerChecks)
            .where(eq(seekerChecks.userId, user.id))
            .returning({
              kind: seekerChecks.kind,
              documentKey: seekerChecks.documentKey,
              selfieKey: seekerChecks.selfieKey,
            });
          await recordAudit(tx, actor, {
            action: "user.verifications_reset",
            targetType: "user",
            targetId: user.id,
            after: { checks_removed: removed.length, kinds: removed.map((r) => r.kind) },
            ...(reason ? { reason } : {}),
          });
          return {
            removed: removed.length,
            evidenceKeys: removed.flatMap(evidenceOf),
          };
        });
      },

      /**
       * Deletes someone and everything that is theirs: profile, applications, checks. A salon
       * they made goes too; a directory listing they claimed goes back to unclaimed. Returns the
       * files to delete from R2 once this has committed.
       */
      async delete(
        user: AdminUser,
        reason: string | undefined,
        actor: Actor,
      ): Promise<FilesToDelete> {
        return db.transaction((tx) => deleteUserIn(tx, user, reason, actor));
      },
    },

    // -----------------------------------------------------------------------
    // Accounts Google Play's pre-launch report made (D-59)
    // -----------------------------------------------------------------------

    playTestAccounts: {
      /**
       * The accounts `playTestAccountOf` says the robot made, newest first. Only the newest
       * `limit` accounts with the cheap signs (Gmail, Google sign-in, Not set up, nothing
       * applied for or checked) are looked at closely.
       */
      async list(limit = PLAY_TEST_CANDIDATES) {
        const candidates = await db
          .select({ id: users.id })
          .from(users)
          .where(
            and(
              ilike(users.email, "%@gmail.com"),
              eq(users.kind, "salon"),
              sql`${teamCount} = 0`,
              sql`exists (select 1 from ${accounts} where ${accounts.userId} = ${users.id} and ${accounts.providerId} = 'google')`,
              sql`not exists (select 1 from ${applications} where ${applications.seekerId} = ${users.id})`,
              sql`not exists (select 1 from ${seekerChecks} where ${seekerChecks.userId} = ${users.id})`,
            ),
          )
          .orderBy(desc(users.id))
          .limit(limit);
        const rows = await playTestSignals(
          db,
          candidates.map((row) => row.id),
        );
        return rows
          .filter((row) => row.verdict.robot)
          .sort((a, b) => (a.user.id < b.user.id ? 1 : -1));
      },

      /**
       * Deletes accounts the robot made, each as deleting a person does (`user.deleted`, with
       * the reason). Every one is checked again first, in the same transaction: if any is gone
       * or isn't the robot's, nothing is deleted and they're returned instead. Returns the files
       * to delete from R2 once this has committed. `dryRun` checks them and deletes nothing.
       */
      async delete(
        ids: readonly string[],
        reason: string,
        actor: Actor,
        options: { dryRun?: boolean } = {},
      ): Promise<
        | { deleted: AdminUser[]; files: FilesToDelete }
        | { missing: string[] }
        | { refused: { user: AdminUser; because: string }[] }
      > {
        return db.transaction(async (tx) => {
          const rows = await playTestSignals(tx, ids, { lock: true });
          const missing = ids.filter((id) => !rows.some((row) => row.user.id === id));
          if (missing.length) return { missing };
          const refused = rows.flatMap((row) =>
            row.verdict.robot ? [] : [{ user: row.user, because: row.verdict.because }],
          );
          if (refused.length) return { refused };
          const files: FilesToDelete = { media: [], private: [] };
          if (options.dryRun) return { deleted: rows.map((row) => row.user), files };
          for (const row of rows) {
            const gone = await deleteUserIn(tx, row.user, reason, actor, {
              play_test_account: true,
            });
            files.media.push(...gone.media);
            files.private.push(...gone.private);
          }
          return { deleted: rows.map((row) => row.user), files };
        });
      },
    },

    // -----------------------------------------------------------------------
    // Salons
    // -----------------------------------------------------------------------

    salons: {
      find: salonById,

      /** Newest first. `q` matches the name, suburb, ABN or the owner's email. */
      async search(options: {
        limit: number;
        before?: string | undefined;
        q?: string | undefined;
        abnStatus?: VerificationStatus | undefined;
        claimed?: boolean | undefined;
        status?: SalonStatus | undefined;
        /** Salons to check (D-62): on Salon Staff, active, not checked, with a job posted. */
        toCheck?: boolean | undefined;
      }) {
        const q = options.q?.trim();
        const where = and(
          options.before ? lt(salons.id, options.before) : undefined,
          options.abnStatus ? eq(salons.abnStatus, options.abnStatus) : undefined,
          options.toCheck ? waitingForCheck() : undefined,
          options.status ? eq(salons.status, options.status) : undefined,
          options.claimed === undefined ? undefined : options.claimed ? claimed() : unclaimed(),
          q
            ? or(
                ilike(salons.name, contains(q)),
                ilike(salons.suburb, contains(q)),
                ilike(salons.abn, contains(q.replace(/\s+/g, ""))),
                sql`exists (select 1 from salon_members m join users u on u.id = m.user_id where m.salon_id = ${salons.id} and u.email ilike ${contains(q)})`,
              )
            : undefined,
        );
        return db
          .select({
            salon: salons,
            owner: { id: users.id, name: users.name, email: users.email },
            liveJobs: liveJobCount,
          })
          .from(salons)
          .leftJoin(users, eq(users.id, firstOwnerId))
          .where(where)
          .orderBy(desc(salons.id))
          .limit(options.limit);
      },

      /** The first owner and live job count shown beside a salon in the list. */
      async summary(salon: AdminSalon) {
        const [owner, [liveRow]] = await Promise.all([
          firstOwnerOf(salon.id),
          db
            .select({ n: count() })
            .from(jobs)
            .where(and(eq(jobs.salonId, salon.id), live())),
        ]);
        return {
          owner: owner ? { id: owner.id, name: owner.name, email: owner.email } : null,
          liveJobs: liveRow?.n ?? 0,
        };
      },

      /** Everything staff see on a salon's page. */
      async detail(id: string) {
        const salon = await salonById(id);
        if (!salon) return null;
        const [owner, team, salonJobs, salonPayments, claims, business] = await Promise.all([
          firstOwnerOf(id),
          salonTeam(db, id).members(),
          db
            .select({ job: jobs, applicants: applicantCount })
            .from(jobs)
            .where(eq(jobs.salonId, id))
            .orderBy(desc(jobs.createdAt)),
          db
            .select()
            .from(payments)
            .where(eq(payments.salonId, id))
            .orderBy(desc(payments.createdAt)),
          db
            .select({
              claim: salonClaims,
              claimant: { id: users.id, name: users.name, email: users.email },
            })
            .from(salonClaims)
            .innerJoin(users, eq(users.id, salonClaims.userId))
            .where(eq(salonClaims.salonId, id))
            .orderBy(desc(salonClaims.createdAt)),
          businessOf(salon),
        ]);
        return { salon, owner, team, jobs: salonJobs, payments: salonPayments, claims, business };
      },

      /**
       * Suspended: its jobs are hidden and it can't post. Removed: also gone from the directory.
       * Both can be undone by setting it back to active.
       */
      async setStatus(
        salon: AdminSalon,
        status: SalonStatus,
        reason: string | undefined,
        actor: Actor,
      ): Promise<AdminSalon> {
        return db.transaction(async (tx) => {
          const [row] = await tx
            .update(salons)
            .set({ status, statusReason: status === "active" ? null : (reason ?? null) })
            .where(eq(salons.id, salon.id))
            .returning();
          await recordAudit(tx, actor, {
            action: status === "active" ? "salon.reinstated" : `salon.${status}`,
            targetType: "salon",
            targetId: salon.id,
            before: { status: salon.status },
            after: { status },
            reason,
          });
          return row as AdminSalon;
        });
      },

      /** Deletes a salon with its jobs, applications, payments and claims. The owner's account stays. */
      async delete(
        salon: AdminSalon,
        reason: string | undefined,
        actor: Actor,
      ): Promise<FilesToDelete> {
        await db.transaction(async (tx) => {
          await tx.delete(salons).where(eq(salons.id, salon.id));
          await recordAudit(tx, actor, {
            action: "salon.deleted",
            targetType: "salon",
            targetId: salon.id,
            before: {
              name: salon.name,
              suburb: salon.suburb,
              state: salon.state,
            },
            reason,
          });
        });
        return {
          media: [salon.logoKey, salon.heroKey].filter((key): key is string => Boolean(key)),
          private: [],
        };
      },

      /**
       * Marks a salon checked (D-62): staff know whoever runs it really does. It can then see
       * applicants' numbers and reach people who haven't applied. `false` takes that away.
       */
      async setChecked(salon: AdminSalon, checked: boolean, actor: Actor): Promise<AdminSalon> {
        return db.transaction(async (tx) => {
          const [row] = await tx
            .update(salons)
            .set(
              checked
                ? { checkedAt: new Date(), checkedBy: actor.id ?? null }
                : { checkedAt: null, checkedBy: null },
            )
            .where(eq(salons.id, salon.id))
            .returning();
          await recordAudit(tx, actor, {
            action: checked ? "salon.checked" : "salon.unchecked",
            targetType: "salon",
            targetId: salon.id,
            before: { checked: salon.checkedAt !== null },
            after: { checked },
          });
          return row as AdminSalon;
        });
      },

      /**
       * Who applied to the salon's live jobs and hasn't withdrawn, with the job: told when staff
       * suspend it and its jobs come down (D-62).
       */
      async applicantsOfLiveJobs(salonId: string) {
        return db
          .selectDistinctOn([applications.seekerId, jobs.id], {
            userId: users.id,
            email: users.email,
            phoneNumber: users.phoneNumber,
            jobTitle: jobs.title,
          })
          .from(applications)
          .innerJoin(jobs, eq(jobs.id, applications.jobId))
          .innerJoin(users, eq(users.id, applications.seekerId))
          .where(
            and(
              eq(jobs.salonId, salonId),
              live(),
              isNull(jobs.removedAt),
              ne(applications.status, "withdrawn"),
              isNull(users.suspendedAt),
            ),
          );
      },

      async setAbnStatus(
        salon: AdminSalon,
        status: "verified" | "failed",
        actor: Actor,
      ): Promise<AdminSalon> {
        return db.transaction(async (tx) => {
          const [row] = await tx
            .update(salons)
            .set({ abnStatus: status })
            .where(eq(salons.id, salon.id))
            .returning();
          await recordAudit(tx, actor, {
            action: `salon.abn_${status}`,
            targetType: "salon",
            targetId: salon.id,
            before: { abn_status: salon.abnStatus },
            after: { abn_status: status, abn: salon.abn },
          });
          return row as AdminSalon;
        });
      },

      /** The salon's business (D-76): its free period and listings. Null for an unclaimed listing. */
      business: businessOf,

      /**
       * Extends the salon's business's free period by `days` (from today if it has ended), or ends
       * it now (D-76: every salon of the business shares it).
       */
      async setFreePeriod(
        business: Business,
        change: { days: number } | { end: true },
        actor: Actor,
      ): Promise<Business> {
        const now = new Date();
        const from = business.freeUntil && business.freeUntil > now ? business.freeUntil : now;
        const freeUntil = "end" in change ? now : new Date(from.getTime() + change.days * DAY_MS);
        return db.transaction(async (tx) => {
          const [row] = await tx
            .update(businesses)
            .set({ freeUntil })
            .where(eq(businesses.id, business.id))
            .returning();
          await recordAudit(tx, actor, {
            action:
              "end" in change ? "business.free_period_ended" : "business.free_period_extended",
            targetType: "business",
            targetId: business.id,
            before: { free_until: business.freeUntil?.toISOString() ?? null },
            after: {
              free_until: freeUntil.toISOString(),
              ...("days" in change ? { days: change.days } : {}),
            },
          });
          return row as Business;
        });
      },

      /**
       * Gives (or with a negative `delta`, takes away) listings from the salon's business, for
       * every salon of it to use (D-76). Never below zero.
       */
      async adjustCredits(
        business: Business,
        delta: number,
        reason: string,
        actor: Actor,
      ): Promise<Business> {
        return db.transaction(async (tx) => {
          const [row] = await tx
            .update(businesses)
            .set({ listingCredits: sql`greatest(${businesses.listingCredits} + ${delta}, 0)` })
            .where(eq(businesses.id, business.id))
            .returning();
          await recordAudit(tx, actor, {
            action: "business.credits_changed",
            targetType: "business",
            targetId: business.id,
            before: { credits: business.listingCredits },
            after: { credits: row?.listingCredits, delta },
            reason,
          });
          return row as Business;
        });
      },

      /**
       * Moves the salon into another business (D-76), for a salon that changed hands or listings
       * added to a chain. `to` is a business's ID (`biz_…`), or a salon account's email: the
       * business they own, or a new one named after the salon with them as its owner (not counted
       * against the businesses they may start). Returns the salon and its new business.
       */
      async move(
        salon: AdminSalon,
        to: string,
        actor: Actor,
        dryRun = false,
      ): Promise<{ salon: AdminSalon; business: Business }> {
        return db.transaction(async (tx) => {
          const target = to.trim();
          let businessId: string | null = null;
          let owner: { id: string; email: string } | null = null;
          if (target.toLowerCase().startsWith("biz_")) {
            const id = decodeId("business", target.toLowerCase());
            const [found] = id
              ? await tx.select({ id: businesses.id }).from(businesses).where(eq(businesses.id, id))
              : [];
            if (!found) {
              throw new ApiError("not_found", {
                detail: "No business with that ID",
                hint: "Copy it from the Business line of one of its salons in the admin portal.",
              });
            }
            businessId = found.id;
          } else {
            const [person] = await tx
              .select({ id: users.id, email: users.email })
              .from(users)
              .where(
                and(eq(users.kind, "salon"), sql`lower(${users.email}) = ${target.toLowerCase()}`),
              );
            if (!person) {
              throw new ApiError("not_found", {
                detail: "No salon account with that email",
                hint: "They sign up as a salon first (email code, Google or Apple), then move the salon.",
              });
            }
            const owned = (await membershipsOf(tx, person.id)).filter((m) => m.role === "owner");
            if (owned.length > 1) {
              throw new ApiError("conflict", {
                detail: `${person.email} owns ${owned.length} businesses`,
                hint: "Move it by the business's ID instead: it's on the Business line of each of its salons.",
              });
            }
            businessId = owned[0]?.businessId ?? null;
            owner = person;
          }
          if (dryRun) {
            const [current] = businessId
              ? await tx.select().from(businesses).where(eq(businesses.id, businessId))
              : [];
            return {
              salon,
              business:
                current ??
                ({
                  id: "00000000-0000-0000-0000-000000000000",
                  name: salon.name,
                  freeUntil: null,
                  listingCredits: 0,
                  stripeCustomerId: null,
                  createdBy: null,
                  createdAt: new Date(),
                  updatedAt: new Date(),
                } as Business),
            };
          }
          const into =
            businessId ??
            (await startBusiness(tx, (owner as { id: string }).id, salon.name, actor, null));
          const moved = await moveSalon(tx, salon.id, into, actor, `To ${target}`);
          const [business] = await tx.select().from(businesses).where(eq(businesses.id, into));
          return { salon: moved as AdminSalon, business: business as Business };
        });
      },

      /**
       * Changes a salon's details, as its owner would in their settings: a new name, suburb or
       * state gives it a new address and the old one redirects. Recorded as the staff member's.
       */
      async updateDetails(
        salon: AdminSalon,
        changes: SalonChanges,
        actor: Actor,
      ): Promise<AdminSalon> {
        return (await salonScope(db, salon.id).update(changes, null, actor)) as AdminSalon;
      },

      /**
       * Takes the salon out of its business (D-76), so nobody on its team reaches it: it becomes an
       * unclaimed directory listing anyone can claim. The business keeps its team, listings and
       * card.
       */
      async unclaim(salon: AdminSalon, actor: Actor): Promise<AdminSalon> {
        return db.transaction(async (tx) => {
          const team = await tx
            .select({ userId: salonMembers.userId, role: salonMembers.role })
            .from(salonMembers)
            .where(eq(salonMembers.salonId, salon.id));
          const row = await unclaimSalon(tx, salon.id);
          await recordAudit(tx, actor, {
            action: "salon.unclaimed",
            targetType: "salon",
            targetId: salon.id,
            before: { team, source: salon.source },
          });
          return row as AdminSalon;
        });
      },
    },

    // -----------------------------------------------------------------------
    // The directory
    // -----------------------------------------------------------------------

    directory: {
      /** Adds one unclaimed listing. Throws `DuplicateListingError` if it is already listed. */
      async add(input: ListingInput, actor: Actor): Promise<AdminSalon> {
        return db.transaction(async (tx) => {
          const existing = await existingListings(tx, [input]);
          if ((input.abn && existing.abns.has(input.abn)) || existing.keys.size > 0) {
            throw new DuplicateListingError();
          }
          const suburbSlug = slugify(input.suburb);
          const place = placeKey(input.state, suburbSlug);
          const taken = (await takenSlugs(tx, [place])).get(place) ?? new Set();
          const slug = nextFreeSlug(slugify(input.name) || "salon", taken);
          const [row] = await tx
            .insert(salons)
            .values(listingRow(input, slug, suburbSlug))
            .returning();
          const salon = row as AdminSalon;
          await recordAudit(tx, actor, {
            action: "directory.listing_added",
            targetType: "salon",
            targetId: salon.id,
            after: { name: salon.name, suburb: salon.suburb, state: salon.state },
          });
          return salon;
        });
      },

      /**
       * Imports listings from a CSV. Rows already listed (same ABN, or same name and postcode)
       * are counted as duplicates and skipped; rows that don't check out are reported.
       */
      async importCsv(text: string, actor: Actor) {
        const rows = parseCsv(text);
        const header = (rows[0] ?? []).map((h) => h.trim().toLowerCase());
        const missing = REQUIRED_COLUMNS.filter((column) => !header.includes(column));
        if (missing.length) {
          throw new DirectoryImportError(
            `The first row must be the header, with at least ${REQUIRED_COLUMNS.join(", ")} (missing ${missing.join(", ")})`,
          );
        }
        if (rows.length < 2) throw new DirectoryImportError("The CSV has a header but no listings");
        if (rows.length - 1 > DIRECTORY_IMPORT_MAX_ROWS) {
          throw new DirectoryImportError(
            `The CSV has ${rows.length - 1} listings; import up to ${DIRECTORY_IMPORT_MAX_ROWS.toLocaleString("en-AU")} at a time`,
          );
        }

        const errors: { row: number; message: string }[] = [];
        const valid: ListingInput[] = [];
        for (const [index, cells] of rows.slice(1).entries()) {
          const raw = Object.fromEntries(header.map((column, i) => [column, cells[i]]));
          const input = cleanListing(raw);
          // Row 1 is the header.
          if (typeof input === "string") errors.push({ row: index + 2, message: input });
          else valid.push(input);
        }

        return db.transaction(async (tx) => {
          const existing = await existingListings(tx, valid);
          const fresh: ListingInput[] = [];
          let duplicates = 0;
          for (const input of valid) {
            const key = dupeKey(input.name, input.postcode);
            if ((input.abn && existing.abns.has(input.abn)) || existing.keys.has(key)) {
              duplicates++;
              continue;
            }
            // A row repeated within the file counts as a duplicate too.
            if (input.abn) existing.abns.add(input.abn);
            existing.keys.add(key);
            fresh.push(input);
          }

          const placed = fresh.map((input) => {
            const suburbSlug = slugify(input.suburb);
            return { input, suburbSlug, place: placeKey(input.state, suburbSlug) };
          });
          const taken = await takenSlugs(tx, [...new Set(placed.map((p) => p.place))]);
          const values = placed.map(({ input, suburbSlug, place }) => {
            const used = taken.get(place) ?? new Set<string>();
            const slug = nextFreeSlug(slugify(input.name) || "salon", used);
            used.add(slug);
            taken.set(place, used);
            return listingRow(input, slug, suburbSlug);
          });
          // Postgres takes up to 65,535 parameters per statement.
          for (let i = 0; i < values.length; i += 500) {
            await tx.insert(salons).values(values.slice(i, i + 500));
          }
          const report = { added: values.length, duplicates, errors };
          await recordAudit(tx, actor, {
            action: "directory.imported",
            targetType: "directory",
            after: { added: report.added, duplicates, errors: errors.length },
          });
          return report;
        });
      },
    },

    // -----------------------------------------------------------------------
    // Jobs and payments
    // -----------------------------------------------------------------------

    jobs: {
      async find(id: string): Promise<AdminJob | null> {
        const [row] = await db.select().from(jobs).where(eq(jobs.id, id)).limit(1);
        return row ?? null;
      },

      /** Newest first. `q` matches the title, the salon's name or the suburb. */
      async search(options: {
        limit: number;
        before?: string | undefined;
        q?: string | undefined;
        status?: AdminJobFilter | undefined;
        id?: string | undefined;
      }) {
        const q = options.q?.trim();
        const filters: Record<AdminJobFilter, SQL | undefined> = {
          live: live(),
          expired: and(eq(jobs.status, "published"), lte(jobs.expiresAt, sql`now()`)),
          draft: eq(jobs.status, "draft"),
          closed: and(eq(jobs.status, "closed"), isNull(jobs.removedAt)),
          removed: isNotNull(jobs.removedAt),
          featured: eq(jobs.featured, true),
        };
        const where = and(
          options.before ? lt(jobs.id, options.before) : undefined,
          options.id ? eq(jobs.id, options.id) : undefined,
          options.status ? filters[options.status] : undefined,
          q
            ? or(
                ilike(jobs.title, contains(q)),
                ilike(salons.name, contains(q)),
                ilike(jobs.suburb, contains(q)),
              )
            : undefined,
        );
        return db
          .select({
            job: jobs,
            salon: { id: salons.id, name: salons.name, status: salons.status },
            applicants: applicantCount,
          })
          .from(jobs)
          .innerJoin(salons, eq(salons.id, jobs.salonId))
          .where(where)
          .orderBy(desc(jobs.id))
          .limit(options.limit);
      },

      async setFeatured(job: AdminJob, featured: boolean, actor: Actor): Promise<AdminJob> {
        if (job.featured === featured) return job;
        return db.transaction(async (tx) => {
          const [row] = await tx
            .update(jobs)
            .set({ featured })
            .where(eq(jobs.id, job.id))
            .returning();
          await recordAudit(tx, actor, {
            action: featured ? "job.featured" : "job.unfeatured",
            targetType: "job",
            targetId: job.id,
          });
          return row as AdminJob;
        });
      },

      /** Closes a job that breaks the rules (spam, a scam, discrimination…). */
      async takeDown(job: AdminJob, reason: string, actor: Actor): Promise<AdminJob> {
        return db.transaction(async (tx) => {
          // Closed and removed: no public page, and its salon can't publish it again.
          const [row] = await tx
            .update(jobs)
            .set({
              status: "closed",
              featured: false,
              removedAt: new Date(),
              removedReason: reason,
            })
            .where(eq(jobs.id, job.id))
            .returning();
          await recordAudit(tx, actor, {
            action: "job.taken_down",
            targetType: "job",
            targetId: job.id,
            before: { status: job.status },
            reason,
          });
          return row as AdminJob;
        });
      },

      /** Puts a job live for a fresh listing period without charging the salon. */
      async relist(job: AdminJob, actor: Actor): Promise<AdminJob> {
        const now = new Date();
        const expiresAt = new Date(now.getTime() + PRICING.listingDurationDays * DAY_MS);
        return db.transaction(async (tx) => {
          const [row] = await tx
            .update(jobs)
            .set({
              status: "published",
              paidVia: "staff",
              featured: false,
              publishedAt: now,
              expiresAt,
              // Relisting is how staff undo a take-down.
              removedAt: null,
              removedReason: null,
            })
            .where(eq(jobs.id, job.id))
            .returning();
          await recordAudit(tx, actor, {
            action: "job.relisted",
            targetType: "job",
            targetId: job.id,
            before: {
              status: job.status,
              expires_at: job.expiresAt?.toISOString() ?? null,
              removed: job.removedAt !== null,
            },
            after: { expires_at: expiresAt.toISOString() },
          });
          return row as AdminJob;
        });
      },
    },

    payments: {
      /** Newest first. */
      list(options: { limit: number; before?: string | undefined }) {
        return db
          .select({ payment: payments, salon: { id: salons.id, name: salons.name } })
          .from(payments)
          .innerJoin(salons, eq(salons.id, payments.salonId))
          .where(options.before ? lt(payments.id, options.before) : undefined)
          .orderBy(desc(payments.id))
          .limit(options.limit);
      },
    },

    // -----------------------------------------------------------------------
    // Queues: checks and claims. Deciding them is in checks.ts and claims.ts.
    // -----------------------------------------------------------------------

    checks: {
      async find(id: string): Promise<AdminCheck | null> {
        const [row] = await db.select().from(seekerChecks).where(eq(seekerChecks.id, id)).limit(1);
        return row ?? null;
      },

      /**
       * Checks staff decide (right to work, qualifications, ID photos: D-80), oldest first when waiting for staff, else newest
       * first. `double_check`: VEVO emails that approved themselves, for staff to double-check
       * (D-78).
       */
      list(options: {
        limit: number;
        before?: string | undefined;
        status: "pending" | "double_check" | "all";
        id?: string | undefined;
      }) {
        const waiting = options.status !== "all";
        return db
          .select({
            check: seekerChecks,
            user: {
              id: users.id,
              name: users.name,
              email: users.email,
              phoneNumber: users.phoneNumber,
            },
            firstName: seekerProfiles.firstName,
            lastName: seekerProfiles.lastName,
            idVerified,
          })
          .from(seekerChecks)
          .innerJoin(users, eq(users.id, seekerChecks.userId))
          .leftJoin(seekerProfiles, eq(seekerProfiles.userId, users.id))
          .where(
            and(
              reviewedByStaffSql(),
              options.status === "pending"
                ? inArray(seekerChecks.status, OPEN_CHECK_STATUSES)
                : options.status === "double_check"
                  ? awaitingDoubleCheckSql()
                  : undefined,
              options.id ? eq(seekerChecks.id, options.id) : undefined,
              options.before
                ? waiting
                  ? gt(seekerChecks.id, options.before)
                  : lt(seekerChecks.id, options.before)
                : undefined,
            ),
          )
          .orderBy(waiting ? seekerChecks.id : desc(seekerChecks.id))
          .limit(options.limit);
      },
    },

    claims: {
      async find(id: string): Promise<AdminClaim | null> {
        const [row] = await db.select().from(salonClaims).where(eq(salonClaims.id, id)).limit(1);
        return row ?? null;
      },

      /**
       * `open`: still waiting (for staff, the salon's owners, or the claimant's code). Newest first.
       */
      list(options: {
        limit: number;
        before?: string | undefined;
        status: "open" | "all";
        id?: string | undefined;
      }) {
        return db
          .select({
            claim: salonClaims,
            salon: {
              id: salons.id,
              name: salons.name,
              suburb: salons.suburb,
              state: salons.state,
              abn: salons.abn,
              email: salons.email,
              phone: salons.phone,
              hasOwner: sql<boolean>`${claimed()}`,
              slug: salons.slug,
              suburbSlug: salons.suburbSlug,
            },
            claimant: {
              id: users.id,
              name: users.name,
              email: users.email,
              phoneNumber: users.phoneNumber,
            },
          })
          .from(salonClaims)
          .innerJoin(salons, eq(salons.id, salonClaims.salonId))
          .innerJoin(users, eq(users.id, salonClaims.userId))
          .where(
            and(
              options.status === "open"
                ? inArray(salonClaims.status, ["pending_review", "pending_owners", "pending_email"])
                : undefined,
              options.before ? lt(salonClaims.id, options.before) : undefined,
              options.id ? eq(salonClaims.id, options.id) : undefined,
            ),
          )
          .orderBy(desc(salonClaims.id))
          .limit(options.limit);
      },
    },

    // Reports of salons' messages, ads and pages, and of job seekers (D-28, D-81).
    reports: {
      /** `open`: not decided yet, oldest first. `all`: every one, newest first. */
      list(options: {
        limit: number;
        before?: string | undefined;
        status: "open" | "all";
        id?: string | undefined;
      }) {
        const open = options.status === "open";
        return db
          .select({
            report: conversationReports,
            salon: {
              id: salons.id,
              name: salons.name,
              suburb: salons.suburb,
              state: salons.state,
              status: salons.status,
              slug: salons.slug,
              suburbSlug: salons.suburbSlug,
            },
            reporter: {
              id: users.id,
              name: users.name,
              email: users.email,
              phoneNumber: users.phoneNumber,
            },
            /** The ad reported, if it's about one that's still there. */
            job: { id: jobs.id, title: jobs.title },
            /** The job seeker reported, if it's about one. */
            reported: { id: reported.id, name: reported.name },
            /** Every report on the same salon, or the same job seeker, this one included. */
            reports: sql<number>`(select count(*)::int from ${conversationReports} r
              where case when ${conversationReports.about} = 'job_seeker'
                then r.seeker_id = ${conversationReports.seekerId}
                else r.salon_id = ${conversationReports.salonId} and r.about <> 'job_seeker' end)`,
          })
          .from(conversationReports)
          .leftJoin(jobs, eq(jobs.id, conversationReports.jobId))
          .leftJoin(reported, eq(reported.id, conversationReports.seekerId))
          .innerJoin(salons, eq(salons.id, conversationReports.salonId))
          .innerJoin(users, eq(users.id, conversationReports.reporterId))
          .where(
            and(
              open ? isNull(conversationReports.decidedAt) : undefined,
              options.id ? eq(conversationReports.id, options.id) : undefined,
              options.before
                ? open
                  ? gt(conversationReports.id, options.before)
                  : lt(conversationReports.id, options.before)
                : undefined,
            ),
          )
          .orderBy(open ? conversationReports.id : desc(conversationReports.id))
          .limit(options.limit);
      },

      /** Records what staff did. False if it was already decided (someone else got there first). */
      async decide(
        id: string,
        input: { outcome: ReportOutcome; note: string; staffId: string },
        actor: Actor,
      ): Promise<boolean> {
        return db.transaction(async (tx) => {
          const [row] = await tx
            .update(conversationReports)
            .set({
              outcome: input.outcome,
              staffNote: input.note.trim() || null,
              decidedBy: input.staffId,
              decidedAt: new Date(),
            })
            .where(and(eq(conversationReports.id, id), isNull(conversationReports.decidedAt)))
            .returning({
              salonId: conversationReports.salonId,
              seekerId: conversationReports.seekerId,
            });
          if (!row) return false;
          await recordAudit(tx, actor, {
            action: "report.decided",
            targetType: row.seekerId ? "user" : "salon",
            targetId: row.seekerId ?? row.salonId,
            after: { reportId: id, outcome: input.outcome, note: input.note.trim() || null },
          });
          return true;
        });
      },
    },
  };
}

export type BackOffice = ReturnType<typeof backOffice>;
