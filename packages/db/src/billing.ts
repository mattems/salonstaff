/**
 * Payments across salons, for the Stripe webhook and the local mock checkout. A salon's own view
 * of its billing is in `salonScope`.
 */
import { and, eq, gt, sql } from "drizzle-orm";
import { type Actor, recordAudit } from "./audit";
import type { Db } from "./index";
import type { Payment } from "./salon";
import { jobs, payments, salons } from "./schema";

/** Why what Stripe says was paid doesn't match the payment, or null when it does. */
function mismatchOf(
  payment: Payment,
  paid: { amountCents: number | null; currency: string | null; paymentId: string | null },
): string | null {
  if (paid.paymentId !== payment.id) {
    return `The checkout names payment ${paid.paymentId ?? "none"}, not ${payment.id}`;
  }
  if (paid.currency?.toLowerCase() !== "aud") {
    return `The checkout was paid in ${paid.currency ?? "no currency"}, not AUD`;
  }
  if (paid.amountCents !== payment.amountCents) {
    return `The checkout was paid ${paid.amountCents ?? "nothing"} cents, not ${payment.amountCents}`;
  }
  return null;
}

export function billing(db: Db) {
  return {
    async paymentByRef(checkoutRef: string): Promise<Payment | null> {
      const [row] = await db.select().from(payments).where(eq(payments.checkoutRef, checkoutRef));
      return row ?? null;
    },

    /**
     * Marks a checkout paid and grants what was bought: a listing credit, or its job featured
     * (D-32). Safe to call more than once (Stripe retries webhooks): only a pending payment is
     * fulfilled. A job that went while its checkout was open stays as it is; the payment is
     * marked paid, and its audit entry says the job wasn't featured, for staff to refund.
     *
     * With `paid` (what Stripe says was paid), it's checked against the payment first: a checkout
     * that paid another amount or currency, or names another payment, grants nothing and fails the
     * payment (B-6). `mismatch` then says why, for the caller to log.
     */
    async fulfil(
      checkoutRef: string,
      actor: Actor = { type: "system" },
      paid?: { amountCents: number | null; currency: string | null; paymentId: string | null },
    ): Promise<(Payment & { mismatch?: string }) | null> {
      return db.transaction(async (tx) => {
        const [payment] = await tx
          .select()
          .from(payments)
          .where(eq(payments.checkoutRef, checkoutRef))
          .for("update");
        if (payment?.status !== "pending") return null;
        const mismatch = paid ? mismatchOf(payment, paid) : null;
        if (mismatch) {
          await tx.update(payments).set({ status: "failed" }).where(eq(payments.id, payment.id));
          await recordAudit(tx, actor, {
            action: "payment.failed",
            targetType: "payment",
            targetId: payment.id,
            after: { amountCents: paid?.amountCents, currency: paid?.currency },
            reason: mismatch,
          });
          return { ...payment, status: "failed" as const, mismatch };
        }
        await tx.update(payments).set({ status: "paid" }).where(eq(payments.id, payment.id));
        if (payment.kind === "single_listing") {
          await tx
            .update(salons)
            .set({ listingCredits: sql`${salons.listingCredits} + 1` })
            .where(eq(salons.id, payment.salonId));
        }
        let featured: boolean | undefined;
        if (payment.kind === "featured") {
          const done = payment.jobId
            ? await tx
                .update(jobs)
                .set({ featured: true })
                .where(
                  and(
                    eq(jobs.id, payment.jobId),
                    eq(jobs.salonId, payment.salonId),
                    eq(jobs.status, "published"),
                    gt(jobs.expiresAt, sql`now()`),
                  ),
                )
                .returning({ id: jobs.id })
            : [];
          featured = done.length > 0;
          if (featured && payment.jobId) {
            await recordAudit(tx, actor, {
              action: "job.featured",
              targetType: "job",
              targetId: payment.jobId,
              after: { featured: true, paymentId: payment.id },
            });
          }
        }
        await recordAudit(tx, actor, {
          action: "payment.paid",
          targetType: "payment",
          targetId: payment.id,
          after: {
            kind: payment.kind,
            amountCents: payment.amountCents,
            salonId: payment.salonId,
            ...(payment.kind === "featured" ? { jobId: payment.jobId, featured } : {}),
          },
        });
        return { ...payment, status: "paid" as const };
      });
    },

    /** The checkout was abandoned or failed. */
    async fail(checkoutRef: string, actor: Actor = { type: "system" }): Promise<Payment | null> {
      return db.transaction(async (tx) => {
        const [row] = await tx
          .update(payments)
          .set({ status: "failed" })
          .where(and(eq(payments.checkoutRef, checkoutRef), eq(payments.status, "pending")))
          .returning();
        if (row) {
          await recordAudit(tx, actor, {
            action: "payment.failed",
            targetType: "payment",
            targetId: row.id,
          });
        }
        return row ?? null;
      });
    },
  };
}
