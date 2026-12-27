/**
 * Conversations (D-19): one between a salon's team and a job seeker, however it started (an
 * application, or their profile), and the salon's view of everyone who applied, filtered.
 * `salonConversations` is scoped to one salon; `seekerConversations` to one job seeker.
 */
import {
  ApiError,
  type ApplicantSort,
  type ApplicationStatus,
  AWAITING_DECISION_STATUSES,
  awaitingReply,
  contactLimitReached,
  type MessageBlocker,
  messageBlockerOf,
  publicName,
  SALON_APPLICATION_STATUS_VALUES,
  type SalonAccess,
  type SalonApplicationStatus,
  salonAccessTo,
} from "@salonstaff/shared";
import {
  and,
  asc,
  count,
  desc,
  eq,
  gt,
  inArray,
  isNull,
  max,
  ne,
  type SQL,
  sql,
} from "drizzle-orm";
import { type Actor, type Executor, recordAudit } from "./audit";
import { type CheckSummary, summariesFor } from "./checks";
import {
  addMessage,
  type ConversationMessage,
  conversationFor,
  findConversation,
  lastMessageForApplication,
  messageColumns,
  messageJoins,
  messagesOf,
  roomOf,
  salonHasWritten,
  setConversationClosed,
  toMessage,
  unreadForApplication,
  unreadIn,
  visibleTo,
} from "./conversation-rows";
import type { Db } from "./index";
import { contains } from "./like";
import {
  blockSalon,
  blockSeeker,
  isBlockedBySalon,
  type ReportInput,
  reportReviewers,
  type SavedReport,
  saveReport,
} from "./reports";
import {
  type Applicant,
  CONTACT_LIMIT_DETAIL,
  type Contact,
  jobsWithCounts,
  type SalonJob,
  salonAccessOf,
  salonsFor,
  visibleOrThrow,
} from "./salon";
import {
  applications,
  auditLog,
  conversationCatchUpHides,
  conversationCatchUps,
  conversationMessages,
  conversations,
  jobs,
  type ReportedMessage,
  salonMembers,
  salons,
  seekerChecks,
  seekerHiddenSalons,
  seekerProfiles,
  users,
} from "./schema";
import type { Application, SeekerProfile } from "./seeker";
import type { Job, Salon } from "./visibility";

export type { ConversationMessage } from "./conversation-rows";
export { roomAudience, roomOf } from "./conversation-rows";

const DAY_MS = 24 * 60 * 60 * 1000;

const notFoundCatchUp = () =>
  new ApiError("not_found", {
    detail: "No catch-up with that ID in this conversation",
    hint: "It may have been deleted. Open the conversation again to see its catch-ups.",
  });

/** One of the job seeker's applications to the salon, shown at the top of their conversation. */
export interface ConversationApplication {
  id: string;
  jobId: string;
  jobTitle: string;
  status: ApplicationStatus;
  /** What they wrote when applying. */
  coverNote: string | null;
  createdAt: Date;
}

/**
 * The applications between a salon and a job seeker, newest first. The salon's side never sees
 * ones the applicant withdrew (D-27); the applicant does.
 */
async function applicationsBetween(
  tx: Executor,
  salonId: string,
  seekerId: string,
  side: "salon" | "seeker",
): Promise<ConversationApplication[]> {
  return tx
    .select({
      id: applications.id,
      jobId: jobs.id,
      jobTitle: jobs.title,
      status: applications.status,
      coverNote: applications.coverNote,
      createdAt: applications.createdAt,
    })
    .from(applications)
    .innerJoin(jobs, eq(jobs.id, applications.jobId))
    .where(
      and(
        eq(applications.seekerId, seekerId),
        eq(jobs.salonId, salonId),
        side === "salon" ? ne(applications.status, "withdrawn") : undefined,
      ),
    )
    .orderBy(desc(applications.createdAt));
}

/**
 * One of the job seeker's applications to the salon, with where its job is: what a salon's
 * message to them is about, for the email telling them of it.
 */
export interface MessageAboutApplication {
  id: string;
  status: ApplicationStatus;
  createdAt: Date;
  job: Pick<Job, "title" | "state" | "suburb" | "suburbSlug" | "slug"> & {
    /** The ad still has a page (live or closed), so the email may link to it. */
    hasPage: boolean;
  };
}

/** The applications a salon sees between it and a job seeker (none withdrawn), newest first. */
async function applicationsForNotice(
  tx: Executor,
  salonId: string,
  seekerId: string,
): Promise<MessageAboutApplication[]> {
  const rows = await tx
    .select({
      id: applications.id,
      status: applications.status,
      createdAt: applications.createdAt,
      title: jobs.title,
      state: jobs.state,
      suburb: jobs.suburb,
      suburbSlug: jobs.suburbSlug,
      slug: jobs.slug,
      jobStatus: jobs.status,
      removedAt: jobs.removedAt,
    })
    .from(applications)
    .innerJoin(jobs, eq(jobs.id, applications.jobId))
    .where(
      and(
        eq(applications.seekerId, seekerId),
        eq(jobs.salonId, salonId),
        ne(applications.status, "withdrawn"),
      ),
    )
    .orderBy(desc(applications.createdAt));
  return rows.map((r) => ({
    id: r.id,
    status: r.status,
    createdAt: r.createdAt,
    job: {
      title: r.title,
      state: r.state,
      suburb: r.suburb,
      suburbSlug: r.suburbSlug,
      slug: r.slug,
      hasPage: r.jobStatus !== "draft" && !r.removedAt,
    },
  }));
}

/** Checks an application belongs to this salon and job seeker; null for none. */
async function aboutApplication(
  tx: Executor,
  salonId: string,
  seekerId: string,
  applicationId: string | null | undefined,
  side: "salon" | "seeker",
): Promise<string | null> {
  if (!applicationId) return null;
  const mine = await applicationsBetween(tx, salonId, seekerId, side);
  if (!mine.some((a) => a.id === applicationId)) {
    throw new ApiError("validation_failed", {
      detail: "That application isn't between you",
      hint: "Leave out `applicationId`, or use one listed in the conversation's `applications`.",
      errors: [{ path: "applicationId", message: "Not an application between you" }],
    });
  }
  return applicationId;
}

/** The latest message from `from`, newest first per conversation. */
async function lastMessages(
  tx: Executor,
  ids: string[],
  reader: "salon" | "seeker",
): Promise<Map<string, ConversationMessage>> {
  if (!ids.length) return new Map();
  const rows = await tx
    .selectDistinctOn([conversationMessages.conversationId], messageColumns)
    .from(conversationMessages)
    .leftJoin(users, messageJoins.users)
    .leftJoin(seekerProfiles, messageJoins.seekerProfiles)
    .leftJoin(applications, messageJoins.applications)
    .leftJoin(jobs, messageJoins.jobs)
    .where(and(inArray(conversationMessages.conversationId, ids), visibleTo(reader)))
    .orderBy(conversationMessages.conversationId, desc(conversationMessages.createdAt));
  return new Map(rows.map((r) => [r.message.conversationId, toMessage(r)]));
}

