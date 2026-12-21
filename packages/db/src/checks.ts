/**
 * Job seekers' verification checks: identity (photos staff look at, D-80; or Vericheck, or a mock
 * locally), right to work and qualifications (reviewed by staff). A visa's right to work is a My
 * VEVO check (D-08): it waits (`requires_input`) for the visa holder's email from VEVO, then for
 * staff (`pending`).
 *
 * The data rule (D-03): once a check is decided only its verification ID (`SSV-…`), outcome, date
 * and a minimal result are kept. Certificates, VEVO emails and ID photos are deleted on decision,
 * or after 30 days if nobody decides. One exception (D-78): a VEVO email whose PDF passes everything
 * approves itself, and is kept until staff double-check it, for 14 days at most. A passed Vericheck check also keeps its signed receipt and the
 * remembered person's ID (D-25). The receipt is the proof of the pass, so it holds what was asked
 * for: the name on the document and the age result. Never a birth date, document number or image.
 */
import {
  ApiError,
  addressToken,
  isStandInEmail,
  nameMatches,
  PHONE_EMAIL_DOMAIN,
  RIGHT_TO_WORK_BASIS_VALUES,
  type RightToWorkBasis,
  type RightToWorkInput,
  VERIFICATION_SCORE_WEIGHTS,
  VEVO_DOUBLE_CHECK_DAYS,
  type VerificationStatus,
  type VevoDetails,
  verificationLevel,
  verificationReference,
  verificationScore,
  vevoApprovesItself,
  vevoVerdicts,
} from "@salonstaff/shared";
import { and, asc, count, desc, eq, gt, inArray, isNotNull, or, sql } from "drizzle-orm";
import { type Actor, type Executor, recordAudit } from "./audit";
import type { Db } from "./index";
import {
  type CheckKind,
  seekerChecks,
  seekerEducation,
  seekerProfiles,
  users,
  webhookEvents,
} from "./schema";

export type Check = typeof seekerChecks.$inferSelect;

export interface CheckSummary {
  identity: VerificationStatus;
  rightToWork: VerificationStatus;
  qualification: VerificationStatus;
  /** 0 = not verified, 1 = ID verified, 2 = work-ready. */
  level: 0 | 1 | 2;
  /** Verification IDs of the passed checks: what salons are shown. */
  references: { identity?: string; rightToWork?: string; qualification?: string };
  /** Whether the name on the ID matched the profile when it was checked. */
  nameMatched: boolean | null;
  identityVerifiedAt: Date | null;
  qualificationTitle: string | null;
  /** For a passed right-to-work check: the basis staff checked, and how (`VEVO`, `ID document`). */
  rightToWorkBasis: RightToWorkBasis | null;
  rightToWorkCheckedVia: string | null;
  /** A verified mobile and a verified (real) email on the account. */
  mobile: boolean;
  email: boolean;
  /** `verificationScore`, out of 100 (D-41). */
  score: number;
}

/** What the account itself has verified, besides the checks: its mobile and its email. */
export interface VerifiedContact {
  mobile: boolean;
  email: boolean;
}

const NOTHING_VERIFIED: VerifiedContact = { mobile: false, email: false };

/** From a `users` row: a stand-in email from a mobile sign-up isn't a verified email. */
export function verifiedContactOf(user: {
  phoneNumber: string | null;
  phoneNumberVerified: boolean;
  email: string;
  emailVerified: boolean;
}): VerifiedContact {
  return {
    mobile: Boolean(user.phoneNumber && user.phoneNumberVerified),
    email: user.emailVerified && !isStandInEmail(user.email),
  };
}

const contactColumns = {
  phoneNumber: users.phoneNumber,
  phoneNumberVerified: users.phoneNumberVerified,
  email: users.email,
  emailVerified: users.emailVerified,
};

/** One account's verified mobile and email. */
export async function verifiedContactFor(db: Db, userId: string): Promise<VerifiedContact> {
  const [row] = await db.select(contactColumns).from(users).where(eq(users.id, userId));
  return row ? verifiedContactOf(row) : NOTHING_VERIFIED;
}

const basisOf = (value: unknown): RightToWorkBasis | null =>
  (RIGHT_TO_WORK_BASIS_VALUES as readonly unknown[]).includes(value)
    ? (value as RightToWorkBasis)
    : null;

/** Kinds staff always decide. An ID check is theirs only when it's photos (D-80). */
const REVIEWED: CheckKind[] = ["right_to_work", "qualification"];
const OPEN: VerificationStatus[] = ["pending", "requires_input"];

/** Checks staff decide: right to work, qualifications, and ID checks by photos (D-80). */
export const reviewedByStaff = (row: Pick<Check, "kind" | "provider">) =>
  REVIEWED.includes(row.kind) || (row.kind === "identity" && row.provider === "manual");

/** `reviewedByStaff` as a condition, for lists and counts. */
export const reviewedByStaffSql = () =>
  or(
    inArray(seekerChecks.kind, REVIEWED),
    and(eq(seekerChecks.kind, "identity"), eq(seekerChecks.provider, "manual")),
  );

/** The files a check holds in the PRIVATE bucket: its document, and an ID check's selfie. */
export const evidenceOf = (row: Pick<Check, "documentKey" | "selfieKey">): string[] =>
  [row.documentKey, row.selfieKey].filter((key): key is string => Boolean(key));

