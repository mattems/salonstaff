/**
 * Businesses (D-76): what a business holds besides its team (`team.ts`): its name, listings left,
 * a free period from staff, one Stripe customer, its payments, and requests to pay from people who
 * can't. `businessScope(db, businessId)` is for its own people, behind the API's salon gates.
 */
import { ApiError } from "@salonstaff/shared";
import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { type Actor, type Executor, recordAudit } from "./audit";
import type { Db } from "./index";
import type { Contact } from "./salon";
import {
  type Business,
  businesses,
  businessMembers,
  jobs,
  type PaymentRequestKind,
  paymentRequests,
  payments,
  salons,
  users,
} from "./schema";
import { businessOwnerContacts } from "./team";
import type { Salon } from "./visibility";

export type { Business, PaymentRequestKind };
export type Payment = typeof payments.$inferSelect;
export type PaymentKind = Payment["kind"];
export type PaymentRequest = typeof paymentRequests.$inferSelect;

/** A request to pay, with what it's for and who asked. */
export interface PaymentRequestRow {
  request: PaymentRequest;
  job: { id: string; title: string; status: string; featured: boolean; salonId: string };
  salon: { id: string; name: string };
  requestedBy: { userId: string; name: string } | null;
}

/** A payment with the salon and job it was for, as Billing lists them. */
export interface PaymentRow extends Payment {
  salonName: string | null;
  jobTitle: string | null;
}

const asker = alias(users, "asker");

const requestRows = (tx: Executor) =>
  tx
    .select({
      request: paymentRequests,
      job: {
        id: jobs.id,
        title: jobs.title,
        status: jobs.status,
        featured: jobs.featured,
        salonId: jobs.salonId,
      },
      salon: { id: salons.id, name: salons.name },
      askerId: asker.id,
      askerName: asker.name,
    })
    .from(paymentRequests)
    .innerJoin(jobs, eq(jobs.id, paymentRequests.jobId))
    .innerJoin(salons, eq(salons.id, jobs.salonId))
    .leftJoin(asker, eq(asker.id, paymentRequests.requestedBy));

const toRequestRow = ({
  askerId,
  askerName,
  ...row
}: {
  request: PaymentRequest;
  job: PaymentRequestRow["job"];
  salon: PaymentRequestRow["salon"];
  askerId: string | null;
  askerName: string | null;
}): PaymentRequestRow => ({
  ...row,
  requestedBy: askerId ? { userId: askerId, name: askerName ?? "" } : null,
});

/** Requests waiting to be paid for these jobs, oldest first. */
export async function waitingRequestsFor(
  tx: Executor,
  jobIds: string[],
): Promise<PaymentRequestRow[]> {
  if (jobIds.length === 0) return [];
  const rows = await requestRows(tx)
    .where(and(inArray(paymentRequests.jobId, jobIds), eq(paymentRequests.status, "pending")))
    .orderBy(asc(paymentRequests.createdAt));
  return rows.map(toRequestRow);
}

const noRequest = () =>
  new ApiError("not_found", {
    detail: "Your business has no request to pay with that ID",
    hint: "See the requests waiting with GET /v1/employer/businesses/{businessId}/billing.",
  });

const notWaiting = () =>
  new ApiError("conflict", {
    detail: "That request isn't waiting any more",
    hint: "Reload: it may have been paid, declined or withdrawn already.",
  });

export function businessesFor(db: Db) {
  return {
    async byId(id: string): Promise<Business | null> {
      const [row] = await db.select().from(businesses).where(eq(businesses.id, id));
      return row ?? null;
    },

    /** The business a request to pay is for, if there is one: whoever acts on it must be on it. */
    async ofRequest(requestId: string): Promise<string | null> {
      const [row] = await db
        .select({ businessId: paymentRequests.businessId })
        .from(paymentRequests)
        .where(eq(paymentRequests.id, requestId));
      return row?.businessId ?? null;
    },
  };
}