const BLOCKED: Record<MessageBlocker, () => ApiError> = {
  salon_suspended: () =>
    new ApiError("forbidden", {
      detail: "This salon can't send or receive messages right now",
      hint: "Contact support@salonstaff.com.au if you think that's wrong.",
    }),
  wait_for_salon: () =>
    new ApiError("conflict", {
      detail: "The salon hasn't written to you yet",
      hint: "You can reply once the salon messages you. If you applied, your cover note is with them already.",
    }),
  not_taking_messages: () =>
    new ApiError("conflict", {
      detail: "This person doesn't take messages",
      hint: "Call them instead, if their profile shows a number.",
    }),
  blocked_salon: () =>
    new ApiError("conflict", {
      detail: "You blocked this salon",
      hint: "Unblock it with DELETE /v1/me/blocked-salons/{salonId} to write to them again.",
    }),
  blocked_job_seeker: () =>
    new ApiError("conflict", {
      detail: "Your salon blocked this person",
      hint: "Unblock them with DELETE /v1/employer/salons/{salonId}/blocked-candidates/{userId} to write to them again.",
    }),
  salon_not_taking: () =>
    new ApiError("conflict", {
      detail: "This salon isn't taking messages from you",
      hint: "You can still read the conversation.",
    }),
  conversation_closed: () =>
    new ApiError("conflict", {
      detail: "The salon closed this conversation",
      hint: "Apply for another of their jobs to write to them again.",
    }),
};

// ---------- The salon's side ----------

export interface ApplicantFilters {
  /** Only these salons' applicants (ones the person is on the team of, for `employerDesk`). */
  salonIds?: string[] | undefined;
  /** Only these jobs' applicants. */
  jobIds?: string[] | undefined;
  status?: SalonApplicationStatus | undefined;
  /** Only those waiting on the salon (`needsAction` in `@salonstaff/shared`). */
  needsAction?: boolean | undefined;
  /** Only those who applied in the last this many days. */
  appliedWithinDays?: number | undefined;
  /** Only applicants with messages the team hasn't read. */
  unread?: boolean | undefined;
  /** Checks that must all have passed. */
  verified?: ("identity" | "right_to_work" | "qualification")[] | undefined;
  openToWork?: boolean | undefined;
  minYears?: number | undefined;
  /** Part of their name. */
  q?: string | undefined;
  sort: ApplicantSort;
  limit: number;
}

export interface SalonApplicant extends Applicant {
  job: Pick<Job, "id" | "salonId" | "title" | "slug" | "suburbSlug" | "state" | "status">;
  salon: { id: string; name: string };
  /** Their messages the team hasn't read, in the conversation with them. */
  unread: number;
  lastMessageAt: Date | null;
}

/** Someone the salon is talking to, for its Messages page. */
export interface SalonConversationSummary {
  conversationId: string;
  salon: { id: string; name: string };
  seekerId: string;
  /** The job of their newest application to the salon; null if they haven't applied. */
  jobTitle: string | null;
  name: string;
  /** Their profile photo, while the salon may see their profile (D-13, D-31). */
  photoKey: string | null;
  lastMessage: ConversationMessage | null;
  lastMessageAt: Date;
  /** Their messages the team hasn't read. */
  unread: number;
  /** The team closed it (D-51): they can't write back until it's reopened. */
  closed: boolean;
}

export interface SalonThread {
  seekerId: string;
  name: string;
  /** Their profile photo. */
  photoKey: string | null;
  /**
   * Their profile, as the Applicants list shows it, while the salon may see it (D-13); null once
   * it can't (they withdrew, or hid it). Reading it doesn't count as a profile view (D-43).
   */
  profile: SeekerProfile | null;
  checks: CheckSummary;
  applications: ConversationApplication[];
  messages: ConversationMessage[];
  /** Catch-ups written with AI for the team (D-30), oldest first. Never the job seeker's to see. */
  catchUps: CatchUp[];
  blocker: MessageBlocker | null;
  /** The team closed it (D-51): they can't write back until it's reopened. */
  closed: boolean;
  /**
   * How the team can reach them: write, or see their mobile. Here so the inbox needn't load the
   * full profile, which counts as a profile view (D-43).
   */
  /** What the salon may do: write, see their number, or see it once we've checked it (D-62). */
  access: SalonAccess;
}

/** A catch-up of a conversation written with AI, as someone on the salon's team sees it (D-30). */
export interface CatchUp {
  id: string;
  summary: string;
  points: string[];
  /** How many messages it covers: it goes after the last of them. */
  messagesSummarised: number;
  /** Who asked for it, or null once their account is gone. */
  askedByName: string | null;
  /** Folded away by the person looking. */
  hidden: boolean;
  createdAt: Date;
}

/** The catch-ups in a conversation, oldest first, with whether `viewerId` folded each away. */
async function catchUpsOf(db: Executor, conversationId: string, viewerId: string) {
  const rows = await db
    .select({
      id: conversationCatchUps.id,
      summary: conversationCatchUps.summary,
      points: conversationCatchUps.points,
      messagesSummarised: conversationCatchUps.messagesSummarised,
      askedByName: users.name,
      hiddenBy: conversationCatchUpHides.userId,
      createdAt: conversationCatchUps.createdAt,
    })
    .from(conversationCatchUps)
    .leftJoin(users, eq(users.id, conversationCatchUps.askedBy))
    .leftJoin(
      conversationCatchUpHides,
      and(
        eq(conversationCatchUpHides.catchUpId, conversationCatchUps.id),
        eq(conversationCatchUpHides.userId, viewerId),
      ),
    )
    .where(eq(conversationCatchUps.conversationId, conversationId))
    .orderBy(asc(conversationCatchUps.createdAt));
  return rows.map(({ hiddenBy, ...row }): CatchUp => ({ ...row, hidden: hiddenBy !== null }));
}