/** Clears a check's files, once they're deleted (or about to be). */
const NO_EVIDENCE = { documentKey: null, selfieKey: null } as const;

/**
 * A visa's right-to-work check, by the visa holder's email from VEVO (D-08). Its `providerRef` is
 * the token in their address; it waits as `requires_input` until the email comes, then `pending`.
 */
export const MY_VEVO = "my_vevo";

/** A My VEVO check still waiting for the visa holder's email: nothing for staff to look at yet. */
export const awaitingEmail = (row: Pick<Check, "provider" | "status">) =>
  row.provider === MY_VEVO && row.status === "requires_input";

/**
 * A VEVO email that approved itself (D-78), waiting for staff to double-check it: verified, and
 * still holding its email. Any other decided check holds no file.
 */
export const awaitingDoubleCheck = (row: Pick<Check, "provider" | "status" | "documentKey">) =>
  row.provider === MY_VEVO && row.status === "verified" && row.documentKey !== null;

/** `awaitingDoubleCheck` as a condition, for lists and counts. */
export const awaitingDoubleCheckSql = () =>
  and(
    eq(seekerChecks.provider, MY_VEVO),
    eq(seekerChecks.status, "verified"),
    isNotNull(seekerChecks.documentKey),
  );

/**
 * Whether a VEVO email approves itself for this person (D-78): its PDF was read, and everything
 * in it passes against their profile name (`vevoApprovesItself`).
 */
async function approvesItself(
  tx: Executor,
  userId: string,
  vevo: VevoDetails | null | undefined,
  receivedAt: Date,
): Promise<boolean> {
  if (!vevo) return false;
  const [person] = await tx
    .select({
      firstName: seekerProfiles.firstName,
      lastName: seekerProfiles.lastName,
      name: users.name,
    })
    .from(users)
    .leftJoin(seekerProfiles, eq(seekerProfiles.userId, users.id))
    .where(eq(users.id, userId));
  const profileName =
    [person?.firstName, person?.lastName].filter(Boolean).join(" ") || person?.name || "";
  return vevoApprovesItself(
    vevoVerdicts({
      details: vevo,
      subjectName: null,
      profileName,
      receivedAt: receivedAt.toISOString(),
      today: receivedAt.toISOString().slice(0, 10),
    }),
  );
}

/** What an email to a My VEVO address did. */
export type MyVevoReceipt =
  /** No check has that address. */
  | { outcome: "unknown" }
  /** Its check is decided: the address is spent. */
  | { outcome: "closed" }
  /**
   * Filed for staff, or `approved` (D-78): everything in its PDF passed, so it's verified now and
   * staff double-check it. `replacedKey`: an earlier email for the same check, to delete.
   */
  | { outcome: "filed"; check: Check; replacedKey: string | null; approved: boolean };

/** The check that counts for each kind: a pass beats a later failed retry, otherwise the newest. */
function latestByKind(rows: Check[]): Partial<Record<CheckKind, Check>> {
  const latest: Partial<Record<CheckKind, Check>> = {};
  // Newest first.
  for (const row of [...rows].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())) {
    const existing = latest[row.kind];
    if (!existing || (existing.status !== "verified" && row.status === "verified")) {
      latest[row.kind] = row;
    }
  }
  return latest;
}

export function summarise(
  rows: Check[],
  contact: VerifiedContact = NOTHING_VERIFIED,
): CheckSummary {
  const latest = latestByKind(rows);
  const status = (kind: CheckKind): VerificationStatus => latest[kind]?.status ?? "not_started";
  const passed = (kind: CheckKind) =>
    latest[kind]?.status === "verified" ? (latest[kind] as Check) : undefined;
  const references: CheckSummary["references"] = {};
  const id = passed("identity");
  const rtw = passed("right_to_work");
  const qual = passed("qualification");
  if (id?.reference) references.identity = id.reference;
  if (rtw?.reference) references.rightToWork = rtw.reference;
  if (qual?.reference) references.qualification = qual.reference;
  const identity = status("identity");
  const rightToWork = status("right_to_work");
  const qualification = status("qualification");
  return {
    identity,
    rightToWork,
    qualification,
    level: verificationLevel(identity, rightToWork),
    references,
    nameMatched: typeof id?.result.nameMatched === "boolean" ? id.result.nameMatched : null,
    identityVerifiedAt: id?.decidedAt ?? null,
    qualificationTitle: typeof qual?.result.title === "string" ? qual.result.title : null,
    rightToWorkBasis: basisOf(rtw?.result.basis),
    rightToWorkCheckedVia:
      typeof rtw?.result.checkedVia === "string" ? rtw.result.checkedVia : null,
    mobile: contact.mobile,
    email: contact.email,
    score: verificationScore({ ...contact, identity, rightToWork, qualification }),
  };
}

/** Where a qualification check of one education entry is up to, from all their checks. */
export interface EducationCheck {
  status: VerificationStatus;
  /** The verification ID, once passed. */
  reference: string | null;
}