export function businessScope(db: Db, businessId: string) {
  const businessRow = async (tx: Executor = db) => {
    const [row] = await tx.select().from(businesses).where(eq(businesses.id, businessId));
    if (!row) {
      throw new ApiError("not_found", {
        detail: "That business no longer exists",
        hint: "List your salons with GET /v1/employer/salons.",
      });
    }
    return row;
  };

  const requestRow = async (tx: Executor, requestId: string, lock = false) => {
    const query = tx
      .select()
      .from(paymentRequests)
      .where(and(eq(paymentRequests.id, requestId), eq(paymentRequests.businessId, businessId)));
    const [row] = lock ? await query.for("update") : await query;
    if (!row) throw noRequest();
    return row;
  };

  return {
    get: () => businessRow(),

    /** Its salons, oldest first. */
    async salons(): Promise<Salon[]> {
      return (await db
        .select()
        .from(salons)
        .where(eq(salons.businessId, businessId))
        .orderBy(asc(salons.createdAt), asc(salons.name))) as Salon[];
    },

    /** Renames the business: what invoices and invites are made out to. */
    async rename(name: string, actor: Actor): Promise<Business> {
      return db.transaction(async (tx) => {
        const before = await businessRow(tx);
        if (before.name === name) return before;
        const [row] = await tx
          .update(businesses)
          .set({ name })
          .where(eq(businesses.id, businessId))
          .returning();
        await recordAudit(tx, actor, {
          action: "business.renamed",
          targetType: "business",
          targetId: businessId,
          before: { name: before.name },
          after: { name },
        });
        return row as Business;
      });
    },

    // ---------- Payments ----------

    /** Its payments, newest first, with the salon and job each was for. */
    async payments(limit = 30): Promise<PaymentRow[]> {
      const rows = await db
        .select({ payment: payments, salonName: salons.name, jobTitle: jobs.title })
        .from(payments)
        .leftJoin(salons, eq(salons.id, payments.salonId))
        .leftJoin(jobs, eq(jobs.id, payments.jobId))
        .where(eq(payments.businessId, businessId))
        .orderBy(desc(payments.createdAt))
        .limit(limit);
      return rows.map((r) => ({ ...r.payment, salonName: r.salonName, jobTitle: r.jobTitle }));
    },

    /** One of its payments; another business's isn't found. */
    async payment(paymentId: string): Promise<Payment> {
      const [row] = await db
        .select()
        .from(payments)
        .where(and(eq(payments.businessId, businessId), eq(payments.id, paymentId)));
      if (!row) {
        throw new ApiError("not_found", {
          detail: "Your business has no payment with that ID",
          hint: "List your payments with GET /v1/employer/businesses/{businessId}/billing and use an `id` from there.",
        });
      }
      return row;
    },

    async setStripeCustomer(customerId: string, actor: Actor): Promise<void> {
      await db.transaction(async (tx) => {
        await tx
          .update(businesses)
          .set({ stripeCustomerId: customerId })
          .where(eq(businesses.id, businessId));
        await recordAudit(tx, actor, {
          action: "business.stripe_customer_set",
          targetType: "business",
          targetId: businessId,
        });
      });
    },

    /** A purchase waiting for checkout. `checkoutRef` can be set later, once Stripe has given one. */
    async startPayment(
      input: {
        salonId: string;
        kind: PaymentKind;
        amountCents: number;
        provider: "stripe" | "mock";
        checkoutRef?: string;
        /** The job a listing publishes, or a `featured` payment features. */
        jobId?: string;
      },
      actor: Actor,
    ): Promise<Payment> {
      return db.transaction(async (tx) => {
        const [row] = await tx
          .insert(payments)
          .values({
            businessId,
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
          after: {
            kind: input.kind,
            amountCents: input.amountCents,
            provider: input.provider,
            salonId: input.salonId,
            jobId: input.jobId,
          },
        });
        return payment;
      });
    },

    /** Checkouts for this job and kind that were started and not finished. */
    async openCheckouts(
      jobId: string,
      kind: PaymentRequestKind,
    ): Promise<{ id: string; checkoutRef: string | null }[]> {
      return db
        .select({ id: payments.id, checkoutRef: payments.checkoutRef })
        .from(payments)
        .where(
          and(
            eq(payments.businessId, businessId),
            eq(payments.status, "pending"),
            eq(payments.kind, kind),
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
              eq(payments.businessId, businessId),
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
        .where(and(eq(payments.id, paymentId), eq(payments.businessId, businessId)));
    },

    // ---------- Requests to pay ----------

    /**
     * Requests waiting, oldest first: for the salons this person reaches when `salonIds` is given
     * (a manager limited to some), else all of them.
     */
    async waitingRequests(salonIds?: string[]): Promise<PaymentRequestRow[]> {
      if (salonIds && salonIds.length === 0) return [];
      const rows = await requestRows(db)
        .where(
          and(
            eq(paymentRequests.businessId, businessId),
            eq(paymentRequests.status, "pending"),
            salonIds ? inArray(jobs.salonId, salonIds) : undefined,
          ),
        )
        .orderBy(asc(paymentRequests.createdAt));
      return rows.map(toRequestRow);
    },

    /** One of its requests, whatever became of it. */
    async request(requestId: string): Promise<PaymentRequestRow> {
      const [row] = await requestRows(db).where(
        and(eq(paymentRequests.id, requestId), eq(paymentRequests.businessId, businessId)),
      );
      if (!row) throw noRequest();
      return toRequestRow(row);
    },

    /**
     * Someone who can't pay asks the owners to (D-76): a listing to publish the job, or featuring
     * it. One waits per job and kind. Returns the request and the owners to ask. A dry run makes
     * the checks and saves nothing.
     */
    async ask(
      input: { jobId: string; kind: PaymentRequestKind; userId: string },
      actor: Actor,
      dryRun = false,
    ): Promise<{ request: PaymentRequestRow; owners: Contact[] }> {
      return db.transaction(async (tx) => {
        const [job] = await tx
          .select()
          .from(jobs)
          .innerJoin(salons, eq(salons.id, jobs.salonId))
          .where(and(eq(jobs.id, input.jobId), eq(salons.businessId, businessId)))
          .for("update", { of: jobs });
        if (!job) {
          throw new ApiError("not_found", {
            detail: "Your business has no job with that ID",
            hint: "List your jobs with GET /v1/employer/jobs.",
          });
        }
        const live =
          job.jobs.status === "published" &&
          job.jobs.expiresAt !== null &&
          job.jobs.expiresAt > new Date();
        if (input.kind === "single_listing" && live) {
          throw new ApiError("conflict", {
            detail: "That job is already live",
            hint: "A listing is only needed to publish a job that isn't live.",
          });
        }
        if (input.kind === "featured" && (!live || job.jobs.featured)) {
          throw new ApiError("conflict", {
            detail: live ? "That job is already featured" : "Only a live job can be featured",
            hint: live ? "It stays featured until its listing ends." : "Publish it first.",
          });
        }
        const [waiting] = await tx
          .select({ id: paymentRequests.id })
          .from(paymentRequests)
          .where(
            and(
              eq(paymentRequests.jobId, input.jobId),
              eq(paymentRequests.kind, input.kind),
              eq(paymentRequests.status, "pending"),
            ),
          );
        if (waiting) {
          throw new ApiError("conflict", {
            detail: "Someone has already asked an owner to pay for this",
            hint: "It shows on the job until an owner pays or declines.",
          });
        }
        const owners = await businessOwnerContacts(tx, businessId);
        const values = {
          businessId,
          jobId: input.jobId,
          kind: input.kind,
          requestedBy: input.userId,
        };
        if (dryRun) {
          const [person] = await tx
            .select({ name: users.name })
            .from(users)
            .where(eq(users.id, input.userId));
          return {
            request: {
              request: {
                ...values,
                id: "00000000-0000-0000-0000-000000000000",
                status: "pending" as const,
                decidedBy: null,
                note: null,
                createdAt: new Date(),
                decidedAt: null,
              },
              job: {
                id: job.jobs.id,
                title: job.jobs.title,
                status: job.jobs.status,
                featured: job.jobs.featured,
                salonId: job.salons.id,
              },
              salon: { id: job.salons.id, name: job.salons.name },
              requestedBy: { userId: input.userId, name: person?.name ?? "" },
            },
            owners,
          };
        }
        const [row] = await tx.insert(paymentRequests).values(values).returning();
        const request = row as PaymentRequest;
        await recordAudit(tx, actor, {
          action: "payment_request.made",
          targetType: "payment_request",
          targetId: request.id,
          after: { jobId: input.jobId, kind: input.kind },
        });
        const [found] = await requestRows(tx).where(eq(paymentRequests.id, request.id));
        return { request: toRequestRow(found as Parameters<typeof toRequestRow>[0]), owners };
      });
    },

    /**
     * An owner (or someone who can pay) says no, with an optional note for who asked. A dry run
     * makes the checks and changes nothing.
     */
    async decline(
      requestId: string,
      userId: string,
      note: string | null,
      actor: Actor,
      dryRun = false,
    ): Promise<PaymentRequestRow> {
      return db.transaction(async (tx) => {
        const before = await requestRow(tx, requestId, true);
        if (before.status !== "pending") throw notWaiting();
        if (!dryRun) {
          await tx
            .update(paymentRequests)
            .set({
              status: "declined",
              decidedBy: userId,
              note: note?.trim() || null,
              decidedAt: new Date(),
            })
            .where(eq(paymentRequests.id, requestId));
          await recordAudit(tx, actor, {
            action: "payment_request.declined",
            targetType: "payment_request",
            targetId: requestId,
            reason: note?.trim() || undefined,
          });
        }
        const [found] = await requestRows(tx).where(eq(paymentRequests.id, requestId));
        return toRequestRow(found as Parameters<typeof toRequestRow>[0]);
      });
    },

    /** Who asked takes it back. Only theirs. A dry run makes the checks and changes nothing. */
    async withdraw(requestId: string, userId: string, actor: Actor, dryRun = false): Promise<void> {
      await db.transaction(async (tx) => {
        const before = await requestRow(tx, requestId, true);
        if (before.requestedBy !== userId) {
          throw new ApiError("forbidden", {
            detail: "Only who asked can withdraw a request",
            hint: "Owners decline it instead: POST /v1/employer/payment-requests/{id}/decline.",
          });
        }
        if (before.status !== "pending") throw notWaiting();
        if (dryRun) return;
        await tx
          .update(paymentRequests)
          .set({ status: "withdrawn", decidedAt: new Date() })
          .where(eq(paymentRequests.id, requestId));
        await recordAudit(tx, actor, {
          action: "payment_request.withdrawn",
          targetType: "payment_request",
          targetId: requestId,
        });
      });
    },
  };
}

export type BusinessScope = ReturnType<typeof businessScope>;

/**
 * Who asked for a request, to tell them it was paid or declined: null when there's nobody to tell
 * (their account is gone or suspended, or they've left the business's team).
 */
export async function requesterContact(
  db: Executor,
  businessId: string,
  userId: string | null | undefined,
): Promise<Contact | null> {
  if (!userId) return null;
  const [row] = await db
    .select({
      userId: users.id,
      email: users.email,
      phoneNumber: users.phoneNumber,
      suspendedAt: users.suspendedAt,
    })
    .from(users)
    .innerJoin(
      businessMembers,
      and(eq(businessMembers.userId, users.id), eq(businessMembers.businessId, businessId)),
    )
    .where(eq(users.id, userId));
  return row && !row.suspendedAt
    ? { userId: row.userId, email: row.email, phoneNumber: row.phoneNumber }
    : null;
}

/** How many requests are waiting for a business: the Overview's and the sidebar's count. */
export async function waitingRequestCount(db: Db, businessId: string): Promise<number> {
  const [row] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(paymentRequests)
    .where(and(eq(paymentRequests.businessId, businessId), eq(paymentRequests.status, "pending")));
  return row?.n ?? 0;
}