/** Applicants to the jobs of some salons: one salon's team, or everyone a person manages. */
function applicantQueries(db: Db, salonIds: string[]) {
  /** Waiting on the salon: undecided, or with replies the team hasn't read (`needsAction`). */
  const waiting = sql`(${inArray(applications.status, [...AWAITING_DECISION_STATUSES])}
    or ${unreadForApplication("seeker")} > 0)`;

  const base = (
    filters: Omit<ApplicantFilters, "status" | "needsAction" | "sort" | "limit">,
  ): SQL[] => {
    const where: SQL[] = [
      salonIds.length ? inArray(jobs.salonId, salonIds) : sql`false`,
      isNull(users.suspendedAt),
      // Withdrawn applications are the applicant's alone (D-27).
      ne(applications.status, "withdrawn"),
    ];
    if (filters.jobIds?.length) where.push(inArray(applications.jobId, filters.jobIds));
    if (filters.appliedWithinDays !== undefined) {
      where.push(
        sql`${applications.createdAt} > now() - make_interval(days => ${filters.appliedWithinDays})`,
      );
    }
    if (filters.unread) where.push(sql`${unreadForApplication("seeker")} > 0`);
    for (const kind of filters.verified ?? []) {
      where.push(
        sql`exists (select 1 from ${seekerChecks} c where c.user_id = ${applications.seekerId}
          and c.kind = ${kind} and c.status = 'verified')`,
      );
    }
    if (filters.openToWork) where.push(eq(seekerProfiles.openToWork, true));
    if (filters.minYears !== undefined) {
      where.push(sql`coalesce(${seekerProfiles.yearsExperience}, 0) >= ${filters.minYears}`);
    }
    if (filters.q?.trim()) {
      const pattern = contains(filters.q.trim());
      where.push(
        sql`(${seekerProfiles.firstName} || ' ' || ${seekerProfiles.lastName} ilike ${pattern}
          or ${users.name} ilike ${pattern})`,
      );
    }
    return where;
  };

  const ORDER: Record<ApplicantSort, SQL[]> = {
    newest: [desc(applications.createdAt)],
    oldest: [asc(applications.createdAt)],
    experience: [
      sql`${seekerProfiles.yearsExperience} desc nulls last`,
      desc(applications.createdAt),
    ],
    message: [sql`${lastMessageForApplication} desc nulls last`, desc(applications.createdAt)],
  };

  const select = () =>
    db
      .select({
        application: applications,
        job: {
          id: jobs.id,
          salonId: jobs.salonId,
          title: jobs.title,
          slug: jobs.slug,
          suburbSlug: jobs.suburbSlug,
          state: jobs.state,
          status: jobs.status,
        },
        salon: { id: salons.id, name: salons.name },
        email: users.email,
        phoneNumber: users.phoneNumber,
        profile: seekerProfiles,
        unread: unreadForApplication("seeker"),
        lastMessageAt: lastMessageForApplication,
      })
      .from(applications)
      .innerJoin(jobs, eq(jobs.id, applications.jobId))
      .innerJoin(salons, eq(salons.id, jobs.salonId))
      .innerJoin(users, eq(users.id, applications.seekerId))
      .leftJoin(seekerProfiles, eq(seekerProfiles.userId, applications.seekerId));

  type Row = Awaited<ReturnType<ReturnType<typeof select>["where"]>>[number];

  const toApplicants = async (rows: Row[], viewed: Set<string>): Promise<SalonApplicant[]> => {
    const checks = await summariesFor(
      db,
      rows.map((r) => r.application.seekerId),
    );
    return rows.map((r) => {
      const isNew = r.application.status === "submitted";
      const contact: Contact = {
        userId: r.application.seekerId,
        email: r.email,
        phoneNumber: r.phoneNumber,
      };
      return {
        application: {
          ...r.application,
          status: isNew && viewed.has(r.application.id) ? "viewed" : r.application.status,
        } as Application,
        isNew,
        user: { id: r.application.seekerId, ...contact },
        profile: r.profile as SeekerProfile | null,
        checks: checks.get(r.application.seekerId) as CheckSummary,
        job: r.job as SalonApplicant["job"],
        salon: r.salon,
        unread: r.unread,
        lastMessageAt: r.lastMessageAt ? new Date(r.lastMessageAt) : null,
      };
    });
  };

  /** New applications become viewed when the team sees them. */
  const markViewed = async (rows: Row[], actor: Actor) => {
    const fresh = rows.filter((r) => r.application.status === "submitted");
    if (!fresh.length) return new Set<string>();
    const salonOf = new Map(fresh.map((r) => [r.application.id, r.job.salonId]));
    await db.transaction(async (tx) => {
      const changed = await tx
        .update(applications)
        .set({ status: "viewed", statusChangedAt: new Date() })
        .where(
          and(inArray(applications.id, [...salonOf.keys()]), eq(applications.status, "submitted")),
        )
        .returning({ id: applications.id });
      // One audit line per salon, as when one salon's team looks.
      const perSalon = new Map<string, number>();
      for (const { id } of changed) {
        const salon = salonOf.get(id) as string;
        perSalon.set(salon, (perSalon.get(salon) ?? 0) + 1);
      }
      for (const [targetId, count] of perSalon) {
        await recordAudit(tx, actor, {
          action: "applications.viewed",
          targetType: "salon",
          targetId,
          after: { count },
        });
      }
    });
    return new Set(salonOf.keys());
  };

  /**
   * Everyone who applied for the salons' jobs, filtered and sorted, with how many there are of each
   * status under the other filters. The new ones shown become viewed.
   */
  async function search(
    filters: ApplicantFilters,
    actor: Actor,
  ): Promise<{
    items: SalonApplicant[];
    counts: Record<SalonApplicationStatus, number>;
    total: number;
    needsAction: number;
  }> {
    const where = base(filters);
    const only: SQL[] = [
      ...(filters.status ? [eq(applications.status, filters.status)] : []),
      ...(filters.needsAction ? [waiting] : []),
    ];
    const [countRows, rows] = await Promise.all([
      db
        .select({
          status: applications.status,
          n: sql<number>`count(*)::int`,
          waiting: sql<number>`(count(*) filter (where ${waiting}))::int`,
        })
        .from(applications)
        .innerJoin(jobs, eq(jobs.id, applications.jobId))
        .innerJoin(users, eq(users.id, applications.seekerId))
        .leftJoin(seekerProfiles, eq(seekerProfiles.userId, applications.seekerId))
        .where(and(...where))
        .groupBy(applications.status),
      select()
        .where(and(...where, ...only))
        .orderBy(...ORDER[filters.sort])
        .limit(filters.limit),
    ]);
    const counts = Object.fromEntries(SALON_APPLICATION_STATUS_VALUES.map((s) => [s, 0])) as Record<
      SalonApplicationStatus,
      number
    >;
    let needsAction = 0;
    for (const row of countRows) {
      counts[row.status as SalonApplicationStatus] = row.n;
      needsAction += row.waiting;
    }
    const viewed = await markViewed(rows, actor);
    return {
      items: await toApplicants(rows, viewed),
      counts,
      total: Object.values(counts).reduce((a, b) => a + b, 0),
      needsAction,
    };
  }

  return { select, toApplicants, markViewed, search };
}

/** Conversations of some salons, latest first (the last 200), without banned people. */
async function conversationsOf(db: Db, salonIds: string[]): Promise<SalonConversationSummary[]> {
  if (!salonIds.length) return [];
  const rows = await db
    .select({
      conversation: conversations,
      salonName: salons.name,
      salonCheckedAt: salons.checkedAt,
      firstName: seekerProfiles.firstName,
      lastName: seekerProfiles.lastName,
      photoKey: seekerProfiles.photoKey,
      visibility: seekerProfiles.visibility,
      contactBy: seekerProfiles.contactBy,
      hidden: seekerHiddenSalons.salonId,
      blockedAt: seekerHiddenSalons.blockedAt,
      applied: sql<boolean>`exists (select 1 from ${applications} a join ${jobs} j on j.id = a.job_id
        where a.seeker_id = ${conversations.seekerId} and j.salon_id = ${conversations.salonId}
        and a.status <> 'withdrawn')`,
      // The job of their newest application to the salon: what the conversation is about.
      jobTitle: sql<
        string | null
      >`(select j.title from ${applications} a join ${jobs} j on j.id = a.job_id
        where a.seeker_id = ${conversations.seekerId} and j.salon_id = ${conversations.salonId}
        and a.status <> 'withdrawn' order by a.created_at desc limit 1)`,
      unread: unreadIn("seeker"),
    })
    .from(conversations)
    .innerJoin(salons, eq(salons.id, conversations.salonId))
    .innerJoin(users, eq(users.id, conversations.seekerId))
    .leftJoin(seekerProfiles, eq(seekerProfiles.userId, conversations.seekerId))
    .leftJoin(
      seekerHiddenSalons,
      and(
        eq(seekerHiddenSalons.userId, conversations.seekerId),
        eq(seekerHiddenSalons.salonId, conversations.salonId),
      ),
    )
    .where(
      and(
        inArray(conversations.salonId, salonIds),
        isNull(users.suspendedAt),
        // Not one holding only status changes nobody was told about (D-51): moving many people
        // along shouldn't fill the Messages page.
        sql`exists (select 1 from ${conversationMessages} m where m.conversation_id = ${conversations.id}
          and (m.kind <> 'status_changed' or m.seeker_sees))`,
      ),
    )
    .orderBy(desc(conversations.lastMessageAt))
    .limit(200);
  const last = await lastMessages(
    db,
    rows.map((r) => r.conversation.id),
    "salon",
  );
  return rows.map((r) => {
    // Their photo only while the salon may open their profile, like the profile itself.
    const seen = Boolean(
      r.visibility &&
        r.contactBy &&
        salonAccessTo({
          visibility: r.visibility,
          applied: r.applied,
          hiddenFromSalon: r.hidden !== null,
          blockedSalon: r.blockedAt !== null,
          // Only whether they may be seen matters here, which a block doesn't change.
          blockedBySalon: false,
          contactBy: r.contactBy,
          hasMobile: false,
          salonChecked: r.salonCheckedAt !== null,
        }).view,
    );
    const lastMessage = last.get(r.conversation.id) ?? null;
    return {
      conversationId: r.conversation.id,
      salon: { id: r.conversation.salonId, name: r.salonName },
      seekerId: r.conversation.seekerId,
      jobTitle: r.jobTitle,
      // Someone who has since hidden from the salon keeps only their first name and initial.
      name: seen
        ? `${r.firstName ?? ""} ${r.lastName ?? ""}`.trim()
        : publicName(r.firstName ?? "", r.lastName ?? ""),
      photoKey: seen ? r.photoKey : null,
      lastMessage:
        lastMessage && lastMessage.from === "seeker" && !seen
          ? { ...lastMessage, senderPhotoKey: null }
          : lastMessage,
      lastMessageAt: r.conversation.lastMessageAt,
      unread: r.unread,
      closed: r.conversation.closedAt !== null,
    };
  });
}

