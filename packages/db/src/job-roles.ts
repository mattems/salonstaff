/**
 * Job roles (D-72): anyone may read them (`jobRoles(db)`); only the back office changes them
 * (`backOffice(db).jobRoles`). Nothing is ever deleted: a role staff no longer want is retired.
 */
import { type JobRoleGroup, type JobRoleInfo, roleSlugProblem, slugify } from "@salonstaff/shared";
import { asc, count, eq, inArray, max, sql } from "drizzle-orm";
import { type Actor, type Executor, recordAudit } from "./audit";
import type { Db } from "./index";
import { jobRoleSlugs, jobs, salons, seekerProfiles, jobRoles as table } from "./schema";
import { liveJob } from "./visibility";

type JobRoleRow = typeof table.$inferSelect;

const infoOf = (row: JobRoleRow): JobRoleInfo => ({
  value: row.value,
  label: row.label,
  slug: row.slug,
  group: row.group,
  popular: row.popular,
  retired: row.retiredAt !== null,
});

/** Every role, retired ones too, in the order staff set. */
export async function readJobRoles(db: Executor): Promise<JobRoleInfo[]> {
  const rows = await db.select().from(table).orderBy(asc(table.position), asc(table.label));
  return rows.map(infoOf);
}

export function jobRoles(db: Executor) {
  return {
    list: () => readJobRoles(db),

    /**
     * The role a /jobs/{slug} address is for, by any slug it has had. When `slug` isn't the
     * role's current one, the address answers with a 301 to the current one.
     */
    async bySlug(slug: string): Promise<JobRoleInfo | null> {
      const [row] = await db
        .select({ role: table })
        .from(jobRoleSlugs)
        .innerJoin(table, eq(jobRoleSlugs.role, table.value))
        .where(eq(jobRoleSlugs.slug, slug))
        .limit(1);
      return row ? infoOf(row.role) : null;
    },

    /**
     * Of `values`, those that can't be chosen: not a role at all, or retired and not among
     * `kept` (what the job or profile has already, which it may keep).
     */
    async unoffered(values: readonly string[], kept: readonly string[] = []): Promise<string[]> {
      if (values.length === 0) return [];
      const rows = await db
        .select({ value: table.value, retiredAt: table.retiredAt })
        .from(table)
        .where(inArray(table.value, [...values]));
      const found = new Map(rows.map((r) => [r.value, r.retiredAt]));
      return values.filter((v) => {
        if (!found.has(v)) return true;
        return found.get(v) !== null && !kept.includes(v);
      });
    },
  };
}

/** A change staff can't make, said in words for the field it's about. */
export class JobRoleError extends Error {
  constructor(
    readonly field: "label" | "slug" | "order",
    message: string,
  ) {
    super(message);
  }
}

export interface JobRoleUsage {
  /** Live jobs with the role now. */
  liveJobs: number;
  /** Every job that has had it, drafts and closed ones too. */
  jobs: number;
  /** Job seekers' profiles that list it. */
  profiles: number;
}

export interface NewJobRole {
  label: string;
  slug: string;
  group: JobRoleGroup;
  popular: boolean;
}

/** Left out (or undefined) keeps a field. */
export type JobRoleChanges = {
  [K in keyof (NewJobRole & { retired: boolean })]?:
    | (NewJobRole & { retired: boolean })[K]
    | undefined;
};

/** A value for a new role, from its label: what jobs and profiles will store, for good. */
function valueFor(label: string, taken: ReadonlySet<string>): string {
  let base = slugify(label, 50).replace(/-/g, "_") || "role";
  if (!/^[a-z]/.test(base)) base = `role_${base}`;
  let value = base;
  for (let n = 2; taken.has(value); n++) value = `${base}_${n}`;
  return value;
}

function checkLabel(label: string) {
  if (!label.trim()) throw new JobRoleError("label", "Give the role a name");
}

function checkSlug(slug: string) {
  const problem = roleSlugProblem(slug);
  if (problem) throw new JobRoleError("slug", problem);
}

/** Who else has, or had, `slug`: null when it's free or already this role's. */
async function slugHolder(tx: Executor, slug: string, role?: string) {
  const [held] = await tx
    .select({ role: jobRoleSlugs.role, label: table.label })
    .from(jobRoleSlugs)
    .innerJoin(table, eq(jobRoleSlugs.role, table.value))
    .where(eq(jobRoleSlugs.slug, slug))
    .limit(1);
  return held && held.role !== role ? held : null;
}

function slugTaken(slug: string, holder: { label: string }) {
  return new JobRoleError(
    "slug",
    `/jobs/${slug} is ${holder.label}'s, now or before: its old addresses still lead there`,
  );
}

