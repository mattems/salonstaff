/**
 * The daily clean-up, run only by the API's cron (`apps/api/src/lib/housekeeping.ts`).
 * It works across every person and salon, so nothing else may call it.
 */
import { lt } from "drizzle-orm";
import { checks } from "./checks";
import { claims } from "./claims";
import { codeLimits } from "./code-limits";
import type { Db } from "./index";
import {
  businessInvites,
  idempotencyKeys,
  profileViews,
  sessions,
  shareLinkVisits,
  staffConfirmations,
  verifications,
  webhookEvents,
} from "./schema";

/** How long a check may wait for staff before its evidence is deleted anyway (D-03). */
export const EVIDENCE_RETENTION_DAYS = 30;

export function housekeeping(db: Db) {
  return {
    /** Closes checks nobody reviewed in time. Returns the PRIVATE bucket keys to delete. */
    purgeStaleEvidence: (days = EVIDENCE_RETENTION_DAYS) => checks(db).purgeStale(days),
    /** VEVO emails that approved themselves and weren't double-checked in time (D-78). */
    lapseDoubleChecks: (days?: number) => checks(db).lapseDoubleChecks(days),

    /** Claims a salon's owners didn't answer in time go to staff (D-62). */
    claimsOwnersDidntAnswer: () => claims(db).ownersDidntAnswer(),

    /** Counts of sign-in codes sent, once they're too old to matter. */
    dropOldCodeRequests: () => codeLimits(db).dropOld(),

    /**
     * What has expired and is only clutter (and old codes and tokens are better gone): sign-in
     * codes, sessions, team invites and staff passkey challenges past their time.
     */
    async dropExpired(): Promise<{
      codes: number;
      sessions: number;
      invites: number;
      confirmations: number;
    }> {
      const now = new Date();
      const [codes, ended, invites, confirmations] = await Promise.all([
        db.delete(verifications).where(lt(verifications.expiresAt, now)).returning({
          id: verifications.id,
        }),
        db.delete(sessions).where(lt(sessions.expiresAt, now)).returning({ id: sessions.id }),
        db.delete(businessInvites).where(lt(businessInvites.expiresAt, now)).returning({
          id: businessInvites.id,
        }),
        db.delete(staffConfirmations).where(lt(staffConfirmations.expiresAt, now)).returning({
          id: staffConfirmations.id,
        }),
      ]);
      return {
        codes: codes.length,
        sessions: ended.length,
        invites: invites.length,
        confirmations: confirmations.length,
      };
    },

    /** Handled webhook IDs older than 30 days: no sender retries that long. */
    async dropOldWebhookEvents(days = 30): Promise<number> {
      const cutoff = new Date(Date.now() - days * 24 * 60 * 60_000);
      const rows = await db
        .delete(webhookEvents)
        .where(lt(webhookEvents.createdAt, cutoff))
        .returning({ id: webhookEvents.eventId });
      return rows.length;
    },

    /** Profile views past the 30 days job seekers see (D-43). */
    async dropOldProfileViews(days = 30): Promise<number> {
      const cutoff = new Date(Date.now() - days * 24 * 60 * 60_000).toISOString().slice(0, 10);
      const rows = await db
        .delete(profileViews)
        .where(lt(profileViews.day, cutoff))
        .returning({ day: profileViews.day });
      return rows.length;
    },

    /** Share link visits past the 30 days job seekers see (D-49). */
    async dropOldShareLinkVisits(days = 30): Promise<number> {
      const cutoff = new Date(Date.now() - days * 24 * 60 * 60_000).toISOString().slice(0, 10);
      const rows = await db
        .delete(shareLinkVisits)
        .where(lt(shareLinkVisits.day, cutoff))
        .returning({ day: shareLinkVisits.day });
      return rows.length;
    },

    /** Stored answers for idempotent retries last a day. */
    async dropExpiredIdempotencyKeys(): Promise<number> {
      const rows = await db
        .delete(idempotencyKeys)
        .where(lt(idempotencyKeys.expiresAt, new Date()))
        .returning({ key: idempotencyKeys.key });
      return rows.length;
    },
  };
}