/** How many conversations of each salon have messages the team hasn't read. */
async function unreadBySalon(db: Db, salonIds: string[]): Promise<Map<string, number>> {
  if (!salonIds.length) return new Map();
  const rows = await db
    .select({ salonId: conversations.salonId, n: sql<number>`count(*)::int` })
    .from(conversations)
    .innerJoin(users, eq(users.id, conversations.seekerId))
    .where(
      and(
        inArray(conversations.salonId, salonIds),
        isNull(users.suspendedAt),
        sql`${unreadIn("seeker")} > 0`,
      ),
    )
    .groupBy(conversations.salonId);
  return new Map(rows.map((r) => [r.salonId, r.n]));
}

/**
 * Everything a person handles across every salon they're on the team of (D-20): jobs, applicants,
 * conversations and unread counts, in one place; with `businessId`, only that business's salons
 * (D-76). Acting on one still goes through that salon's own scope (`salonScope`,
 * `salonConversations`), after the API checks the person's role there.
 */
export async function employerDesk(db: Db, userId: string, businessId?: string) {
  const reached = await salonsFor(db).ofUser(userId);
  const mine = businessId ? reached.filter((m) => m.salon.businessId === businessId) : reached;
  const salonIds = mine.map((m) => m.salon.id);
  /** Salons of theirs: all of them, or those of the IDs given (none for any other ID). */
  const only = (wanted: string[] | undefined) =>
    wanted?.length ? salonIds.filter((id) => wanted.includes(id)) : salonIds;
  const activeIds = new Set(mine.filter((m) => m.salon.status === "active").map((m) => m.salon.id));
  const active = (ids: string[]) => ids.filter((id) => activeIds.has(id));
  return {
    salons: mine,
    async jobs(salonIds?: string[]): Promise<SalonJob[]> {
      const ids = only(salonIds);
      return ids.length ? jobsWithCounts(db, inArray(jobs.salonId, ids)) : [];
    },
    // A suspended salon's team sees none of its applicants or conversations (as on its own pages).
    search: (filters: ApplicantFilters, actor: Actor) =>
      applicantQueries(db, active(only(filters.salonIds))).search(filters, actor),
    conversations: (salonIds?: string[]) => conversationsOf(db, active(only(salonIds))),
    unreadBySalon: () => unreadBySalon(db, salonIds),
  };
}

/**
 * The number on the app's icon: the account's unread messages. For a job seeker's account, from
 * salons; for a salon's, each of its salons' conversations with a message the team hasn't read
 * (D-20). An account is only one kind (D-61), so one of the two is always nothing.
 */
export async function unreadOnAppIcon(db: Db, userId: string): Promise<number> {
  const [seeker, desk] = await Promise.all([
    seekerConversations(db, userId).unreadCount(),
    employerDesk(db, userId),
  ]);
  let total = seeker;
  for (const n of (await desk.unreadBySalon()).values()) total += n;
  return total;
}

