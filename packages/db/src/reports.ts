/**
 * Reports to staff, and blocking (D-28, D-81). `adReports` is anyone signed in reporting a job ad or
 * a salon's page; reports about a conversation go through its scope (`salonConversations`,
 * `seekerConversations`), which save with `saveReport`.
 */
import {
  ApiError,
  REPORTS_PER_DAY,
  type ReportAbout,
  type ReportReason,
  STAFF_ROLES,
  staffCan,
} from "@salonstaff/shared";
import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import { type Actor, type Executor, recordAudit } from "./audit";
import type { Db } from "./index";
import {
  conversationReports,
  jobs,
  type ReportedCopy,
  type ReportedMessage,
  salonBlockedSeekers,
  salons,
  seekerHiddenSalons,
  staff,
  users,
} from "./schema";
import { listedSalon, publicJob } from "./visibility";

/** What the person reporting says. */
export interface ReportInput {
  reason: ReportReason;
  note: string;
  /** Also block who they report. */
  block: boolean;
}

/** A report that was saved: whether they're now blocked, and which staff to tell. */
export interface SavedReport {
  id: string;
  blocked: boolean;
  /** Who or what was reported, for the email to staff. */
  name: string;
  reviewers: string[];
}

/** Saves a report, within the person's daily limit (`REPORTS_PER_DAY`, whatever they're about). */
export async function saveReport(
  tx: Executor,
  report: {
    reporterId: string;
    salonId: string;
    about: ReportAbout;
    conversationId?: string | null;
    jobId?: string;
    seekerId?: string;
    messages?: ReportedMessage[];
    copy?: ReportedCopy;
    blocked: boolean;
  } & Pick<ReportInput, "reason" | "note">,
  actor: Actor,
): Promise<string> {
  // One person's reports happen one at a time, so two at once can't both pass the limit.
  await tx
    .select({ id: users.id })
    .from(users)
    .where(eq(users.id, report.reporterId))
    .for("update");
  const [today] = await tx
    .select({ n: sql<number>`count(*)::int` })
    .from(conversationReports)
    .where(
      and(
        eq(conversationReports.reporterId, report.reporterId),
        sql`${conversationReports.createdAt} > now() - interval '1 day'`,
      ),
    );
  if ((today?.n ?? 0) >= REPORTS_PER_DAY) {
    throw new ApiError("rate_limited", {
      detail: `You can send ${REPORTS_PER_DAY} reports a day`,
      hint: "Try again tomorrow, or email support@salonstaff.com.au.",
    });
  }
  const [row] = await tx
    .insert(conversationReports)
    .values({ ...report, note: report.note.trim() })
    .returning({ id: conversationReports.id });
  if (!row) throw new Error("The report wasn't saved");
  const target = {
    messages: ["conversation.reported", "salon", report.salonId],
    job: ["job.reported", "job", report.jobId],
    salon: ["salon.reported", "salon", report.salonId],
    job_seeker: ["job_seeker.reported", "user", report.seekerId],
  }[report.about] as [string, string, string];
  await recordAudit(tx, actor, {
    action: target[0],
    targetType: target[1],
    targetId: target[2],
    after: {
      reportId: row.id,
      salonId: report.salonId,
      conversationId: report.conversationId ?? null,
      reason: report.reason,
      block: report.blocked,
    },
  });
  return row.id;
}

/**
 * Who is told about a new report so it's looked at within 24 hours (D-28): the email addresses of
 * active staff whose role can review reports.
 */
export async function reportReviewers(db: Db): Promise<string[]> {
  const roles = STAFF_ROLES.filter((role) => staffCan(role, "reports:review"));
  const rows = await db
    .select({ email: staff.email })
    .from(staff)
    .where(and(isNull(staff.removedAt), inArray(staff.role, roles)));
  return rows.map((r) => r.email);
}

/**
 * Someone signed in reporting a job ad or a salon's page (D-81). Only a job seeker blocks a salon,
 * so `block` does nothing for a salon's account. Null: there's no such ad or page to see.
 */
