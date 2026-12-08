import { LIMITS } from "@salonstaff/shared";
import { describe, expect, it } from "vitest";
import {
  APPLY,
  addMobile,
  legacySeeker,
  postJob,
  profileInput,
  readySeeker,
  salonOwner,
} from "./fixtures";
import { createTestApp } from "./helpers";

interface JobAd {
  kind: "job";
  closed: boolean;
  viewer: {
    applied: boolean;
    saved: boolean;
    canApply: boolean;
    blocker: string | null;
    reason: string | null;
  } | null;
}

describe("applying for a job", () => {
  it("is blocked until the person has a profile and a mobile, and ticks the work-rights box", async () => {
    const app = createTestApp();
    const { owner } = await salonOwner(app);
    const job = await postJob(owner);

    const signedOut = await app.call(`/v1/jobs/${job.id}/apply`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(APPLY),
    });
    expect(signedOut.status).toBe(401);

    const person = await app.person("Applicant");
    const noProfile = await person.api<{ code: string }>("POST", `/v1/jobs/${job.id}/apply`, APPLY);
    expect(noProfile.status).toBe(403);
    expect(noProfile.body.code).toBe("cannot_apply");

    const seeker = await legacySeeker(app, "NoMobile");
    const ad = await seeker.api<JobAd>("GET", `/v1/jobs/by-path?path=${job.path}`);
    expect(ad.body.viewer).toMatchObject({ canApply: false, blocker: "mobile" });
    const noMobile = await seeker.api<{ code: string; hint: string }>(
      "POST",
      `/v1/jobs/${job.id}/apply`,
      APPLY,
    );
    expect(noMobile.status).toBe(403);
    expect(noMobile.body.code).toBe("cannot_apply");
    expect(noMobile.body.hint).toContain("/v1/me/mobile");

    // A New Zealand mobile counts (D-08); no ID check is needed.
    await addMobile(
      app,
      seeker,
      `+6421${String(Math.floor(Math.random() * 1e7)).padStart(7, "0")}`,
    );
    const checks = await seeker.api<{ verification: { identity: string } }>("GET", "/v1/me/checks");
    expect(checks.body.verification.identity).toBe("not_started");
    expect(
      (await seeker.api<JobAd>("GET", `/v1/jobs/by-path?path=${job.path}`)).body.viewer,
    ).toMatchObject({ canApply: true, blocker: null });

    // The tick box is required.
    for (const body of [{}, { confirmsWorkRights: false }]) {
      expect((await seeker.api("POST", `/v1/jobs/${job.id}/apply`, body)).status).toBe(400);
    }

    // A dry run checks everything and sends nothing.
    const sentBefore = app.sent.length;
    const dry = await seeker.api("POST", `/v1/jobs/${job.id}/apply?dry_run=true`, APPLY);
    expect(dry.status).toBe(201);
    expect(app.sent).toHaveLength(sentBefore);

    const applied = await seeker.api<{ id: string; status: string }>(
      "POST",
      `/v1/jobs/${job.id}/apply`,
      { ...APPLY, coverNote: "Keen!" },
    );
    expect(applied.status).toBe(201);
    expect(applied.body.id).toMatch(/^app_/);
    expect(applied.body.status).toBe("submitted");
    // The salon owner is told.
    expect(app.sent.find((m) => m.to === owner.email)?.subject).toContain("New applicant");

    const again = await seeker.api<{ code: string }>("POST", `/v1/jobs/${job.id}/apply`, APPLY);
    expect(again.status).toBe(409);
    expect(again.body.code).toBe("conflict");
    expect(
      (await seeker.api<JobAd>("GET", `/v1/jobs/by-path?path=${job.path}`)).body.viewer,
    ).toMatchObject({ applied: true, blocker: "applied" });

    const mine = await seeker.api<{
      items: { id: string; status: string; coverNote: string; job: { id: string } }[];
    }>("GET", "/v1/me/applications");
    expect(mine.body.items).toEqual([
      expect.objectContaining({
        id: applied.body.id,
        coverNote: "Keen!",
        job: expect.objectContaining({ id: job.id }),
      }),
    ]);
  });

  it("refuses your own salon's jobs but not others' (D-41), and jobs that need a verified qualification", async () => {
    const app = createTestApp();
    const { owner } = await salonOwner(app);
    const job = await postJob(owner, { requireQualification: true });
    // A manager elsewhere who is also looking for work.
    const { owner: other } = await salonOwner(app);
    const theirs = await postJob(other);
    await addMobile(app, other);
    expect((await other.api("PUT", "/v1/me/profile", profileInput())).status).toBe(200);
    const own = await other.api<JobAd>("GET", `/v1/jobs/by-path?path=${theirs.path}`);
    expect(own.body.viewer).toMatchObject({ canApply: false, blocker: "own_salon" });
    expect(
      (await other.api<{ code: string }>("POST", `/v1/jobs/${theirs.id}/apply`, APPLY)).body.code,
    ).toBe("forbidden");
    const elsewhere = await postJob(owner);
    expect((await other.api("POST", `/v1/jobs/${elsewhere.id}/apply`, APPLY)).status).toBe(201);

    const seeker = await readySeeker(app);
    const refused = await seeker.api<{ code: string; detail: string }>(
      "POST",
      `/v1/jobs/${job.id}/apply`,
      APPLY,
    );
    expect(refused.status).toBe(403);
    expect(refused.body.detail).toContain("qualification");
  });

  it("refuses closed jobs", async () => {
    const app = createTestApp();
    const { owner } = await salonOwner(app);
    const job = await postJob(owner);
    expect((await owner.api("POST", owner.at(`/jobs/${job.id}/close`))).status).toBe(200);
    const seeker = await readySeeker(app);
    expect((await seeker.api("POST", `/v1/jobs/${job.id}/apply`, APPLY)).status).toBe(404);
    expect(
      (await seeker.api<JobAd>("GET", `/v1/jobs/by-path?path=${job.path}`)).body.viewer,
    ).toMatchObject({ canApply: false, blocker: "closed" });
  });

  it(`stops at ${LIMITS.applicationsPerDay} applications a day`, async () => {
    const app = createTestApp();
    const { owner } = await salonOwner(app);
    const seeker = await readySeeker(app, "Busy");
    const jobs = [];
    for (let i = 0; i <= LIMITS.applicationsPerDay; i++) jobs.push(await postJob(owner));
    for (const job of jobs.slice(0, LIMITS.applicationsPerDay)) {
      expect((await seeker.api("POST", `/v1/jobs/${job.id}/apply`, APPLY)).status).toBe(201);
    }
    const last = jobs.at(-1) as { id: string };
    const limited = await seeker.api<{ code: string }>("POST", `/v1/jobs/${last.id}/apply`, APPLY);
    expect(limited.status).toBe(429);
    expect(limited.body.code).toBe("rate_limited");
  });
});