export function salonConversations(db: Db, salonId: string) {
  const { select, toApplicants, markViewed, search } = applicantQueries(db, [salonId]);

  async function salonRow(tx: Executor = db): Promise<Salon> {
    const [row] = await tx.select().from(salons).where(eq(salons.id, salonId));
    if (!row) throw new ApiError("not_found", { detail: "No such salon", hint: "Check the ID." });
    return row as Salon;
  }

  async function applicantRow(applicationId: string) {
    const [row] = await select().where(
      and(
        eq(applications.id, applicationId),
        eq(jobs.salonId, salonId),
        isNull(users.suspendedAt),
        // A withdrawn application is the applicant's alone (D-27).
        ne(applications.status, "withdrawn"),
      ),
    );
    if (!row) {
      throw new ApiError("not_found", {
        detail: "No application to your salon with that ID",
        hint: "List your applicants with GET /v1/employer/salons/{salonId}/applicants and use an `id` from there.",
      });
    }
    return row;
  }

  /**
   * Who a conversation is with. Someone the salon may no longer see (they withdrew, or hid their
   * profile since) still has the conversation: the team can read it and close it (D-51), under
   * their first name and initial, but can't write or see their profile.
   */
  async function threadPerson(seekerId: string, hasConversation: boolean) {
    const found = await salonAccessOf(db, salonId, seekerId);
    if (found?.access.view || !found || !hasConversation) return personOf(seekerId);
    const [profile] = await db
      .select({ firstName: seekerProfiles.firstName, lastName: seekerProfiles.lastName })
      .from(seekerProfiles)
      .where(eq(seekerProfiles.userId, seekerId));
    return {
      ...found,
      access: { ...found.access, message: false, phone: false },
      photoKey: null,
      firstName: profile?.firstName ?? "",
      name: publicName(profile?.firstName ?? "", profile?.lastName ?? ""),
    };
  }

  /** Someone the salon may see (D-13), with their name; not found otherwise. */
  async function personOf(seekerId: string, tx: Executor = db) {
    const found = visibleOrThrow(await salonAccessOf(tx, salonId, seekerId));
    const [profile] = await tx
      .select({
        firstName: seekerProfiles.firstName,
        lastName: seekerProfiles.lastName,
        photoKey: seekerProfiles.photoKey,
      })
      .from(seekerProfiles)
      .where(eq(seekerProfiles.userId, seekerId));
    return {
      ...found,
      photoKey: profile?.photoKey ?? null,
      firstName: profile?.firstName ?? "",
      name: profile ? `${profile.firstName} ${profile.lastName}`.trim() : "",
    };
  }

  /**
   * Whether someone on the team may write to this person now (D-19): who they are, the salon's
   * standing, what it's about and the cold limits. Shared by a message and its dry run (B-7).
   */
  async function sendChecks(
    tx: Executor,
    seekerId: string,
    input: { senderId: string; applicationId?: string | null | undefined },
    lock: boolean,
  ) {
    // One salon's messages happen one at a time, so two at once can't both pass the limits.
    const row = tx.select().from(salons).where(eq(salons.id, salonId));
    const [locked] = lock ? await row.for("update") : await row;
    const salon = locked as Salon;
    const person = await personOf(seekerId, tx);
    const blocker = messageBlockerOf({
      side: "salon",
      salonActive: salon?.status === "active",
      salonHasWritten: true,
      takesMessages: person.access.message,
      blockedSeeker: person.access.blocked,
    });
    if (blocker) throw BLOCKED[blocker]();
    const applicationId = await aboutApplication(
      tx,
      salonId,
      seekerId,
      input.applicationId,
      "salon",
    );
    const existing = await findConversation(tx, salonId, seekerId);
    const replied = existing
      ? Boolean(
          (
            await tx
              .select({ id: conversationMessages.id })
              .from(conversationMessages)
              .where(
                and(
                  eq(conversationMessages.conversationId, existing.id),
                  eq(conversationMessages.from, "seeker"),
                  // A note (their withdrawal) isn't a reply.
                  eq(conversationMessages.kind, "text"),
                ),
              )
              .limit(1)
          )[0],
        )
      : false;
    const cold = !person.applied && !replied;
    if (cold) {
      const dayAgo = new Date(Date.now() - DAY_MS);
      const [today] = await tx
        .select({
          people: sql<number>`count(distinct ${conversationMessages.conversationId})::int`,
          person: sql<number>`count(*) filter (where ${conversations.seekerId} = ${seekerId})::int`,
        })
        .from(conversationMessages)
        .innerJoin(conversations, eq(conversations.id, conversationMessages.conversationId))
        .where(
          and(
            eq(conversations.salonId, salonId),
            eq(conversationMessages.from, "salon"),
            eq(conversationMessages.kind, "text"),
            sql`${conversationMessages.createdAt} > ${dayAgo}`,
            // Still cold: they haven't applied here or replied.
            sql`not exists (select 1 from ${conversationMessages} r
              where r.conversation_id = ${conversations.id} and r."from" = 'seeker' and r.kind = 'text')`,
            sql`not exists (select 1 from ${applications} a join ${jobs} j on j.id = a.job_id
              where a.seeker_id = ${conversations.seekerId} and j.salon_id = ${salonId}
              and a.status <> 'withdrawn')`,
          ),
        );
      // The same person's cold messages from every salon they're on.
      const [mine] = await tx
        .select({
          people: sql<number>`count(distinct ${conversationMessages.conversationId})::int`,
        })
        .from(conversationMessages)
        .innerJoin(conversations, eq(conversations.id, conversationMessages.conversationId))
        .where(
          and(
            eq(conversationMessages.senderId, input.senderId),
            eq(conversationMessages.from, "salon"),
            eq(conversationMessages.kind, "text"),
            sql`${conversationMessages.createdAt} > ${dayAgo}`,
            sql`not exists (select 1 from ${conversationMessages} r
              where r.conversation_id = ${conversations.id} and r."from" = 'seeker' and r.kind = 'text')`,
            sql`not exists (select 1 from ${applications} a join ${jobs} j on j.id = a.job_id
              where a.seeker_id = ${conversations.seekerId} and j.salon_id = ${conversations.salonId}
              and a.status <> 'withdrawn')`,
          ),
        );
      const limit = contactLimitReached({
        kind: "message",
        cold,
        salonColdToday: today?.people ?? 0,
        personToday: today?.person ?? 0,
        senderColdToday: mine?.people ?? 0,
      });
      if (limit) {
        throw new ApiError("rate_limited", {
          detail: CONTACT_LIMIT_DETAIL[limit],
          hint: "Try again tomorrow, or once they reply.",
        });
      }
    }
    return { salon, person, applicationId, existing, cold };
  }

  /** A catch-up in the salon's conversation with someone it may still see; not found otherwise. */
  async function findCatchUp(seekerId: string, catchUpId: string, viewerId: string) {
    await personOf(seekerId);
    const found = await findConversation(db, salonId, seekerId);
    const match = found
      ? (await catchUpsOf(db, found.id, viewerId)).find((c) => c.id === catchUpId)
      : undefined;
    if (!found || !match) throw notFoundCatchUp();
    return match;
  }

  return {
    /** Everyone who applied for the salon's jobs (see `applicantQueries`). */
    search,

    /** The salon's conversations, latest first (the last 200), without banned people. */
    list: () => conversationsOf(db, [salonId]),

    /**
     * The conversation with someone the salon may see (it may have no messages yet). Opening it
     * marks their messages read.
     */
    async thread(seekerId: string, viewerId: string): Promise<SalonThread> {
      const [salon, found, applied] = await Promise.all([
        salonRow(),
        findConversation(db, salonId, seekerId),
        applicationsBetween(db, salonId, seekerId, "salon"),
      ]);
      const person = await threadPerson(seekerId, found !== null);
      const [[profile], checks] = await Promise.all([
        person.access.view
          ? db.select().from(seekerProfiles).where(eq(seekerProfiles.userId, seekerId))
          : Promise.resolve([]),
        summariesFor(db, [seekerId]),
      ]);
      if (found) {
        await db
          .update(conversations)
          .set({ salonReadAt: new Date() })
          .where(eq(conversations.id, found.id));
      }
      const [messages, catchUps] = found
        ? await Promise.all([messagesOf(db, found.id, "salon"), catchUpsOf(db, found.id, viewerId)])
        : [[], []];
      return {
        seekerId,
        name: person.name,
        photoKey: person.photoKey,
        profile: (profile as SeekerProfile | undefined) ?? null,
        checks: checks.get(seekerId) as CheckSummary,
        applications: applied,
        messages,
        catchUps,
        closed: found?.closedAt != null,
        blocker: messageBlockerOf({
          side: "salon",
          salonActive: salon.status === "active",
          salonHasWritten: true,
          takesMessages: person.access.message,
          blockedSeeker: person.access.blocked,
        }),
        access: person.access,
      };
    },

    /**
     * What a catch-up written with AI is made from: the salon's name, the person's first name,
     * their applications to the salon and every message. Unlike `thread`, it marks nothing read.
     */
    async forSummary(seekerId: string) {
      const person = await personOf(seekerId);
      const [salon, found, applied] = await Promise.all([
        salonRow(),
        findConversation(db, salonId, seekerId),
        applicationsBetween(db, salonId, seekerId, "salon"),
      ]);
      const [covered] = found
        ? await db
            .select({ n: max(conversationCatchUps.messagesSummarised) })
            .from(conversationCatchUps)
            .where(eq(conversationCatchUps.conversationId, found.id))
        : [];
      return {
        salonName: salon.name,
        firstName: person.firstName,
        conversationId: found?.id ?? null,
        applications: applied,
        messages: found ? await messagesOf(db, found.id, "salon") : [],
        /** How many messages the newest catch-up covers; 0 for none yet. */
        lastCovered: covered?.n ?? 0,
      };
    },

    /** Catch-ups someone has had written with AI in the last 24 hours, at any of their salons. */
    async summariesToday(userId: string): Promise<number> {
      const [row] = await db
        .select({ n: count() })
        .from(auditLog)
        .where(
          and(
            eq(auditLog.actorId, userId),
            eq(auditLog.action, "conversation.summarised"),
            gt(auditLog.occurredAt, new Date(Date.now() - 24 * 60 * 60_000)),
          ),
        );
      return row?.n ?? 0;
    },

    /**
     * Catch-ups the salon's team has had written in the last 24 hours, together. Counted from the
     * audit log, so deleting one doesn't give it back.
     */
    async salonSummariesToday(): Promise<number> {
      const [row] = await db
        .select({ n: count() })
        .from(auditLog)
        .where(
          and(
            eq(auditLog.action, "conversation.summarised"),
            gt(auditLog.occurredAt, new Date(Date.now() - 24 * 60 * 60_000)),
            sql`${auditLog.targetId} in (select c.id::text from ${conversations} c
              where c.salon_id = ${salonId})`,
          ),
        );
      return row?.n ?? 0;
    },

    /**
     * Keeps a catch-up AI wrote of a conversation, for the whole team (D-30). Its audit entry
     * counts towards the asker's day's limit.
     */
    async saveCatchUp(
      actor: Actor,
      input: {
        conversationId: string;
        seekerId: string;
        askedBy: string;
        summary: string;
        points: string[];
        messagesSummarised: number;
        model: string;
      },
    ): Promise<CatchUp> {
      return db.transaction(async (tx) => {
        const [row] = await tx
          .insert(conversationCatchUps)
          .values({
            conversationId: input.conversationId,
            askedBy: input.askedBy,
            summary: input.summary,
            points: input.points,
            messagesSummarised: input.messagesSummarised,
            model: input.model,
          })
          .returning();
        if (!row) throw new Error("Catch-up not saved");
        await recordAudit(tx, actor, {
          action: "conversation.summarised",
          targetType: "conversation",
          targetId: input.conversationId,
          after: { salonId, seekerId: input.seekerId, model: input.model, catchUpId: row.id },
        });
        const [asker] = await tx
          .select({ name: users.name })
          .from(users)
          .where(eq(users.id, input.askedBy));
        return {
          id: row.id,
          summary: row.summary,
          points: row.points,
          messagesSummarised: row.messagesSummarised,
          askedByName: asker?.name ?? null,
          hidden: false,
          createdAt: row.createdAt,
        };
      });
    },

    catchUp: findCatchUp,

    /** Folds a catch-up away for one person on the team, or opens it again. */
    async setCatchUpHidden(
      seekerId: string,
      catchUpId: string,
      hidden: boolean,
      userId: string,
      actor: Actor,
    ): Promise<CatchUp> {
      const found = await findCatchUp(seekerId, catchUpId, userId);
      if (found.hidden === hidden) return found;
      await db.transaction(async (tx) => {
        if (hidden) {
          await tx
            .insert(conversationCatchUpHides)
            .values({ catchUpId, userId })
            .onConflictDoNothing();
        } else {
          await tx
            .delete(conversationCatchUpHides)
            .where(
              and(
                eq(conversationCatchUpHides.catchUpId, catchUpId),
                eq(conversationCatchUpHides.userId, userId),
              ),
            );
        }
        await recordAudit(tx, actor, {
          action: hidden ? "conversation.catch_up_hidden" : "conversation.catch_up_shown",
          targetType: "conversation_catch_up",
          targetId: catchUpId,
          after: { salonId, hidden },
        });
      });
      return { ...found, hidden };
    },

    /** Deletes a catch-up for the whole team. */
    async deleteCatchUp(seekerId: string, catchUpId: string, userId: string, actor: Actor) {
      await findCatchUp(seekerId, catchUpId, userId);
      await db.transaction(async (tx) => {
        await tx.delete(conversationCatchUps).where(eq(conversationCatchUps.id, catchUpId));
        await recordAudit(tx, actor, {
          action: "conversation.catch_up_deleted",
          targetType: "conversation_catch_up",
          targetId: catchUpId,
          after: { salonId, seekerId },
        });
      });
    },

    /**
     * One application, with how many of the applicant's messages the team hasn't read (the
     * conversation itself is on the Messages page, D-19). Opening it marks a new one viewed.
     */
    async application(applicationId: string, actor: Actor): Promise<SalonApplicant> {
      const row = await applicantRow(applicationId);
      const viewed = await markViewed([row], actor);
      const [applicant] = await toApplicants([row], viewed);
      return applicant as SalonApplicant;
    },

    /**
     * A message from someone on the team: about an application, or to someone found by their
     * profile, within the cold limits (D-19). Returns it, with who to tell.
     */
    async send(
      seekerId: string,
      input: { senderId: string; body: string; applicationId?: string | null | undefined },
      actor: Actor,
    ): Promise<{
      message: ConversationMessage;
      /** The note saying it was reopened, if it was closed. */
      reopened: ConversationMessage | null;
      conversationId: string;
      contact: Contact;
      firstName: string;
      salon: Salon;
      room: string;
      /** Their applications to the salon, newest first, for the email telling them (D-19). */
      applications: MessageAboutApplication[];
    }> {
      return db.transaction(async (tx) => {
        const { salon, person, applicationId, existing, cold } = await sendChecks(
          tx,
          seekerId,
          input,
          true,
        );
        const conversationId = existing?.id ?? (await conversationFor(tx, salonId, seekerId));
        // Writing to them reopens a closed conversation (D-51).
        const reopened = existing?.closedAt
          ? await setConversationClosed(tx, {
              conversationId,
              closed: false,
              from: "salon",
              by: input.senderId,
            })
          : null;
        if (reopened) {
          await recordAudit(tx, actor, {
            action: "conversation.reopened",
            targetType: "conversation",
            targetId: conversationId,
            after: { salonId, seekerId, by: "message" },
          });
        }
        const message = await addMessage(tx, {
          conversationId,
          from: "salon",
          senderId: input.senderId,
          body: input.body,
          applicationId,
        });
        await recordAudit(tx, actor, {
          action: "conversation.message_sent",
          targetType: "conversation",
          targetId: conversationId,
          after: { from: "salon", messageId: message.id, salonId, seekerId, cold },
        });
        return {
          message,
          reopened,
          conversationId,
          contact: person.contact,
          firstName: person.firstName,
          salon,
          room: roomOf(salonId, seekerId),
          applications: await applicationsForNotice(tx, salonId, seekerId),
        };
      });
    },

    /** A dry run of `send`: every check it makes, without writing (or locking) anything. */
    async checkSend(
      seekerId: string,
      input: { senderId: string; applicationId?: string | null | undefined },
    ): Promise<{ cold: boolean }> {
      const { cold } = await sendChecks(db, seekerId, input, false);
      return { cold };
    },

    /**
     * Checks the salon may see this person, for the live conversation (D-18). Returns its room and
     * the name the job seeker sees while someone on the team is typing.
     */
    async live(seekerId: string): Promise<{ room: string; name: string }> {
      await personOf(seekerId);
      return { room: roomOf(salonId, seekerId), name: (await salonRow()).name };
    },

    /** The room for an application's conversation (D-18). */
    async applicationRoom(applicationId: string): Promise<string> {
      const row = await applicantRow(applicationId);
      return roomOf(salonId, row.application.seekerId);
    },

    /**
     * Blocks someone the salon talks to or may see, or unblocks them (D-81). Allowed for someone who
     * has since hidden from it, as closing the conversation is.
     */
    async block(seekerId: string, blocked: boolean, by: string, actor: Actor): Promise<void> {
      await threadPerson(seekerId, (await findConversation(db, salonId, seekerId)) !== null);
      await db.transaction((tx) => blockSeeker(tx, { salonId, seekerId, blocked, by }, actor));
    },

    /** For a dry run of `block` and `report`: this is someone the salon can do that to. */
    async checkPerson(seekerId: string): Promise<{ blocked: boolean }> {
      const found = await findConversation(db, salonId, seekerId);
      return { blocked: (await threadPerson(seekerId, found !== null)).access.blocked };
    },

    /**
     * Reports a job seeker to staff (D-81), with a copy of the conversation's last messages and of
     * their profile's words (while the salon may see it), and blocks them too if asked.
     */
    async report(
      seekerId: string,
      input: ReportInput,
      reporterId: string,
      actor: Actor,
    ): Promise<SavedReport> {
      const found = await findConversation(db, salonId, seekerId);
      const person = await threadPerson(seekerId, found !== null);
      const [profile] = person.access.view
        ? await db
            .select({ headline: seekerProfiles.headline, about: seekerProfiles.about })
            .from(seekerProfiles)
            .where(eq(seekerProfiles.userId, seekerId))
        : [];
      const blocked = input.block || person.access.blocked;
      const id = await db.transaction(async (tx) => {
        const saved = await saveReport(
          tx,
          {
            reporterId,
            salonId,
            about: "job_seeker",
            seekerId,
            conversationId: found?.id ?? null,
            messages: found ? await reportedMessages(tx, found.id, "salon") : [],
            copy: {
              title: person.name,
              text: [profile?.headline, profile?.about].filter(Boolean).join("\n\n"),
            },
            reason: input.reason,
            note: input.note,
            blocked,
          },
          actor,
        );
        if (input.block)
          await blockSeeker(tx, { salonId, seekerId, blocked: true, by: reporterId }, actor);
        return saved;
      });
      return { id, blocked, name: person.name, reviewers: await reportReviewers(db) };
    },

    /** Conversations with messages the team hasn't read. */
    async unreadCount(): Promise<number> {
      return (await unreadBySalon(db, [salonId])).get(salonId) ?? 0;
    },
  };
}