export function adReports(db: Db, reporter: { userId: string; seeker: boolean }) {
  async function save(
    about: { about: "job" | "salon"; salonId: string; jobId?: string; copy: ReportedCopy },
    name: string,
    input: ReportInput,
    actor: Actor,
  ): Promise<SavedReport> {
    const blocked = input.block && reporter.seeker;
    const id = await db.transaction(async (tx) => {
      const saved = await saveReport(
        tx,
        { ...about, reporterId: reporter.userId, reason: input.reason, note: input.note, blocked },
        actor,
      );
      if (blocked) await blockSalon(tx, reporter.userId, about.salonId, true, actor);
      return saved;
    });
    return { id, blocked, name, reviewers: await reportReviewers(db) };
  }

  const findJob = async (jobId: string) =>
    (
      await db
        .select({ job: jobs, salonName: salons.name })
        .from(jobs)
        .innerJoin(salons, eq(salons.id, jobs.salonId))
        .where(and(eq(jobs.id, jobId), publicJob()))
    )[0] ?? null;

  const findSalon = async (salonId: string) =>
    (
      await db
        .select()
        .from(salons)
        .where(and(eq(salons.id, salonId), listedSalon()))
    )[0] ?? null;

  return {
    /** For a dry run: whether there's one to report. */
    hasJob: async (jobId: string) => (await findJob(jobId)) !== null,
    hasSalon: async (salonId: string) => (await findSalon(salonId)) !== null,

    async job(jobId: string, input: ReportInput, actor: Actor): Promise<SavedReport | null> {
      const found = await findJob(jobId);
      if (!found) return null;
      const { job, salonName } = found;
      return save(
        {
          about: "job",
          salonId: job.salonId,
          jobId,
          copy: {
            title: job.title,
            text: [job.description, job.requirements].filter(Boolean).join("\n\n"),
          },
        },
        `${job.title} at ${salonName}`,
        input,
        actor,
      );
    },

    async salon(salonId: string, input: ReportInput, actor: Actor): Promise<SavedReport | null> {
      const salon = await findSalon(salonId);
      if (!salon) return null;
      return save(
        {
          about: "salon",
          salonId,
          copy: {
            title: salon.name,
            text: [salon.about, salon.website, salon.instagram, salon.tiktok]
              .filter(Boolean)
              .join("\n\n"),
          },
        },
        `${salon.name}'s page`,
        input,
        actor,
      );
    },
  };
}

// ---------- Blocking ----------

/**
 * Blocks a salon for a job seeker, or unblocks it (D-28). Blocking hides their profile from it too;
 * unblocking leaves it hidden (they can show it again from their hidden salons). False if there's
 * no such salon.
 */
export async function blockSalon(
  tx: Executor,
  userId: string,
  salonId: string,
  blocked: boolean,
  actor: Actor,
): Promise<boolean> {
  const [salon] = await tx.select({ id: salons.id }).from(salons).where(eq(salons.id, salonId));
  if (!salon) return false;
  const changed = blocked
    ? await tx
        .insert(seekerHiddenSalons)
        .values({ userId, salonId, blockedAt: new Date() })
        .onConflictDoUpdate({
          target: [seekerHiddenSalons.userId, seekerHiddenSalons.salonId],
          set: { blockedAt: new Date() },
          setWhere: isNull(seekerHiddenSalons.blockedAt),
        })
        .returning()
    : await tx
        .update(seekerHiddenSalons)
        .set({ blockedAt: null })
        .where(
          and(
            eq(seekerHiddenSalons.userId, userId),
            eq(seekerHiddenSalons.salonId, salonId),
            sql`${seekerHiddenSalons.blockedAt} is not null`,
          ),
        )
        .returning();
  if (changed.length > 0) {
    await recordAudit(tx, actor, {
      action: blocked ? "salon.blocked" : "salon.unblocked",
      targetType: "salon",
      targetId: salonId,
    });
  }
  return true;
}

/**
 * Blocks a job seeker for a salon, or unblocks them (D-81): neither can write to the other, and they
 * can't apply for its jobs. False if it was already so.
 */
export async function blockSeeker(
  tx: Executor,
  input: { salonId: string; seekerId: string; blocked: boolean; by: string },
  actor: Actor,
): Promise<boolean> {
  const { salonId, seekerId, blocked, by } = input;
  const changed = blocked
    ? await tx
        .insert(salonBlockedSeekers)
        .values({ salonId, seekerId, blockedBy: by })
        .onConflictDoNothing()
        .returning()
    : await tx
        .delete(salonBlockedSeekers)
        .where(
          and(eq(salonBlockedSeekers.salonId, salonId), eq(salonBlockedSeekers.seekerId, seekerId)),
        )
        .returning();
  if (changed.length === 0) return false;
  await recordAudit(tx, actor, {
    action: blocked ? "job_seeker.blocked" : "job_seeker.unblocked",
    targetType: "user",
    targetId: seekerId,
    after: { salonId },
  });
  return true;
}

/** Whether a salon has blocked this job seeker. */
export async function isBlockedBySalon(
  tx: Executor,
  salonId: string,
  seekerId: string,
): Promise<boolean> {
  const [row] = await tx
    .select({ salonId: salonBlockedSeekers.salonId })
    .from(salonBlockedSeekers)
    .where(
      and(eq(salonBlockedSeekers.salonId, salonId), eq(salonBlockedSeekers.seekerId, seekerId)),
    );
  return row !== undefined;
}
