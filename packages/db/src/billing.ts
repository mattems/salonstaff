/**
 * Payments across salons, for the Stripe webhook and the local mock checkout. A salon's own view
 * of its billing is in `salonScope`.
 */
import { and, eq, gt, sql } from "drizzle-orm";
import { type Actor, recordAudit } from "./audit";
import type { Db } from "./index";
import type { Payment } from "./salon";
import { jobs, payments, salons } from "./schema";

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
     */
    async fulfil(checkoutRef: string, actor: Actor = { type: "system" }): Promise<Payment | null> {
      return db.transaction(async (tx) => {
        const [payment] = await tx
          .select()
          .from(payments)
          .where(eq(payments.checkoutRef, checkoutRef))
          .for("update");
        if (payment?.status !== "pending") return null;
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