/** Each education entry's check: a pass beats a later failed retry, otherwise the newest. */
export function educationChecks(rows: Check[]): Map<string, EducationCheck> {
  const byEducation = new Map<string, Check>();
  for (const row of [...rows].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())) {
    if (row.kind !== "qualification" || !row.educationId) continue;
    const existing = byEducation.get(row.educationId);
    if (!existing || (existing.status !== "verified" && row.status === "verified")) {
      byEducation.set(row.educationId, row);
    }
  }
  return new Map(
    [...byEducation].map(([id, row]) => [
      id,
      { status: row.status, reference: row.status === "verified" ? row.reference : null },
    ]),
  );
}

/**
 * `verificationScore` worked out in the database, for each row of a query on `users`: so a list
 * can be filtered by it. The same rule as `summarise` (a kind counts when any of its checks has
 * passed, and `verifiedContactOf`'s mobile and email); a test checks they agree.
 */
export function verificationScoreSql() {
  const w = VERIFICATION_SCORE_WEIGHTS;
  const points = (condition: ReturnType<typeof sql>, weight: number) =>
    sql`(case when ${condition} then ${sql.raw(String(weight))} else 0 end)`;
  const passed = (kind: CheckKind) =>
    sql`exists (select 1 from ${seekerChecks} where ${seekerChecks.userId} = ${users.id} and ${seekerChecks.kind} = ${kind} and ${seekerChecks.status} = 'verified')`;
  return sql<number>`(${points(sql`${users.phoneNumber} is not null and ${users.phoneNumberVerified}`, w.mobile)} + ${points(sql`${users.emailVerified} and ${users.email} not like ${`%@${PHONE_EMAIL_DOMAIN}`}`, w.email)} + ${points(passed("identity"), w.identity)} + ${points(passed("right_to_work"), w.rightToWork)} + ${points(passed("qualification"), w.qualification)})`;
}

/** Summaries for several people at once (applicant lists). */
export async function summariesFor(db: Db, userIds: string[]): Promise<Map<string, CheckSummary>> {
  if (userIds.length === 0) return new Map();
  const [rows, people] = await Promise.all([
    db.select().from(seekerChecks).where(inArray(seekerChecks.userId, userIds)),
    db
      .select({ id: users.id, ...contactColumns })
      .from(users)
      .where(inArray(users.id, userIds)),
  ]);
  const contactOf = new Map(people.map((p) => [p.id, verifiedContactOf(p)]));
  return new Map(
    userIds.map((id) => [
      id,
      summarise(
        rows.filter((r) => r.userId === id),
        contactOf.get(id),
      ),
    ]),
  );
}

/** What stays of a decided check: never a document number or a file (D-03). */
function minimalResult(check: Check): Record<string, unknown> {
  if (check.kind === "right_to_work") {
    const basis = check.result.basis;
    return { basis, checkedVia: basis === "visa" ? "VEVO" : "ID document" };
  }
  if (check.kind === "qualification") {
    const { title, institution, year } = check.result;
    return { title, institution, year };
  }
  return typeof check.result.nameMatched === "boolean"
    ? { nameMatched: check.result.nameMatched }
    : {};
}

/** The name on the ID, compared with the profile and then forgotten. */
export interface IdName {
  firstName?: string | null;
  lastName?: string | null;
}

export interface IdentityOutcome {
  status: "verified" | "requires_input" | "failed";
  idName?: IdName | undefined;
  /** Vericheck's signed receipt for a pass (D-25). */
  receipt?: string | undefined;
  /** Vericheck's remembered person, for a pass. */
  personId?: string | null | undefined;
}

/** What a Vericheck webhook says, once its signature (and an approval's receipt) is checked. */
export type VericheckEvent =
  | {
      type: "session.approved";
      sessionId: string;
      /** Our user ID, as given when the session was made. */
      reference: string;
      receipt: string;
      personId: string | null;
      idName: IdName;
    }
  | { type: "session.rejected" | "session.expired"; sessionId: string; reference: string }
  | { type: "person.forgotten"; personId: string }
  | { type: string };

/** What a webhook delivery did. `duplicate`: its ID was handled before, so nothing changed. */
export type VericheckEventResult =
  | { outcome: "duplicate" | "ignored" }
  | { outcome: "updated"; check: Check | null }
  | { outcome: "forgotten"; checks: number };

/**
 * Records the provider's answer. The name on the ID is compared with the profile here and then
 * forgotten: only whether it matched is kept. A pass gets its verification ID.
 */
