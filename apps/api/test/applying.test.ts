import { LIMITS } from "@salonstaff/shared";
import { describe, expect, it } from "vitest";
import {
  APPLY,
  addMobile,
  legacySeeker,
  postJob,
  profileInput,
  randomMobile,
  readySeeker,
  salonOwner,
} from "./fixtures";
import { APP_ORIGIN, createTestApp } from "./helpers";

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

  it("refuses a salon's account (D-61), and jobs that need a verified qualification", async () => {
    const app = createTestApp();
    const { owner } = await salonOwner(app);
    const job = await postJob(owner, { requireQualification: true });
    // Salon accounts never apply, to their own salon's jobs or anyone's.
    const { owner: other } = await salonOwner(app);
    const ad = await other.api<JobAd>("GET", `/v1/jobs/by-path?path=${job.path}`);
    expect(ad.body.viewer).toMatchObject({ canApply: false, blocker: "salon_account" });
    const tried = await other.api<{ code: string }>("POST", `/v1/jobs/${job.id}/apply`, APPLY);
    expect(tried.status).toBe(403);
    expect(tried.body.code).toBe("forbidden");
    expect((await other.api("POST", `/v1/jobs/${job.id}/save`)).status).toBe(403);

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

describe("App Review's accounts (D-28, D-61)", () => {
  const post = (app: ReturnType<typeof createTestApp>, path: string, body: unknown) =>
    app.call(path, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: APP_ORIGIN },
      body: JSON.stringify(body),
    });
  const cookieOf = (response: Response) =>
    response.headers
      .getSetCookie()
      .map((c) => c.split(";")[0])
      .join("; ");

  it("signs the reviewer in to a salon's account by email and a job seeker's by mobile, with the fixed code", async () => {
    const reviewEmail = `review-${crypto.randomUUID().slice(0, 8)}@example.test`;
    const reviewMobile = randomMobile();
    const code = "246810";
    const app = createTestApp({
      env: {
        APP_REVIEW_EMAIL: reviewEmail,
        APP_REVIEW_MOBILE: reviewMobile,
        APP_REVIEW_CODE: code,
      },
    });
    const { owner } = await salonOwner(app);
    const job = await postJob(owner);

    // The salon's account: an email code that's never sent.
    const sent = app.sent.length;
    expect(
      (
        await post(app, "/v1/auth/email-otp/send-verification-otp", {
          email: reviewEmail,
          type: "sign-in",
        })
      ).status,
    ).toBe(200);
    const salonIn = await post(app, "/v1/auth/sign-in/email-otp", {
      email: reviewEmail,
      otp: code,
    });
    expect(salonIn.status).toBe(200);
    const salonMe = await app.call("/v1/me", { headers: { Cookie: cookieOf(salonIn) } });
    expect(await salonMe.json()).toMatchObject({ kind: "salon" });

    // The job seeker's account: a mobile code that's never texted. It can apply.
    expect(
      (await post(app, "/v1/auth/phone-number/send-otp", { phoneNumber: reviewMobile })).status,
    ).toBe(200);
    const seekerIn = await post(app, "/v1/auth/phone-number/verify", {
      phoneNumber: reviewMobile,
      code,
    });
    expect(seekerIn.status).toBe(200);
    expect(app.sent.slice(sent)).toEqual([]);
    const cookie = cookieOf(seekerIn);
    const as = (method: string, path: string, body?: unknown) =>
      app.call(path, {
        method,
        headers: { Cookie: cookie, Origin: APP_ORIGIN, "Content-Type": "application/json" },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
    expect(await (await as("GET", "/v1/me")).json()).toMatchObject({
      kind: "seeker",
      phoneNumber: reviewMobile,
    });
    expect((await as("PUT", "/v1/me/profile", profileInput())).status).toBe(200);
    expect((await as("POST", `/v1/jobs/${job.id}/apply`, APPLY)).status).toBe(201);

    // Anyone else's code is still their own.
    const other = randomMobile();
    await post(app, "/v1/auth/phone-number/send-otp", { phoneNumber: other });
    expect(
      (await post(app, "/v1/auth/phone-number/verify", { phoneNumber: other, code })).status,
    ).toBe(400);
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