// ---------- The job seeker's side ----------

export interface SeekerConversationSummary {
  conversationId: string;
  salon: Salon;
  lastMessage: ConversationMessage | null;
  lastMessageAt: Date;
  /** The salon's messages they haven't read. */
  unread: number;
  /** They hid their profile from this salon (D-13). */
  hidden: boolean;
  /** They blocked this salon (D-28): it can't message them, and they can't write to it. */
  blocked: boolean;
  /** The salon wrote last and they can reply (`awaitingReply`, D-50). */
  awaitingReply: boolean;
  /** The salon closed it (D-51): they can't write until it's reopened. */
  closed: boolean;
}

/** Whether the salon has blocked the job seeker (D-81), in the current row of `conversations`. */
export const blockedBySalonSql = sql<boolean>`exists (select 1 from salon_blocked_seekers b
  where b.salon_id = ${conversations.salonId} and b.seeker_id = ${conversations.seekerId})`;

/**
 * Who sent the newest text message in the current row of `conversations`: "salon", "seeker", or
 * null with none. Number looks are left out: they aren't something to answer (D-50).
 */
export const lastTextFromSql = sql<"salon" | "seeker" | null>`(
  select ${conversationMessages.from} from ${conversationMessages}
  where ${conversationMessages.conversationId} = ${conversations.id}
    and ${conversationMessages.kind} = 'text'
  order by ${conversationMessages.createdAt} desc, ${conversationMessages.id} desc
  limit 1
)`;