async function completeIdentityIn(
  tx: Executor,
  providerRef: string,
  outcome: IdentityOutcome,
  actor: Actor,
): Promise<Check | null> {
  const [row] = await tx
    .select()
    .from(seekerChecks)
    .where(and(eq(seekerChecks.providerRef, providerRef), eq(seekerChecks.kind, "identity")))
    .for("update");
  // A pass is final: a late "requires input" for the same session changes nothing.
  if (!row || row.status === "verified") return row ?? null;
  const verified = outcome.status === "verified";
  let nameMatched = false;
  if (verified && outcome.idName) {
    const [profile] = await tx
      .select({ firstName: seekerProfiles.firstName, lastName: seekerProfiles.lastName })
      .from(seekerProfiles)
      .where(eq(seekerProfiles.userId, row.userId));
    nameMatched = profile ? nameMatches(profile, outcome.idName) : false;
  }
  const decided = outcome.status !== "requires_input";
  const [updated] = await tx
    .update(seekerChecks)
    .set({
      status: outcome.status,
      reference: verified ? (row.reference ?? verificationReference()) : row.reference,
      result: verified ? { nameMatched } : {},
      receipt: verified ? (outcome.receipt ?? null) : null,
      personId: verified ? (outcome.personId ?? null) : null,
      decidedAt: decided ? new Date() : null,
    })
    .where(eq(seekerChecks.id, row.id))
    .returning();
  await recordAudit(tx, actor, {
    action: `check.${outcome.status}`,
    targetType: "check",
    targetId: row.id,
    before: { status: row.status },
    after: {
      status: outcome.status,
      ...(verified ? { nameMatched, remembered: Boolean(outcome.personId) } : {}),
    },
  });
  return updated ?? null;
}

export interface ReviewOutcome {
  check: Check;
  /** Files in the PRIVATE bucket the caller must now delete. */
  evidenceKeys: string[];
}

