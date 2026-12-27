/**
 * New-job pushes (D-48): who to tell when a job first goes live. The rule is `matchesNewJob` in
 * shared; this finds the people it could be true for, with the phones to push to.
 */
import { boundingBox, type JobRole, matchesNewJob, NEW_JOB_ALERTS } from "@salonstaff/shared";
import { and, asc, between, eq, inArray, isNull, sql } from "drizzle-orm";
import type { Db } from "./index";
import type { PushDevice } from "./push";
import { jobs, postcodes, pushDevices, salons, seekerProfiles, users } from "./schema";
import { type JobWithSalon, liveJob } from "./visibility";

/** The furthest anyone can say they'd travel (`seekerProfileDetails.travelKm`). */
const FURTHEST_KM = 500;

export interface NewJobAlert extends JobWithSalon {
  /** Nearest first, at most `NEW_JOB_ALERTS.maxPeople`. */
  people: { userId: string; devices: PushDevice[] }[];
}

export function jobAlerts(db: Db) {
  return {
    /**
     * The job seekers to push a newly live job to: open to work, with its role among theirs,
     * within their travel distance of it (their postcode's centre to the job's suburb's), with
     * the app on a phone and "New jobs near you" pushes not switched off. Never the salon's own
     * team, anyone who hid their profile from the salon or blocked it, or a banned account.
     * Null when the job isn't live (a suspended salon's, say) or has no place on the map.
     */
    async forNewJob(jobId: string): Promise<NewJobAlert | null> {
      const [row] = await db
        .select({ job: jobs, salon: salons })
        .from(jobs)
        .innerJoin(salons, eq(salons.id, jobs.salonId))
        .where(and(eq(jobs.id, jobId), liveJob()));
      if (!row || row.job.latitude === null || row.job.longitude === null) return null;
      const { job } = row;
      const at = { latitude: job.latitude as number, longitude: job.longitude as number };
      const box = boundingBox(at, FURTHEST_KM);
      const distance = sql<number>`(12742 * asin(least(1, sqrt(
        power(sin(radians(${postcodes.latitude} - ${at.latitude}) / 2), 2)
        + cos(radians(${at.latitude})) * cos(radians(${postcodes.latitude}))
          * power(sin(radians(${postcodes.longitude} - ${at.longitude}) / 2), 2)))))`;
      const candidates = await db
        .select({
          userId: seekerProfiles.userId,
          openToWork: seekerProfiles.openToWork,
          roles: seekerProfiles.roles,
          travelKm: seekerProfiles.travelKm,
          distanceKm: distance,
        })
        .from(seekerProfiles)
        .innerJoin(users, eq(users.id, seekerProfiles.userId))
        .innerJoin(postcodes, eq(postcodes.postcode, seekerProfiles.postcode))
        .where(
          and(
            eq(seekerProfiles.openToWork, true),
            sql`${seekerProfiles.roles} @> ${JSON.stringify([job.role satisfies JobRole])}::jsonb`,
            isNull(users.suspendedAt),
            between(postcodes.latitude, box.south, box.north),
            between(postcodes.longitude, box.west, box.east),
            sql`exists (select 1 from push_devices d where d.user_id = ${seekerProfiles.userId})`,
            sql`not exists (select 1 from notification_preferences n where n.user_id = ${seekerProfiles.userId} and n.topic = 'new_jobs' and n.push = false)`,
            sql`not exists (select 1 from salon_members m where m.user_id = ${seekerProfiles.userId} and m.salon_id = ${job.salonId})`,
            sql`not exists (select 1 from seeker_hidden_salons h where h.user_id = ${seekerProfiles.userId} and h.salon_id = ${job.salonId})`,
            sql`not exists (select 1 from salon_blocked_seekers b where b.seeker_id = ${seekerProfiles.userId} and b.salon_id = ${job.salonId})`,
          ),
        )
        .orderBy(asc(distance))
        // More than will be told, since the rule (each person's own distance) is applied below.
        .limit(NEW_JOB_ALERTS.maxPeople * 4);
      const matched = candidates
        .filter((person) => matchesNewJob(job, person))
        .slice(0, NEW_JOB_ALERTS.maxPeople);
      if (matched.length === 0) return { ...row, people: [] };
      const phones = await db
        .select({
          userId: pushDevices.userId,
          platform: pushDevices.platform,
          token: pushDevices.token,
          sandbox: pushDevices.sandbox,
        })
        .from(pushDevices)
        .where(
          inArray(
            pushDevices.userId,
            matched.map((person) => person.userId),
          ),
        );
      return {
        ...row,
        people: matched.map(({ userId }) => ({
          userId,
          devices: phones
            .filter((phone) => phone.userId === userId)
            .map(({ platform, token, sandbox }) => ({ platform, token, sandbox })),
        })),
      };
    },
  };
}