export interface SeekerThread extends SeekerConversationSummary {
  applications: ConversationApplication[];
  messages: ConversationMessage[];
  blocker: MessageBlocker | null;
}

export interface SeekerApplication {
  application: Application;
  job: Job;
  salon: Salon;
  /** Their conversation with the salon, once the salon has written or looked at their number. */
  conversationId: string | null;
  /** The salon's messages they haven't read there. */
  unread: number;
}

export function seekerConversations(db: Db, userId: string) {
  const summaries = async (where: SQL): Promise<SeekerConversationSummary[]> => {
    const rows = await db
      .select({
        conversation: conversations,
        salon: salons,
        unread: unreadIn("salon"),
        hidden: seekerHiddenSalons.salonId,
        blockedAt: seekerHiddenSalons.blockedAt,
        blockedBySalon: blockedBySalonSql,
        lastTextFrom: lastTextFromSql,
      })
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
          // One holding only the team's own notes isn't theirs to see yet (D-51).
          sql`exists (select 1 from ${conversationMessages} m
            where m.conversation_id = ${conversations.id} and m.seeker_sees)`,
          where,
        ),
      )
      .orderBy(desc(conversations.lastMessageAt))
      .limit(200);
    const last = await lastMessages(
      db,
      rows.map((r) => r.conversation.id),
      "seeker",
    );
    return rows.map((r) => ({
      conversationId: r.conversation.id,
      salon: r.salon as Salon,
      lastMessage: last.get(r.conversation.id) ?? null,
      lastMessageAt: r.conversation.lastMessageAt,
      unread: r.unread,
      hidden: r.hidden !== null,
      blocked: r.blockedAt !== null,
      closed: r.conversation.closedAt !== null,
      awaitingReply: awaitingReply({
        lastTextFrom: r.lastTextFrom,
        salonActive: r.salon.status === "active",
        blocked: r.blockedAt !== null || r.blockedBySalon,
        closed: r.conversation.closedAt !== null,
      }),
    }));
  };

  async function own(conversationId: string): Promise<SeekerConversationSummary> {
    const [row] = await summaries(eq(conversations.id, conversationId));
    if (!row) {
      throw new ApiError("not_found", {
        detail: "You have no conversation with that ID",
        hint: "List your conversations with GET /v1/me/conversations and use an `id` from there.",
      });
    }
    return row;
  }

  const blockerFor = async (tx: Executor, row: SeekerConversationSummary) =>
    messageBlockerOf({
      side: "seeker",
      blockedSeeker: await isBlockedBySalon(tx, row.salon.id, userId),
      salonActive: row.salon.status === "active",
      salonHasWritten: await salonHasWritten(tx, row.conversationId),
      blockedSalon: row.blocked,
      closed: row.closed,
    });

  const markRead = (conversationId: string) =>
    db
      .update(conversations)
      .set({ seekerReadAt: new Date() })
      .where(eq(conversations.id, conversationId));

  return {
    /** Their conversations with salons, latest first. */
    list: () => summaries(sql`true`),

    /** One conversation's summary, without opening it (nothing is marked read). */
    summary: own,

    /** One conversation. Opening it marks the salon's messages read. */
    async thread(conversationId: string): Promise<SeekerThread> {
      const row = await own(conversationId);
      await markRead(conversationId);
      const [messages, applied, blockedSeeker] = await Promise.all([
        messagesOf(db, conversationId, "seeker"),
        applicationsBetween(db, row.salon.id, userId, "seeker"),
        isBlockedBySalon(db, row.salon.id, userId),
      ]);
      // The messages are all here: no separate query for whether the salon has written.
      const blocker = messageBlockerOf({
        side: "seeker",
        salonActive: row.salon.status === "active",
        salonHasWritten: messages.some((m) => m.from === "salon" && m.kind === "text"),
        blockedSalon: row.blocked,
        blockedSeeker,
        closed: row.closed,
      });
      return { ...row, unread: 0, applications: applied, messages, blocker };
    },

    /** One of their applications, and their conversation with that salon (unread, not opened). */
    async application(applicationId: string): Promise<SeekerApplication> {
      const [row] = await db
        .select({ application: applications, job: jobs, salon: salons })
        .from(applications)
        .innerJoin(jobs, eq(jobs.id, applications.jobId))
        .innerJoin(salons, eq(salons.id, jobs.salonId))
        .where(and(eq(applications.id, applicationId), eq(applications.seekerId, userId)));
      if (!row) {
        throw new ApiError("not_found", {
          detail: "You have no application with that ID",
          hint: "List your applications with GET /v1/me/applications and use an `id` from there.",
        });
      }
      const [found] = await summaries(eq(conversations.salonId, row.salon.id));
      return {
        application: row.application as Application,
        job: row.job as Job,
        salon: row.salon as Salon,
        conversationId: found?.conversationId ?? null,
        unread: found?.unread ?? 0,
      };
    },

    /**
     * Their reply, once the salon has written. It's about the application given, or else the one
     * the salon last wrote about. Returns it, with who on the team to tell.
     */
    /** A dry run of `send`: the conversation is theirs, open to them, and what it's about is. */
    async checkSend(conversationId: string, applicationId?: string | null | undefined) {
      const row = await own(conversationId);
      const blocker = await blockerFor(db, row);
      if (blocker) throw BLOCKED[blocker]();
      await aboutApplication(db, row.salon.id, userId, applicationId, "seeker");
    },

    async send(
      conversationId: string,
      input: { body: string; applicationId?: string | null | undefined },
      actor: Actor,
    ): Promise<{
      message: ConversationMessage;
      salon: Salon;
      senderName: string;
      team: Contact[];
      room: string;
    }> {
      const row = await own(conversationId);
      return db.transaction(async (tx) => {
        await tx
          .select({ id: conversations.id })
          .from(conversations)
          .where(eq(conversations.id, conversationId))
          .for("update");
        const blocker = await blockerFor(tx, row);
        if (blocker) throw BLOCKED[blocker]();
        let applicationId = await aboutApplication(
          tx,
          row.salon.id,
          userId,
          input.applicationId,
          "seeker",
        );
        if (!applicationId) {
          const [latest] = await tx
            .select({ applicationId: conversationMessages.applicationId })
            .from(conversationMessages)
            .where(
              and(
                eq(conversationMessages.conversationId, conversationId),
                eq(conversationMessages.from, "salon"),
                eq(conversationMessages.kind, "text"),
              ),
            )
            .orderBy(desc(conversationMessages.createdAt))
            .limit(1);
          applicationId = latest?.applicationId ?? null;
        }
        const message = await addMessage(tx, {
          conversationId,
          from: "seeker",
          senderId: userId,
          body: input.body,
          applicationId,
        });
        await recordAudit(tx, actor, {
          action: "conversation.message_sent",
          targetType: "conversation",
          targetId: conversationId,
          after: { from: "seeker", messageId: message.id, salonId: row.salon.id },
        });
        const [profile] = await tx
          .select({ firstName: seekerProfiles.firstName, lastName: seekerProfiles.lastName })
          .from(seekerProfiles)
          .where(eq(seekerProfiles.userId, userId));
        const name = profile ? `${profile.firstName} ${profile.lastName}`.trim() : "";
        return {
          message,
          salon: row.salon,
          senderName: name || "A job seeker",
          team: await teamToTell(tx, row.salon.id, conversationId, applicationId),
          room: roomOf(row.salon.id, userId),
        };
      });
    },

    /**
     * Checks the conversation is theirs, for it live (D-18). Returns its room and the name the
     * salon's team sees while they're typing.
     */
    async live(conversationId: string): Promise<{ room: string; name: string }> {
      const row = await own(conversationId);
      const [profile] = await db
        .select({ firstName: seekerProfiles.firstName })
        .from(seekerProfiles)
        .where(eq(seekerProfiles.userId, userId));
      return { room: roomOf(row.salon.id, userId), name: profile?.firstName || "The job seeker" };
    },

    /** The salon messages they haven't read, across all their conversations. */
    async unreadCount(): Promise<number> {
      const [row] = await db
        .select({ n: sql<number>`coalesce(sum(${unreadIn("salon")}), 0)::int` })
        .from(conversations)
        .where(eq(conversations.seekerId, userId));
      return row?.n ?? 0;
    },

    /**
     * Reports the salon's messages to staff (D-28), with a copy of the conversation's last
     * messages, and blocks the salon too if they asked. At most `REPORTS_PER_DAY` a day.
     */
    async report(conversationId: string, input: ReportInput, actor: Actor): Promise<SavedReport> {
      const row = await own(conversationId);
      const blocked = input.block || row.blocked;
      const id = await db.transaction(async (tx) => {
        const saved = await saveReport(
          tx,
          {
            reporterId: userId,
            salonId: row.salon.id,
            about: "messages",
            conversationId,
            messages: await reportedMessages(tx, conversationId, "seeker"),
            reason: input.reason,
            note: input.note,
            blocked,
          },
          actor,
        );
        if (input.block) await blockSalon(tx, userId, row.salon.id, true, actor);
        return saved;
      });
      return { id, blocked, name: row.salon.name, reviewers: await reportReviewers(db) };
    },
  };
}