export function checks(db: Db) {
  return {
    summariesFor: (userIds: string[]) => summariesFor(db, userIds),

    /** One person's checks, newest first. */
    async listFor(userId: string): Promise<Check[]> {
      return db
        .select()
        .from(seekerChecks)
        .where(eq(seekerChecks.userId, userId))
        .orderBy(desc(seekerChecks.createdAt));
    },

    async summaryFor(userId: string): Promise<CheckSummary> {
      const [rows, contact] = await Promise.all([
        this.listFor(userId),
        verifiedContactFor(db, userId),
      ]);
      return summarise(rows, contact);
    },

    async find(checkId: string): Promise<Check | null> {
      const [row] = await db.select().from(seekerChecks).where(eq(seekerChecks.id, checkId));
      return row ?? null;
    },

    async findByProviderRef(providerRef: string): Promise<Check | null> {
      const [row] = await db
        .select()
        .from(seekerChecks)
        .where(and(eq(seekerChecks.providerRef, providerRef), eq(seekerChecks.kind, "identity")));
      return row ?? null;
    },

    /** Staff search: "is this verification ID real, and whose is it?" */
    async findByReference(reference: string): Promise<Check | null> {
      const [row] = await db
        .select()
        .from(seekerChecks)
        .where(eq(seekerChecks.reference, reference.trim().toUpperCase()));
      return row ?? null;
    },

    /** How many identity checks this person started in the last 24 hours. */
    async identityStartedToday(userId: string): Promise<number> {
      const [row] = await db
        .select({ n: count() })
        .from(seekerChecks)
        .where(
          and(
            eq(seekerChecks.userId, userId),
            eq(seekerChecks.kind, "identity"),
            gt(seekerChecks.createdAt, new Date(Date.now() - 24 * 60 * 60_000)),
          ),
        );
      return row?.n ?? 0;
    },

    /** Records a new identity check, started with the provider (`vericheck`, or `mock` locally). */
    async startIdentity(
      userId: string,
      input: { provider: "vericheck" | "mock"; providerRef: string },
      actor: Actor,
    ): Promise<Check> {
      return db.transaction(async (tx) => {
        const [row] = await tx
          .insert(seekerChecks)
          .values({
            userId,
            kind: "identity",
            provider: input.provider,
            providerRef: input.providerRef,
          })
          .returning();
        const check = row as Check;
        await recordAudit(tx, actor, {
          action: "check.started",
          targetType: "check",
          targetId: check.id,
          after: { kind: "identity", provider: input.provider },
        });
        return check;
      });
    },

    /** Records the provider's answer (the mock's, locally). */
    async completeIdentity(
      providerRef: string,
      outcome: IdentityOutcome,
      actor: Actor,
    ): Promise<Check | null> {
      return db.transaction((tx) => completeIdentityIn(tx, providerRef, outcome, actor));
    },

    /**
     * Applies a Vericheck webhook, once: the delivery's ID is recorded in the same transaction,
     * so a retry of one already handled changes nothing. An event for a session we didn't start,
     * or for someone else (`reference` isn't the check's person), is ignored.
     */
    async applyVericheckEvent(
      deliveryId: string,
      event: VericheckEvent,
      actor: Actor,
    ): Promise<VericheckEventResult> {
      return db.transaction(async (tx): Promise<VericheckEventResult> => {
        const [first] = await tx
          .insert(webhookEvents)
          .values({ source: "vericheck", eventId: deliveryId, type: event.type })
          .onConflictDoNothing()
          .returning({ eventId: webhookEvents.eventId });
        if (!first) return { outcome: "duplicate" };

        if (event.type === "person.forgotten" && "personId" in event) {
          // Their face template is gone at Vericheck: a selfie-only re-check can't be done now.
          const cleared = await tx
            .update(seekerChecks)
            .set({ personId: null })
            .where(eq(seekerChecks.personId, event.personId))
            .returning({ id: seekerChecks.id });
          for (const row of cleared) {
            await recordAudit(tx, actor, {
              action: "check.person_forgotten",
              targetType: "check",
              targetId: row.id,
            });
          }
          return { outcome: "forgotten", checks: cleared.length };
        }

        if (!("sessionId" in event)) return { outcome: "ignored" };
        const [row] = await tx
          .select({ userId: seekerChecks.userId, provider: seekerChecks.provider })
          .from(seekerChecks)
          .where(
            and(eq(seekerChecks.providerRef, event.sessionId), eq(seekerChecks.kind, "identity")),
          );
        if (row?.provider !== "vericheck" || row.userId !== event.reference) {
          return { outcome: "ignored" };
        }
        const outcome: IdentityOutcome =
          event.type === "session.approved" && "receipt" in event
            ? {
                status: "verified",
                idName: event.idName,
                receipt: event.receipt,
                personId: event.personId,
              }
            : { status: "failed" };
        return {
          outcome: "updated",
          check: await completeIdentityIn(tx, event.sessionId, outcome, actor),
        };
      });
    },

    /** The people Vericheck remembers for this person: forgotten when their account closes. */
    async rememberedPeople(userId: string): Promise<string[]> {
      const rows = await db
        .selectDistinct({ personId: seekerChecks.personId })
        .from(seekerChecks)
        .where(and(eq(seekerChecks.userId, userId), isNotNull(seekerChecks.personId)));
      return rows.flatMap((r) => (r.personId ? [r.personId] : []));
    },

    /** A citizen's or permanent resident's right to work, checked by staff. A visa is `startMyVevo`. */
    async submitRightToWork(userId: string, input: RightToWorkInput, actor: Actor): Promise<Check> {
      return submitForReview(db, userId, "right_to_work", actor, {
        result: { basis: input.basis },
      });
    },

    /**
     * A visa's right to work, by My VEVO (D-08): a check waiting for the visa holder's email, with
     * the token for their own address. Asking again while it waits gives the same one.
     */
    async startMyVevo(userId: string, actor: Actor): Promise<Check> {
      return db.transaction(async (tx) => {
        const existing = await tx
          .select()
          .from(seekerChecks)
          .where(and(eq(seekerChecks.userId, userId), eq(seekerChecks.kind, "right_to_work")))
          .for("update");
        const waiting = existing.find(awaitingEmail);
        if (waiting) return waiting;
        refuseAnotherCheck(existing);
        const [row] = await tx
          .insert(seekerChecks)
          .values({
            userId,
            kind: "right_to_work",
            provider: MY_VEVO,
            providerRef: addressToken(),
            status: "requires_input",
            result: { basis: "visa" },
          })
          .returning();
        const check = row as Check;
        await recordAudit(tx, actor, {
          action: "check.started",
          targetType: "check",
          targetId: check.id,
          after: { kind: "right_to_work", provider: MY_VEVO },
        });
        return check;
      });
    },

    /**
     * An email to a My VEVO address, already found to come from Home Affairs and stored in the
     * PRIVATE bucket (`documentKey`): it goes to staff. A second email before they decide takes
     * the first's place. Only the sender, subject, time and what its PDF says (`vevo`: never a
     * document or grant number) are noted, and only until the decision. If everything in its PDF
     * passes it approves itself, and waits for staff to double-check it instead (D-78).
     */
    async receiveMyVevo(
      token: string,
      email: {
        documentKey: string;
        from: string;
        subject: string | null;
        vevo?: VevoDetails | null;
      },
      actor: Actor,
    ): Promise<MyVevoReceipt> {
      return db.transaction(async (tx): Promise<MyVevoReceipt> => {
        const [row] = await tx
          .select()
          .from(seekerChecks)
          .where(
            and(
              eq(seekerChecks.providerRef, token),
              eq(seekerChecks.provider, MY_VEVO),
              eq(seekerChecks.kind, "right_to_work"),
            ),
          )
          .for("update");
        if (!row) return { outcome: "unknown" };
        if (!OPEN.includes(row.status)) return { outcome: "closed" };
        const receivedAt = new Date();
        const approved = await approvesItself(tx, row.userId, email.vevo, receivedAt);
        const [updated] = await tx
          .update(seekerChecks)
          .set({
            status: approved ? "verified" : "pending",
            ...(approved
              ? { reference: row.reference ?? verificationReference(), decidedAt: receivedAt }
              : {}),
            documentKey: email.documentKey,
            result: {
              basis: "visa",
              emailFrom: email.from,
              emailSubject: email.subject,
              receivedAt: receivedAt.toISOString(),
              ...(email.vevo ? { vevo: email.vevo } : {}),
              ...(approved ? { checkedVia: "VEVO", approvedAutomatically: true } : {}),
            },
          })
          .where(eq(seekerChecks.id, row.id))
          .returning();
        await recordAudit(tx, actor, {
          action: "check.submitted",
          targetType: "check",
          targetId: row.id,
          before: { status: row.status },
          after: { kind: "right_to_work", provider: MY_VEVO, replaced: Boolean(row.documentKey) },
        });
        if (approved) {
          await recordAudit(tx, actor, {
            action: "check.verified",
            targetType: "check",
            targetId: row.id,
            before: { status: row.status, kind: row.kind },
            after: { status: "verified" },
            reason: "Approved automatically: everything in the VEVO email passed (D-78)",
          });
        }
        return {
          outcome: "filed",
          check: updated as Check,
          replacedKey: row.documentKey,
          approved,
        };
      });
    },

    /**
     * An ID check by photos (D-80): a photo of their ID (`documentKey`) and a selfie holding it
     * (`selfieKey`), in the PRIVATE bucket only until staff decide. One at a time; none once
     * their ID is verified.
     */
    async submitIdentityPhotos(
      userId: string,
      input: { documentKey: string; selfieKey: string },
      actor: Actor,
    ): Promise<Check> {
      return db.transaction(async (tx) => {
        const existing = await tx
          .select()
          .from(seekerChecks)
          .where(and(eq(seekerChecks.userId, userId), eq(seekerChecks.kind, "identity")))
          .for("update");
        if (existing.some((row) => row.status === "verified")) {
          throw new ApiError("conflict", {
            detail: "Your identity is already verified",
            hint: "Nothing more is needed. Your verification ID is in GET /v1/me/checks.",
          });
        }
        if (existing.some((row) => reviewedByStaff(row) && row.status === "pending")) {
          throw new ApiError("conflict", {
            detail: "Your ID is already waiting for review",
            hint: "Wait for the decision (usually within two business days) before sending another.",
          });
        }
        const [row] = await tx
          .insert(seekerChecks)
          .values({
            userId,
            kind: "identity",
            provider: "manual",
            status: "pending",
            documentKey: input.documentKey,
            selfieKey: input.selfieKey,
          })
          .returning();
        const check = row as Check;
        // The audit log never holds the evidence itself.
        await recordAudit(tx, actor, {
          action: "check.submitted",
          targetType: "check",
          targetId: check.id,
          after: { kind: "identity", provider: "manual" },
        });
        return check;
      });
    },

    /**
     * A certificate for one of their education entries, in the PRIVATE bucket only until staff
     * decide. One check at a time per entry; a verified entry needs no more.
     */
    async submitQualification(
      userId: string,
      input: { educationId: string; documentKey: string },
      actor: Actor,
    ): Promise<Check> {
      return db.transaction(async (tx) => {
        const [education] = await tx
          .select()
          .from(seekerEducation)
          .where(and(eq(seekerEducation.id, input.educationId), eq(seekerEducation.userId, userId)))
          .for("update");
        if (!education) {
          throw new ApiError("not_found", {
            detail: "You have no education entry with that ID",
            hint: "Add the qualification to your education (POST /v1/me/education), then send its `id`.",
          });
        }
        const existing = await tx
          .select()
          .from(seekerChecks)
          .where(
            and(eq(seekerChecks.educationId, education.id), eq(seekerChecks.kind, "qualification")),
          );
        if (existing.some((row) => OPEN.includes(row.status))) {
          throw new ApiError("conflict", {
            detail: "This qualification is already waiting for review",
            hint: "Wait for the decision (usually within two business days) before sending another.",
          });
        }
        if (existing.some((row) => row.status === "verified")) {
          throw new ApiError("conflict", {
            detail: "This qualification is already verified",
            hint: "Nothing more is needed for it.",
          });
        }
        const [row] = await tx
          .insert(seekerChecks)
          .values({
            userId,
            kind: "qualification",
            provider: "manual",
            status: "pending",
            educationId: education.id,
            documentKey: input.documentKey,
            result: {
              title: education.qualification,
              institution: education.institution,
              year: education.year,
            },
          })
          .returning();
        const check = row as Check;
        await recordAudit(tx, actor, {
          action: "check.submitted",
          targetType: "check",
          targetId: check.id,
          after: { kind: "qualification", educationId: education.id },
        });
        return check;
      });
    },

    /** Checks waiting for staff, oldest first. A My VEVO check waits for its email first. */
    async queue(): Promise<Check[]> {
      return db
        .select()
        .from(seekerChecks)
        .where(and(eq(seekerChecks.status, "pending"), reviewedByStaffSql()))
        .orderBy(asc(seekerChecks.createdAt));
    },

    /**
     * Staff decide a right-to-work or qualification check, or an ID check's photos (D-80). The
     * evidence is scrubbed in the same transaction (what was noted about it, the files' keys);
     * the caller deletes the returned files (the certificate, the VEVO email, the ID photo and
     * selfie) from the PRIVATE bucket. Staff approve ID photos only when the name is theirs, so a
     * pass keeps `nameMatched: true`.
     */
    async review(
      checkId: string,
      decision: "verified" | "failed",
      staffId: string,
      note?: string | undefined,
      context: Omit<Actor, "type" | "id"> = {},
    ): Promise<ReviewOutcome> {
      return db.transaction(async (tx) => {
        const [row] = await tx
          .select()
          .from(seekerChecks)
          .where(eq(seekerChecks.id, checkId))
          .for("update");
        if (!row) {
          throw new ApiError("not_found", {
            detail: "No check with that ID",
            hint: "Pick a check from the review queue.",
          });
        }
        if (!reviewedByStaff(row)) {
          throw new ApiError("conflict", {
            detail: "This ID check is decided by the identity provider, not by staff",
            hint: "Only ID photos, right-to-work and qualification checks can be reviewed.",
          });
        }
        if (awaitingEmail(row)) {
          throw new ApiError("conflict", {
            detail: "This check is still waiting for the visa holder's VEVO email",
            hint: "There's nothing to decide yet: it comes to the queue when their email arrives.",
          });
        }
        if (!OPEN.includes(row.status)) {
          throw new ApiError("conflict", {
            detail: "This check has already been decided",
            hint: "Reload the review queue: someone else may have decided it.",
          });
        }
        const [updated] = await tx
          .update(seekerChecks)
          .set({
            status: decision,
            reference:
              decision === "verified" ? (row.reference ?? verificationReference()) : row.reference,
            result:
              row.kind === "identity"
                ? decision === "verified"
                  ? { nameMatched: true }
                  : {}
                : minimalResult(row),
            ...NO_EVIDENCE,
            reviewedBy: staffId,
            reviewNote: note?.trim() || null,
            decidedAt: new Date(),
          })
          .where(eq(seekerChecks.id, row.id))
          .returning();
        await recordAudit(
          tx,
          { ...context, type: "staff", id: staffId },
          {
            action: `check.${decision}`,
            targetType: "check",
            targetId: row.id,
            before: { status: row.status, kind: row.kind },
            after: { status: decision },
            reason: note,
          },
        );
        return { check: updated as Check, evidenceKeys: evidenceOf(row) };
      });
    },

    /**
     * Staff take back a passed check: it fails with `reason`, which the person is told, so it no
     * longer counts and they verify it again. Its verification ID goes. An ID check also loses its
     * receipt and Vericheck's remembered person: the caller has Vericheck forget them first. A VEVO
     * email kept for a double-check (D-78) goes too: the caller deletes the returned file.
     */
    async unverify(checkId: string, reason: string, actor: Actor): Promise<ReviewOutcome> {
      return db.transaction(async (tx) => {
        const [row] = await tx
          .select()
          .from(seekerChecks)
          .where(eq(seekerChecks.id, checkId))
          .for("update");
        if (!row) {
          throw new ApiError("not_found", {
            detail: "No check with that ID",
            hint: "Pick a check from the person's page.",
          });
        }
        if (row.status !== "verified") {
          throw new ApiError("conflict", {
            detail: "Only a passed check can be unverified",
            hint:
              row.status === "pending"
                ? "Decide it in the Checks queue instead."
                : "Reload the page: it may have changed.",
          });
        }
        const identity = row.kind === "identity";
        const [updated] = await tx
          .update(seekerChecks)
          .set({
            status: "failed",
            reference: null,
            ...(identity
              ? {
                  receipt: null,
                  result:
                    typeof row.result.nameMatched === "boolean"
                      ? { nameMatched: row.result.nameMatched }
                      : {},
                }
              : { result: minimalResult(row) }),
            ...NO_EVIDENCE,
            reviewedBy: actor.type === "staff" && actor.id ? actor.id : row.reviewedBy,
            reviewNote: reason,
            decidedAt: new Date(),
          })
          .where(eq(seekerChecks.id, row.id))
          .returning();
        if (identity && row.personId) {
          // Vericheck has forgotten them: no check of theirs keeps the person.
          await tx
            .update(seekerChecks)
            .set({ personId: null })
            .where(
              and(eq(seekerChecks.userId, row.userId), eq(seekerChecks.personId, row.personId)),
            );
        }
        await recordAudit(tx, actor, {
          action: "check.unverified",
          targetType: "check",
          targetId: row.id,
          before: { status: row.status, kind: row.kind, reference: row.reference },
          after: { status: "failed" },
          reason,
        });
        return { check: updated as Check, evidenceKeys: evidenceOf(row) };
      });
    },

    /**
     * Staff double-checked a VEVO email that approved itself (D-78), and it's right: the email and
     * what was noted from it go, as when staff decide one. The caller deletes the returned file.
     */
    async doubleChecked(
      checkId: string,
      staffId: string,
      context: Omit<Actor, "type" | "id"> = {},
    ): Promise<ReviewOutcome> {
      return db.transaction(async (tx) => {
        const [row] = await tx
          .select()
          .from(seekerChecks)
          .where(eq(seekerChecks.id, checkId))
          .for("update");
        if (!row) {
          throw new ApiError("not_found", {
            detail: "No check with that ID",
            hint: "Pick a check from the Double-check list.",
          });
        }
        if (!awaitingDoubleCheck(row)) {
          throw new ApiError("conflict", {
            detail: "This check isn't waiting for a double-check",
            hint: `Reload the list: someone may have double-checked or unverified it, or its email was deleted after ${VEVO_DOUBLE_CHECK_DAYS} days.`,
          });
        }
        const [updated] = await tx
          .update(seekerChecks)
          .set({ result: minimalResult(row), documentKey: null, reviewedBy: staffId })
          .where(eq(seekerChecks.id, row.id))
          .returning();
        await recordAudit(
          tx,
          { ...context, type: "staff", id: staffId },
          {
            action: "check.double_checked",
            targetType: "check",
            targetId: row.id,
            before: { status: row.status, kind: row.kind },
            after: { status: row.status },
          },
        );
        return { check: updated as Check, evidenceKeys: [row.documentKey as string] };
      });
    },

    /**
     * Data retention (D-78): a VEVO email that approved itself and wasn't double-checked within
     * `days` is deleted, with what was noted from it. The approval stands. Returns the PRIVATE
     * bucket keys the caller must delete.
     */
    async lapseDoubleChecks(
      days = VEVO_DOUBLE_CHECK_DAYS,
    ): Promise<{ lapsed: number; evidenceKeys: string[] }> {
      const cutoff = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
      return db.transaction(async (tx) => {
        const lapsed = await tx
          .select()
          .from(seekerChecks)
          .where(and(awaitingDoubleCheckSql(), sql`${seekerChecks.decidedAt} < ${cutoff}`))
          .for("update");
        for (const row of lapsed) {
          await tx
            .update(seekerChecks)
            .set({ result: minimalResult(row), documentKey: null })
            .where(eq(seekerChecks.id, row.id));
          await recordAudit(
            tx,
            { type: "system" },
            {
              action: "check.double_check_lapsed",
              targetType: "check",
              targetId: row.id,
              before: { status: row.status, kind: row.kind },
              after: { status: row.status },
              reason: `Not double-checked within ${days} days: the VEVO email is deleted, the approval stands`,
            },
          );
        }
        return {
          lapsed: lapsed.length,
          evidenceKeys: lapsed.flatMap((row) => (row.documentKey ? [row.documentKey] : [])),
        };
      });
    },

    /**
     * Data retention: checks still waiting for staff after `days` are closed as failed and their
     * evidence scrubbed. Returns the PRIVATE bucket keys the caller must delete. A My VEVO check
     * still waiting for its email holds nothing, so it stays: the address keeps working.
     */
    async purgeStale(days = 30): Promise<{ purged: number; evidenceKeys: string[] }> {
      const cutoff = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
      return db.transaction(async (tx) => {
        const stale = await tx
          .select()
          .from(seekerChecks)
          .where(
            and(
              eq(seekerChecks.status, "pending"),
              reviewedByStaffSql(),
              // A My VEVO check waits for staff from when its email came, not from when it started.
              sql`coalesce((${seekerChecks.result}->>'receivedAt')::timestamptz, ${seekerChecks.createdAt}) < ${cutoff}`,
            ),
          )
          .for("update");
        if (stale.length > 0) {
          await tx
            .update(seekerChecks)
            .set({
              status: "failed",
              result: {},
              ...NO_EVIDENCE,
              reviewNote: "Expired without review",
              decidedAt: new Date(),
            })
            .where(
              inArray(
                seekerChecks.id,
                stale.map((row) => row.id),
              ),
            );
        }
        for (const row of stale) {
          await recordAudit(
            tx,
            { type: "system" },
            {
              action: "check.expired",
              targetType: "check",
              targetId: row.id,
              before: { status: row.status, kind: row.kind },
              after: { status: "failed" },
              reason: `Not reviewed within ${days} days`,
            },
          );
        }
        return {
          purged: stale.length,
          evidenceKeys: stale.flatMap(evidenceOf),
        };
      });
    },

    /** Whether the person has an account that isn't banned (for notifying them). */
    async contactOf(userId: string) {
      const [row] = await db
        .select({ userId: users.id, email: users.email, phoneNumber: users.phoneNumber })
        .from(users)
        .where(and(eq(users.id, userId), sql`${users.suspendedAt} is null`));
      return row ?? null;
    },
  };
}

