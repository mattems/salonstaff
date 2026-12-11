import { describe, expect, it } from "vitest";
import { APPLY, postJob, readySeeker, salonOwner, verifyAbn } from "./fixtures";
import { createTestApp } from "./helpers";

type App = ReturnType<typeof createTestApp>;

interface Applicants {
  items: { id: string; status: string }[];
  counts: Record<string, number>;
}

/** A salon with a live job, and a verified job seeker who applied to it. */
async function applied(app: App, overrides: { visibility?: "hidden" | "salons" } = {}) {
  const { owner, salon } = await salonOwner(app);
  const job = await postJob(owner);
  const seeker = await readySeeker(app);
  if (overrides.visibility) {
    const set = await seeker.api("PATCH", "/v1/me/profile/settings", {
      visibility: overrides.visibility,
    });
    expect(set.status).toBe(200);
  }
  const sent = await seeker.api<{ id: string }>("POST", `/v1/jobs/${job.id}/apply`, APPLY);
  expect(sent.status).toBe(201);
  const me = await seeker.api<{ id: string }>("GET", "/v1/me");
  return { owner, salon, job, seeker, applicationId: sent.body.id, seekerId: me.body.id };
}

describe("withdrawing an application (D-27)", () => {
  it("takes it away from the salon, tells them, and keeps it in the applicant's list", async () => {
    const app = createTestApp();
    const { owner, job, seeker, applicationId } = await applied(app);
    const before = app.sent.length;

    // A dry run changes nothing.
    const dry = await seeker.api<{ status: string }>(
      "POST",
      `/v1/me/applications/${applicationId}/withdraw?dry_run=true`,
    );
    expect(dry.status).toBe(200);
    expect(dry.body.status).toBe("withdrawn");
    expect(app.sent).toHaveLength(before);
    expect(
      (await owner.api<Applicants>("GET", owner.at(`/jobs/${job.id}/applicants`))).body.items,
    ).toHaveLength(1);

    const withdrawn = await seeker.api<{ id: string; status: string }>(
      "POST",
      `/v1/me/applications/${applicationId}/withdraw`,
    );
    expect(withdrawn.status).toBe(200);
    expect(withdrawn.body).toMatchObject({ id: applicationId, status: "withdrawn" });
    expect(app.sent.find((m) => m.to === owner.email && /withdrew/.test(m.subject))).toBeTruthy();

    // Twice is fine, and doesn't tell them again.
    const notices = app.sent.length;
    expect((await seeker.api("POST", `/v1/me/applications/${applicationId}/withdraw`)).status).toBe(
      200,
    );
    expect(app.sent).toHaveLength(notices);

    // The applicant still sees it, withdrawn.
    const mine = await seeker.api<{ items: { id: string; status: string }[] }>(
      "GET",
      "/v1/me/applications",
    );
    expect(mine.body.items).toEqual([
      expect.objectContaining({ id: applicationId, status: "withdrawn" }),
    ]);

    // The salon doesn't: not in the job's applicants, the salon-wide list, its counts or the job's count.
    const forJob = await owner.api<Applicants>("GET", owner.at(`/jobs/${job.id}/applicants`));
    expect(forJob.body.items).toEqual([]);
    const all = await owner.api<Applicants>("GET", owner.at("/applicants"));
    expect(all.body.items.map((a) => a.id)).not.toContain(applicationId);
    expect(all.body.counts).not.toHaveProperty("withdrawn");
    const jobs = await owner.api<{ items: { id: string; applicants: number }[] }>(
      "GET",
      owner.at("/jobs"),
    );
    expect(jobs.body.items.find((j) => j.id === job.id)?.applicants).toBe(0);
    const status = await owner.api("PATCH", owner.at(`/applications/${applicationId}`), {
      status: "shortlisted",
    });
    expect(status.status).toBe(404);
  });

  it("can apply again: the same application comes back as new, and the salon is told", async () => {
    const app = createTestApp();
    const { owner, job, seeker, applicationId } = await applied(app);
    await seeker.api("POST", `/v1/me/applications/${applicationId}/withdraw`);
    const ad = await seeker.api<{ viewer: { canApply: boolean; applied: boolean } }>(
      "GET",
      `/v1/jobs/by-path?path=${encodeURIComponent(job.path)}`,
    );
    expect(ad.body.viewer).toMatchObject({ canApply: true, applied: false });

    const before = app.sent.length;
    const again = await seeker.api<{ id: string; status: string }>(
      "POST",
      `/v1/jobs/${job.id}/apply`,
      { ...APPLY, coverNote: "Changed my mind!" },
    );
    expect(again.status).toBe(201);
    expect(again.body).toMatchObject({ id: applicationId, status: "submitted" });
    expect(
      app.sent
        .slice(before)
        .some((m) => m.to === owner.email && m.subject.includes("New applicant")),
    ).toBe(true);

    const forJob = await owner.api<{ items: { id: string; status: string; coverNote: string }[] }>(
      "GET",
      owner.at(`/jobs/${job.id}/applicants`),
    );
    expect(forJob.body.items).toEqual([
      expect.objectContaining({ id: applicationId, coverNote: "Changed my mind!" }),
    ]);
    // Once is enough: a second application while this one stands is refused.
    expect((await seeker.api("POST", `/v1/jobs/${job.id}/apply`, APPLY)).status).toBe(409);
    const mine = await seeker.api<{ items: unknown[] }>("GET", "/v1/me/applications");
    expect(mine.body.items).toHaveLength(1);
  });

  it("takes back the access applying gave to a hidden profile", async () => {
    const app = createTestApp();
    const { owner, salon, seeker, applicationId, seekerId } = await applied(app, {
      visibility: "hidden",
    });
    expect((await owner.api("GET", owner.at(`/candidates/${seekerId}`))).status).toBe(200);
    await seeker.api("POST", `/v1/me/applications/${applicationId}/withdraw`);
    // A salon whose ABN isn't verified reaches only the people who applied (S-03).
    const unverified = await owner.api<{ detail: string }>(
      "GET",
      owner.at(`/candidates/${seekerId}`),
    );
    expect(unverified.status).toBe(403);
    expect(unverified.body.detail).toBe("Verify your ABN to contact people who haven't applied");
    // Verified, their hidden profile is still shut to it.
    await verifyAbn(salon.id);
    expect((await owner.api("GET", owner.at(`/candidates/${seekerId}`))).status).toBe(404);
  });

  it("takes the application itself away from the salon (T-01)", async () => {
    const app = createTestApp();
    const { owner, seeker, applicationId } = await applied(app);
    expect((await owner.api("GET", owner.at(`/applications/${applicationId}`))).status).toBe(200);
    await seeker.api("POST", `/v1/me/applications/${applicationId}/withdraw`);
    const gone = await owner.api("GET", owner.at(`/applications/${applicationId}`));
    expect(gone.status).toBe(404);
    expect(JSON.stringify(gone.body)).not.toContain(seeker.email);
  });

  it("makes them someone the salon writes to cold again (T-03)", async () => {
    const app = createTestApp();
    const { owner, salon, seeker, applicationId, seekerId } = await applied(app);
    await verifyAbn(salon.id);
    const write = (body: string) =>
      owner.api("POST", owner.at(`/candidates/${seekerId}/messages`), { body });
    await seeker.api("POST", `/v1/me/applications/${applicationId}/withdraw`);
    // Withdrawn, they haven't applied here: once a day, as for anyone who hasn't.
    expect((await write("Sorry to see you go. Still keen to chat?")).status).toBe(201);
    expect((await write("Just checking you got that?")).status).toBe(429);
    // A dry run meets the same limit (B-7).
    const tried = await owner.api(
      "POST",
      owner.at(`/candidates/${seekerId}/messages?dry_run=true`),
      {
        body: "Just checking you got that?",
      },
    );
    expect(tried.status).toBe(429);
  });

  it("can't be done once it's decided, or by anyone else", async () => {
    const app = createTestApp();
    const { owner, seeker, applicationId } = await applied(app);
    const other = await readySeeker(app, "Other");
    expect((await other.api("POST", `/v1/me/applications/${applicationId}/withdraw`)).status).toBe(
      404,
    );
    expect((await owner.api("POST", `/v1/me/applications/${applicationId}/withdraw`)).status).toBe(
      403,
    );

    // Salons can't set it either.
    const set = await owner.api("PATCH", owner.at(`/applications/${applicationId}`), {
      status: "withdrawn",
    });
    expect(set.status).toBe(400);

    expect(
      (await owner.api("PATCH", owner.at(`/applications/${applicationId}`), { status: "hired" }))
        .status,
    ).toBe(200);
    const late = await seeker.api<{ code: string; detail: string }>(
      "POST",
      `/v1/me/applications/${applicationId}/withdraw`,
    );
    expect(late.status).toBe(409);
    expect(late.body.detail).toContain("hired");
  });
});