/** The back office's side: only `backOffice(db).jobRoles` hands this out. */
export function jobRolesOffice(db: Db) {
  /** Changes are made one at a time, so two can't both take a slug or a place in the order. */
  const lock = (tx: Executor) =>
    tx.execute(sql`select pg_advisory_xact_lock(hashtext('job_roles'))`);

  return {
    list: () => readJobRoles(db),

    /** How much each role is used, by value: what staff check before retiring one. */
    async usage(): Promise<Map<string, JobRoleUsage>> {
      const [all, live, profiles] = await Promise.all([
        db.select({ role: jobs.role, n: count() }).from(jobs).groupBy(jobs.role),
        db
          .select({ role: jobs.role, n: count() })
          .from(jobs)
          .innerJoin(salons, eq(salons.id, jobs.salonId))
          .where(liveJob())
          .groupBy(jobs.role),
        db.execute<{ role: string; n: number }>(
          sql`select r.value as role, count(*)::int as n
              from ${seekerProfiles}, jsonb_array_elements_text(${seekerProfiles.roles}) as r(value)
              group by r.value`,
        ),
      ]);
      const usage = new Map<string, JobRoleUsage>();
      const of = (role: string) => {
        let u = usage.get(role);
        if (!u) {
          u = { liveJobs: 0, jobs: 0, profiles: 0 };
          usage.set(role, u);
        }
        return u;
      };
      for (const r of all) of(r.role).jobs = Number(r.n);
      for (const r of live) of(r.role).liveJobs = Number(r.n);
      for (const r of profiles.rows) of(r.role).profiles = Number(r.n);
      return usage;
    },

    /** Adds a role at the end of the list. Audited as `job_role.added`. */
    async add(role: NewJobRole, actor: Actor): Promise<JobRoleInfo> {
      const label = role.label.trim();
      checkLabel(label);
      checkSlug(role.slug);
      return db.transaction(async (tx) => {
        await lock(tx);
        const holder = await slugHolder(tx, role.slug);
        if (holder) throw slugTaken(role.slug, holder);
        const existing = await tx.select({ value: table.value }).from(table);
        const value = valueFor(label, new Set(existing.map((r) => r.value)));
        const [last] = await tx.select({ position: max(table.position) }).from(table);
        const [row] = await tx
          .insert(table)
          .values({
            value,
            label,
            slug: role.slug,
            group: role.group,
            popular: role.popular,
            position: (last?.position ?? 0) + 1,
          })
          .returning();
        if (!row) throw new Error("The role wasn't added");
        await tx.insert(jobRoleSlugs).values({ slug: role.slug, role: value });
        const after = infoOf(row);
        await recordAudit(tx, actor, {
          action: "job_role.added",
          targetType: "job_role",
          targetId: value,
          after,
        });
        return after;
      });
    },

    /**
     * Changes a role's label, slug, group, whether it's popular, or retires or restores it. A new
     * slug keeps the old one as a 301 to it. Audited as `job_role.changed`. Null: no such role.
     */
    async change(value: string, changes: JobRoleChanges, actor: Actor) {
      const label = changes.label?.trim();
      if (label !== undefined) checkLabel(label);
      if (changes.slug !== undefined) checkSlug(changes.slug);
      return db.transaction(async (tx) => {
        await lock(tx);
        const [current] = await tx.select().from(table).where(eq(table.value, value)).limit(1);
        if (!current) return null;
        if (changes.slug !== undefined && changes.slug !== current.slug) {
          const holder = await slugHolder(tx, changes.slug, value);
          if (holder) throw slugTaken(changes.slug, holder);
          await tx
            .insert(jobRoleSlugs)
            .values({ slug: changes.slug, role: value })
            .onConflictDoNothing();
        }
        const retiredAt =
          changes.retired === undefined
            ? current.retiredAt
            : changes.retired
              ? (current.retiredAt ?? new Date())
              : null;
        const [row] = await tx
          .update(table)
          .set({
            ...(label === undefined ? {} : { label }),
            ...(changes.slug === undefined ? {} : { slug: changes.slug }),
            ...(changes.group === undefined ? {} : { group: changes.group }),
            ...(changes.popular === undefined ? {} : { popular: changes.popular }),
            retiredAt,
          })
          .where(eq(table.value, value))
          .returning();
        if (!row) return null;
        const before = infoOf(current);
        const after = infoOf(row);
        await recordAudit(tx, actor, {
          action: "job_role.changed",
          targetType: "job_role",
          targetId: value,
          before,
          after,
        });
        return after;
      });
    },

    /**
     * Puts the roles in the order given, which must name every role once. Audited as
     * `job_roles.reordered`. Returns them all, after.
     */
    async reorder(values: readonly string[], actor: Actor): Promise<JobRoleInfo[]> {
      return db.transaction(async (tx) => {
        await lock(tx);
        const before = await readJobRoles(tx);
        const known = new Set(before.map((r) => r.value));
        if (
          values.length !== known.size ||
          new Set(values).size !== values.length ||
          values.some((v) => !known.has(v))
        ) {
          throw new JobRoleError(
            "order",
            "The order must name every role once: someone may have added one since you loaded the list",
          );
        }
        for (const [i, value] of values.entries()) {
          await tx
            .update(table)
            .set({ position: i + 1 })
            .where(eq(table.value, value));
        }
        const after = await readJobRoles(tx);
        await recordAudit(tx, actor, {
          action: "job_roles.reordered",
          targetType: "job_role",
          before: before.map((r) => r.value),
          after: after.map((r) => r.value),
        });
        return after;
      });
    },
  };
}