/** No second check of a kind while one is open, nor another right-to-work check once one passed. */
function refuseAnotherCheck(existing: Check[], kind: CheckKind = "right_to_work") {
  if (existing.some((row) => OPEN.includes(row.status))) {
    throw new ApiError("conflict", {
      detail: "A check of this kind is already waiting for review",
      hint: "Wait for the decision (usually within two business days) before sending another.",
    });
  }
  if (kind === "right_to_work" && existing.some((row) => row.status === "verified")) {
    throw new ApiError("conflict", {
      detail: "Your right to work is already verified",
      hint: "Nothing more is needed. Contact support if your work rights have changed.",
    });
  }
}

async function submitForReview(
  db: Db,
  userId: string,
  kind: CheckKind,
  actor: Actor,
  values: { result: Record<string, unknown>; documentKey?: string },
): Promise<Check> {
  return db.transaction(async (tx) => {
    const existing = await tx
      .select()
      .from(seekerChecks)
      .where(and(eq(seekerChecks.userId, userId), eq(seekerChecks.kind, kind)))
      .for("update");
    // Not on a visa after all: the My VEVO check that waited for their email goes.
    const waiting = existing.filter(awaitingEmail);
    for (const row of waiting) {
      await tx.delete(seekerChecks).where(eq(seekerChecks.id, row.id));
      await recordAudit(tx, actor, {
        action: "check.cancelled",
        targetType: "check",
        targetId: row.id,
        before: { status: row.status, provider: row.provider },
      });
    }
    refuseAnotherCheck(
      existing.filter((row) => !awaitingEmail(row)),
      kind,
    );
    const [row] = await tx
      .insert(seekerChecks)
      .values({ userId, kind, provider: "manual", status: "pending", ...values })
      .returning();
    const check = row as Check;
    // The audit log never holds the evidence itself.
    await recordAudit(tx, actor, {
      action: "check.submitted",
      targetType: "check",
      targetId: check.id,
      after: { kind },
    });
    return check;
  });
}