/** How many of a conversation's last messages a report keeps (D-28). */
const REPORTED_MESSAGES = 20;

/** A conversation's last messages, as a report keeps them: as that side sees them. */
async function reportedMessages(
  tx: Executor,
  conversationId: string,
  side: "salon" | "seeker",
): Promise<ReportedMessage[]> {
  return (await messagesOf(tx, conversationId, side)).slice(-REPORTED_MESSAGES).map((m) => ({
    from: m.from,
    senderName: m.senderName ?? "",
    body: m.kind === "number_viewed" ? "(looked at their number)" : m.body,
    createdAt: m.createdAt.toISOString(),
  }));
}

/**
 * Who on the team hears about a job seeker's reply: the people the job names, when it's about an
 * application; otherwise those on the team who've written in the conversation; and failing those,
 * everyone. Only people still on the team, and not banned.
 */
async function teamToTell(
  tx: Executor,
  salonId: string,
  conversationId: string,
  applicationId: string | null,
): Promise<Contact[]> {
  const members = (ids: string[] | null) =>
    tx
      .select({ userId: users.id, email: users.email, phoneNumber: users.phoneNumber })
      .from(salonMembers)
      .innerJoin(users, eq(users.id, salonMembers.userId))
      .where(
        and(
          eq(salonMembers.salonId, salonId),
          isNull(users.suspendedAt),
          ids ? inArray(salonMembers.userId, ids) : undefined,
        ),
      );
  if (applicationId) {
    const [job] = await tx
      .select({ notifyUserIds: jobs.notifyUserIds })
      .from(applications)
      .innerJoin(jobs, eq(jobs.id, applications.jobId))
      .where(eq(applications.id, applicationId));
    // The job's choice: null is everyone, an empty list nobody.
    const chosen = job?.notifyUserIds ?? null;
    if (chosen && chosen.length === 0) return [];
    return members(chosen);
  }
  const writers = await tx
    .selectDistinct({ id: conversationMessages.senderId })
    .from(conversationMessages)
    .where(
      and(
        eq(conversationMessages.conversationId, conversationId),
        eq(conversationMessages.from, "salon"),
      ),
    );
  const ids = writers.map((w) => w.id).filter((id): id is string => id !== null);
  const still = ids.length ? await members(ids) : [];
  return still.length ? still : members(null);
}

/** Unread salon messages per application (in the conversation with its salon), for job seekers. */
export const seekerUnreadSql = unreadForApplication("salon");
