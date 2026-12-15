/**
 * D-72: job roles are kept in the database and managed in the admin portal. Every test here adds
 * roles of its own and changes only those: the roles other files use are never touched.
 */
import { schema } from "@salonstaff/db";
import { and, eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { postJob, profileInput, salonOwner, seekerWithProfile, uid } from "./fixtures";
import { createTestApp, withDb } from "./helpers";
import { admin, staffMember } from "./staff";

type Role = {
  value: string;
  label: string;
  slug: string;
  group: string;
  popular: boolean;
  retired: boolean;
};
type AdminRole = Role & { live_jobs: number; jobs: number; profiles: number };
type Problem = { code: string; errors?: { path: string; message: string }[] };
type JobsPath =
  | { kind: "landing"; role: string | null; heading: string; path: string; jobs: { total: number } }
  | { kind: "redirect"; redirect: string };

const get = async <T>(app: ReturnType<typeof createTestApp>, path: string) => {
  const response = await app.call(path);
  return { status: response.status, body: (await response.json()) as T };
};

const byPath = (app: ReturnType<typeof createTestApp>, path: string) =>
  get<JobsPath>(app, `/v1/jobs/by-path?path=${encodeURIComponent(path)}`);

/** A role of the test's own, added by an owner. */
async function newRole(owner: { email: string }, overrides: Record<string, unknown> = {}) {
  const id = uid();
  const added = await admin<AdminRole>(owner, "POST", "/job-roles", {
    label: `Test Role ${id}`,
    slug: `test-role-${id}`,
    group: "beauty",
    ...overrides,
  });
  expect(added.status).toBe(201);
  return added.body;
}

describe("job roles", () => {
  it("has the roles that were built in, the same on the site and on /v1/me", async () => {
    const app = createTestApp();
    const site = await get<{ roles: Role[] }>(app, "/v1/site/job-roles");
    expect(site.status).toBe(200);
    expect(site.body.roles).toContainEqual({
      value: "stylist",
      label: "Hairdresser / Stylist",
      slug: "hairdresser",
      group: "hair",
      popular: true,
      retired: false,
    });
    const sam = await app.person("Sam");
    const me = await sam.api<{ jobRoles: Role[] }>("GET", "/v1/me");
    expect(me.body.jobRoles).toContainEqual(site.body.roles.find((r) => r.value === "colourist"));
  });

  it("lets an owner add a role that's offered straight away, audited", async () => {
    const app = createTestApp();
    const owner = await staffMember("owner");
    const role = await newRole(owner, { label: `Hair Extensions ${uid()}`, popular: true });
    expect(role.value).toMatch(/^hair_extensions_[a-z0-9]+$/);
    expect(role).toMatchObject({ retired: false, popular: true, live_jobs: 0, profiles: 0 });

    const site = await get<{ roles: Role[] }>(app, "/v1/site/job-roles");
    expect(site.body.roles.at(-1)?.value).toBe(role.value);

    const { owner: salon } = await salonOwner(app);
    await postJob(salon, { role: role.value });
    const seeker = await app.person("Jess");
    const saved = await seeker.api("PUT", "/v1/me/profile", profileInput({ roles: [role.value] }));
    expect(saved.status).toBe(200);

    const landing = await byPath(app, `/jobs/${role.slug}`);
    expect(landing.body).toMatchObject({
      kind: "landing",
      role: role.value,
      heading: `${role.label} jobs in Australia`,
      jobs: { total: 1 },
    });

    const audited = await withDb((db) =>
      db
        .select()
        .from(schema.auditLog)
        .where(
          and(
            eq(schema.auditLog.action, "job_role.added"),
            eq(schema.auditLog.targetId, role.value),
          ),
        ),
    );
    expect(audited).toHaveLength(1);
    expect(audited[0]?.actorId).toBe(owner.id);
  });

  it("keeps a role's old address as a 301 when its slug changes, and never gives it to another role", async () => {
    const app = createTestApp();
    const owner = await staffMember("owner");
    const role = await newRole(owner);
    const moved = `${role.slug}-new`;

    const changed = await admin<AdminRole>(owner, "PATCH", `/job-roles/${role.value}`, {
      slug: moved,
    });
    expect(changed.status).toBe(200);
    expect(changed.body.slug).toBe(moved);

    expect((await byPath(app, `/jobs/${role.slug}`)).body).toEqual({
      kind: "redirect",
      redirect: `/jobs/${moved}`,
    });
    expect((await byPath(app, `/jobs/${role.slug}/new-south-wales`)).body).toEqual({
      kind: "redirect",
      redirect: `/jobs/${moved}/new-south-wales`,
    });
    // An old slug with a state's code (D-74): straight to both new ones.
    expect((await byPath(app, `/jobs/${role.slug}/nsw`)).body).toEqual({
      kind: "redirect",
      redirect: `/jobs/${moved}/new-south-wales`,
    });
    expect((await byPath(app, `/jobs/${moved}`)).body).toMatchObject({
      kind: "landing",
      path: `/jobs/${moved}`,
    });

    // The old slug stays this role's: another can't have it, but this one can go back to it.
    const id = uid();
    const taken = await admin<Problem>(owner, "POST", "/job-roles", {
      label: `Another ${id}`,
      slug: role.slug,
      group: "hair",
    });
    expect(taken.status).toBe(400);
    expect(taken.body.errors?.[0]?.path).toBe("slug");
    const back = await admin<AdminRole>(owner, "PATCH", `/job-roles/${role.value}`, {
      slug: role.slug,
    });
    expect(back.status).toBe(200);
    expect((await byPath(app, `/jobs/${moved}`)).body).toEqual({
      kind: "redirect",
      redirect: `/jobs/${role.slug}`,
    });
  });

  it("refuses a slug that's a state's, or isn't a slug", async () => {
    const owner = await staffMember("owner");
    for (const slug of ["vic", "Bad Slug", "two--hyphens"]) {
      const refused = await admin<Problem>(owner, "POST", "/job-roles", {
        label: `Test ${uid()}`,
        slug,
        group: "hair",
      });
      expect(refused.status, slug).toBe(400);
      expect(refused.body.errors?.[0]?.path, slug).toBe("slug");
    }
    // Nor one the built-in roles have.
    const theirs = await admin<Problem>(owner, "POST", "/job-roles", {
      label: `Test ${uid()}`,
      slug: "hairdresser",
      group: "hair",
    });
    expect(theirs.status).toBe(400);
  });

  it("retires a role: no longer offered for new jobs or profiles, kept where it's used", async () => {
    const app = createTestApp();
    const owner = await staffMember("owner");
    const role = await newRole(owner);
    const { owner: salon } = await salonOwner(app);
    const job = await postJob(salon, { role: role.value });
    const jess = await seekerWithProfile(app, "Jess");
    const withRole = profileInput({ roles: [role.value, "colourist"] });
    expect((await jess.api("PUT", "/v1/me/profile", withRole)).status).toBe(200);

    const retired = await admin<AdminRole>(owner, "PATCH", `/job-roles/${role.value}`, {
      retired: true,
    });
    expect(retired.status).toBe(200);
    expect(retired.body).toMatchObject({ retired: true, live_jobs: 1, jobs: 1, profiles: 1 });
    const site = await get<{ roles: Role[] }>(app, "/v1/site/job-roles");
    expect(site.body.roles.find((r) => r.value === role.value)?.retired).toBe(true);

    // Not for a new job or another profile.
    const newJob = await salon.api<Problem>("POST", salon.at("/jobs"), {
      title: `Therapist ${uid()}`,
      role: role.value,
      employmentType: "full_time",
      suburb: "Surry Hills",
      state: "NSW",
      postcode: "2010",
      description: "A friendly salon looking for someone to join the team. Full column of clients.",
    });
    expect(newJob.status).toBe(400);
    expect(newJob.body.errors?.[0]?.path).toBe("role");
    const sam = await app.person("Sam");
    const samsProfile = await sam.api<Problem>(
      "PUT",
      "/v1/me/profile",
      profileInput({ roles: [role.value] }),
    );
    expect(samsProfile.status).toBe(400);
    expect(samsProfile.body.errors?.[0]?.path).toBe("roles");

    // Kept where it's already used: the job can be changed, the profile saved again.
    const edited = await salon.api("PATCH", salon.at(`/jobs/${job.id}`), {
      title: `Renamed ${uid()}`,
    });
    expect(edited.status).toBe(200);
    expect((await jess.api("PUT", "/v1/me/profile", withRole)).status).toBe(200);
    // Its page stays.
    expect((await byPath(app, `/jobs/${role.slug}`)).body).toMatchObject({ kind: "landing" });

    // Restored, it's offered again.
    const restored = await admin<AdminRole>(owner, "PATCH", `/job-roles/${role.value}`, {
      retired: false,
    });
    expect(restored.body.retired).toBe(false);
    expect(
      (await sam.api("PUT", "/v1/me/profile", profileInput({ roles: [role.value] }))).status,
    ).toBe(200);
  });

  it("refuses a role that doesn't exist, and a page for one", async () => {
    const app = createTestApp();
    const { owner: salon } = await salonOwner(app);
    const posted = await salon.api<Problem>("POST", salon.at("/jobs"), {
      title: `Therapist ${uid()}`,
      role: "no_such_role",
      employmentType: "full_time",
      suburb: "Surry Hills",
      state: "NSW",
      postcode: "2010",
      description: "A friendly salon looking for someone to join the team. Full column of clients.",
    });
    expect(posted.status).toBe(400);
    expect((await byPath(app, "/jobs/no-such-role")).status).toBe(404);
  });

  it("reorders only with every role named once", async () => {
    const owner = await staffMember("owner");
    const list = await admin<{ data: AdminRole[] }>(owner, "GET", "/job-roles");
    const values = list.body.data.map((r) => r.value);
    const reversed = [...values].reverse();
    // Dry runs: the real order is what the website shows while other tests run.
    const dry = await admin<{ data: AdminRole[] }>(owner, "PUT", "/job-roles/order?dry_run=true", {
      values: reversed,
    });
    expect(dry.status).toBe(200);
    expect(dry.body.data.map((r) => r.value)).toEqual(reversed);
    const missing = await admin<Problem>(owner, "PUT", "/job-roles/order?dry_run=true", {
      values: values.slice(1),
    });
    expect(missing.status).toBe(409);
  });

  it("is an owner's to change: other staff only see it", async () => {
    const support = await staffMember("support");
    expect((await admin(support, "GET", "/job-roles")).status).toBe(200);
    const added = await admin(support, "POST", "/job-roles", {
      label: `Test ${uid()}`,
      slug: `test-${uid()}`,
      group: "hair",
    });
    expect(added.status).toBe(403);
    expect((await admin(support, "PATCH", "/job-roles/stylist", { label: "Nope" })).status).toBe(
      403,
    );
  });
});