describe("App Review's account (D-28)", () => {
  it("can apply without a mobile, as the reviewer can't receive an SMS", async () => {
    const reviewEmail = `review-${crypto.randomUUID().slice(0, 8)}@example.test`;
    const review = { APP_REVIEW_EMAIL: reviewEmail, APP_REVIEW_CODE: "246810" };
    const app = createTestApp({ env: review });
    const { owner } = await salonOwner(app);
    const job = await postJob(owner);

    // Signed in by email, with no mobile: it still has the job seeker side (D-41).
    const reviewer = await app.person("Reviewer", { email: reviewEmail, role: "employer" });
    expect((await reviewer.api("PUT", "/v1/me/profile", profileInput())).status).toBe(200);
    const ad = await reviewer.api<JobAd>("GET", `/v1/jobs/by-path?path=${job.path}`);
    expect(ad.body.viewer).toMatchObject({ canApply: true, blocker: null });
    expect((await reviewer.api("POST", `/v1/jobs/${job.id}/apply`, APPLY)).status).toBe(201);

    // Anyone else still needs a mobile.
    const other = await legacySeeker(app, "NotReview");
    const theirs = await other.api<JobAd>("GET", `/v1/jobs/by-path?path=${job.path}`);
    expect(theirs.body.viewer).toMatchObject({ canApply: false, blocker: "mobile" });
  });
});

describe("saving jobs", () => {
  it("saves and unsaves, and keeps closed jobs marked closed", async () => {
    const app = createTestApp();
    const { owner } = await salonOwner(app);
    const job = await postJob(owner);
    const seeker = await app.person("Saver");
    expect(
      (await seeker.api<{ saved: boolean }>("POST", `/v1/jobs/${job.id}/save`)).body.saved,
    ).toBe(true);
    expect((await seeker.api("POST", `/v1/jobs/${job.id}/save`)).status).toBe(200);
    const saved = await seeker.api<{ items: { id: string; closed: boolean }[] }>(
      "GET",
      "/v1/me/saved",
    );
    expect(saved.body.items).toEqual([expect.objectContaining({ id: job.id, closed: false })]);
    expect(
      (await seeker.api<JobAd>("GET", `/v1/jobs/by-path?path=${job.path}`)).body.viewer?.saved,
    ).toBe(true);

    await owner.api("POST", owner.at(`/jobs/${job.id}/close`));
    const after = await seeker.api<{ items: { closed: boolean }[] }>("GET", "/v1/me/saved");
    expect(after.body.items[0]?.closed).toBe(true);

    expect(
      (await seeker.api<{ saved: boolean }>("DELETE", `/v1/jobs/${job.id}/save`)).body.saved,
    ).toBe(false);
    expect((await seeker.api<{ items: unknown[] }>("GET", "/v1/me/saved")).body.items).toEqual([]);
  });
});
