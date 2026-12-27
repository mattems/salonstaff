/**
 * D-28: a job seeker blocks a salon, and reports its messages to staff. D-81: reports of job ads,
 * salons' pages and job seekers, and a salon blocking a job seeker.
 */
import { describe, expect, it } from "vitest";
import { APPLY, postJob, readySeeker, salonOwner, uid } from "./fixtures";
import { createTestApp } from "./helpers";
import { admin, staffMember } from "./staff";

type App = ReturnType<typeof createTestApp>;

interface Report {
  id: string;
  reason: string;
  note: string;
  blocked: boolean;
  about: string;
  reports: number;
  job: { id: string; title: string } | null;
  job_seeker: { id: string } | null;
  copy: { title: string; text: string } | null;
  salon: { id: string; name: string };
  reporter: { id: string };
  messages: { from: string; body: string }[];
  outcome: string | null;
  staff_note: string | null;
  decided_at: string | null;
}

/** A salon that has written to a job seeker who applied there. */
async function conversation(app: App) {
  const { owner, salon } = await salonOwner(app);
  const job = await postJob(owner, { title: `Stylist ${uid()}` });
  const seeker = await readySeeker(app, "Reporter");
  expect((await seeker.api("POST", `/v1/jobs/${job.id}/apply`, APPLY)).status).toBe(201);
  const applicants = await owner.api<{ items: { candidateId: string }[] }>(
    "GET",
    owner.at("/applicants"),
  );
  const candidateId = applicants.body.items[0]?.candidateId as string;
  const write = (body: string) =>
    owner.api("POST", owner.at(`/candidates/${candidateId}/messages`), { body });
  const text = `Send us $50 for your uniform first ${uid()}`;
  expect((await write(text)).status).toBe(201);
  const list = await seeker.api<{ items: { id: string }[] }>("GET", "/v1/me/conversations");
  const conversationId = list.body.items[0]?.id as string;
  return { owner, salon, job, seeker, candidateId, conversationId, text, write };
}

describe("blocking a salon", () => {
  it("stops its messages and number even after applying, and can be undone", async () => {
    const app = createTestApp();
    const { owner, salon, seeker, candidateId, conversationId, write } = await conversation(app);

    const blocked = await seeker.api("PUT", `/v1/me/blocked-salons/${salon.id}`);
    expect(blocked.status).toBe(200);
    expect((await seeker.api("PUT", `/v1/me/blocked-salons/${salon.id}`)).status).toBe(200);

    // The salon still sees the application, but can't write or look at the number.
    expect((await write("Hello again")).status).toBe(409);
    const thread = await owner.api<{ canSend: boolean }>(
      "GET",
      owner.at(`/candidates/${candidateId}/conversation`),
    );
    expect(thread.body.canSend).toBe(false);
    const number = await owner.api("POST", owner.at(`/candidates/${candidateId}/phone`));
    expect(number.status).toBeGreaterThanOrEqual(400);

    // The job seeker can't write either, and is told why.
    const mine = await seeker.api<{ blocked: boolean; canSend: boolean; sendHint: string }>(
      "GET",
      `/v1/me/conversations/${conversationId}`,
    );
    expect(mine.body).toMatchObject({ blocked: true, canSend: false });
    expect(mine.body.sendHint).toContain("blocked");
    const hidden = await seeker.api<{ items: { id: string; blocked: boolean }[] }>(
      "GET",
      "/v1/me/hidden-salons",
    );
    expect(hidden.body.items).toEqual([expect.objectContaining({ id: salon.id, blocked: true })]);

    // Unblocking lets the salon write again (they applied); the profile stays hidden.
    expect((await seeker.api("DELETE", `/v1/me/blocked-salons/${salon.id}`)).status).toBe(200);
    expect((await write("Sorry about that")).status).toBe(201);
    const after = await seeker.api<{ items: { blocked: boolean }[] }>(
      "GET",
      "/v1/me/hidden-salons",
    );
    expect(after.body.items).toEqual([expect.objectContaining({ blocked: false })]);
  });

  it("is only for salons that exist", async () => {
    const app = createTestApp();
    const seeker = await readySeeker(app, "Blocker");
    const missing = await seeker.api("PUT", "/v1/me/blocked-salons/sln_01k6q2x8h4f7tbn3m9vz5cdr0e");
    expect(missing.status).toBe(404);
  });
});

describe("reporting a salon's messages", () => {
  it("reaches staff with a copy of the conversation, and blocks the salon", async () => {
    const app = createTestApp();
    const { salon, seeker, conversationId, text, write } = await conversation(app);
    const support = await staffMember("support");
    const readonly = await staffMember("readonly");

    const reported = await seeker.api<{ id: string; blocked: boolean }>(
      "POST",
      `/v1/me/conversations/${conversationId}/report`,
      { reason: "scam", note: "They want money before a trial" },
    );
    expect(reported.status).toBe(201);
    expect(reported.body.id).toMatch(/^rpt_/);
    expect(reported.body.blocked).toBe(true);
    // Staff who review reports are emailed straight away; read-only staff aren't.
    const alert = app.sent.find((m) => m.to === support.email);
    expect(alert?.subject).toBe(`New report about ${salon.name}`);
    expect(alert?.html).toContain("/reports");
    expect(app.sent.some((m) => m.to === readonly.email)).toBe(false);
    expect((await write("Did you get my message?")).status).toBe(409);

    const open = await admin<{ data: Report[] }>(support, "GET", "/reports?limit=100");
    expect(open.status).toBe(200);
    const report = open.body.data.find((r) => r.id === reported.body.id) as Report;
    expect(report).toMatchObject({
      reason: "scam",
      note: "They want money before a trial",
      blocked: true,
      about: "messages",
      reports: 1,
      salon: { id: salon.id },
      copy: null,
      outcome: null,
    });
    expect(report.messages.map((m) => m.body)).toContain(text);

    const decided = await admin<Report>(support, "POST", `/reports/${report.id}/decision`, {
      outcome: "actioned",
      note: "Suspended the salon",
    });
    expect(decided.status).toBe(200);
    expect(decided.body).toMatchObject({ outcome: "actioned", staff_note: "Suspended the salon" });
    expect(decided.body.decided_at).not.toBeNull();
    const again = await admin(support, "POST", `/reports/${report.id}/decision`, {
      outcome: "dismissed",
    });
    expect(again.status).toBe(409);
    const stillOpen = await admin<{ data: Report[] }>(support, "GET", "/reports?limit=100");
    expect(stillOpen.body.data.some((r) => r.id === report.id)).toBe(false);
  });

  it("can leave the salon unblocked, needs words for other, and is the reporter's own", async () => {
    const app = createTestApp();
    const { seeker, conversationId, write } = await conversation(app);
    const path = `/v1/me/conversations/${conversationId}/report`;

    expect((await seeker.api("POST", path, { reason: "other" })).status).toBe(400);
    expect((await seeker.api("POST", path, { reason: "rude" })).status).toBe(400);

    const someoneElse = await readySeeker(app, "Nosy");
    expect((await someoneElse.api("POST", path, { reason: "spam" })).status).toBe(404);

    const kept = await seeker.api<{ blocked: boolean }>("POST", path, {
      reason: "spam",
      block: false,
    });
    expect(kept.status).toBe(201);
    expect(kept.body.blocked).toBe(false);
    expect((await write("Still here")).status).toBe(201);
  });

  it("isn't for staff without the permission", async () => {
    const readonly = await staffMember("readonly");
    expect((await admin(readonly, "GET", "/reports")).status).toBe(403);
  });
});

describe("reporting a job ad or a salon's page (D-81)", () => {
  const openReport = async (id: string) => {
    const support = await staffMember("support");
    const open = await admin<{ data: Report[] }>(support, "GET", "/reports?limit=100");
    return open.body.data.find((r) => r.id === id);
  };

  it("reaches staff with the ad's words, and blocks the salon only if asked", async () => {
    const app = createTestApp();
    const { owner, salon } = await salonOwner(app);
    const job = await postJob(owner, { title: `Stylist ${uid()}` });
    const seeker = await readySeeker(app, "Reader");
    const path = `/v1/jobs/${job.id}/report`;

    const reported = await seeker.api<{ id: string; blocked: boolean }>("POST", path, {
      reason: "offensive",
      note: "The photos",
    });
    expect(reported.status).toBe(201);
    expect(reported.body.blocked).toBe(false);
    expect(await openReport(reported.body.id)).toMatchObject({
      about: "job",
      reason: "offensive",
      job: { id: job.id, title: job.title },
      copy: { title: job.title },
      salon: { id: salon.id },
      job_seeker: null,
      messages: [],
    });

    const blocking = await seeker.api<{ blocked: boolean }>("POST", path, {
      reason: "scam",
      block: true,
    });
    expect(blocking.body.blocked).toBe(true);
    const hidden = await seeker.api<{ items: { id: string; blocked: boolean }[] }>(
      "GET",
      "/v1/me/hidden-salons",
    );
    expect(hidden.body.items).toEqual([expect.objectContaining({ id: salon.id, blocked: true })]);
  });

  it("takes a salon's page too, from a salon's account as well, which blocks nobody", async () => {
    const app = createTestApp();
    const { salon } = await salonOwner(app);
    const { owner: other } = await salonOwner(app);
    const reported = await other.api<{ id: string; blocked: boolean }>(
      "POST",
      `/v1/salons/${salon.id}/report`,
      { reason: "not_a_job", block: true },
    );
    expect(reported.status).toBe(201);
    expect(reported.body.blocked).toBe(false);
    expect(await openReport(reported.body.id)).toMatchObject({
      about: "salon",
      salon: { id: salon.id },
      copy: { title: salon.name },
    });
  });

  it("needs an account, a real ad, a reason that fits, and stops at 10 a day", async () => {
    const app = createTestApp();
    const { owner } = await salonOwner(app);
    const job = await postJob(owner, { title: `Stylist ${uid()}` });
    const seeker = await readySeeker(app, "Busy");
    const path = `/v1/jobs/${job.id}/report`;
    const signedOut = await app.call(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reason: "spam" }),
    });
    expect(signedOut.status).toBe(401);
    expect(
      (
        await seeker.api("POST", "/v1/jobs/job_01k6q2x8h4f7tbn3m9vz5cdr0e/report", {
          reason: "spam",
        })
      ).status,
    ).toBe(404);
    expect((await seeker.api("POST", path, { reason: "fake_person" })).status).toBe(400);
    // A dry run saves nothing, so it doesn't count.
    expect((await seeker.api("POST", `${path}?dry_run=true`, { reason: "spam" })).status).toBe(201);
    for (let i = 0; i < 10; i++) {
      expect((await seeker.api("POST", path, { reason: "spam" })).status).toBe(201);
    }
    expect((await seeker.api("POST", path, { reason: "spam" })).status).toBe(429);
  });
});

describe("a salon reporting and blocking a job seeker (D-81)", () => {
  it("reaches staff with the conversation, and blocks them until it's undone", async () => {
    const app = createTestApp();
    const { owner, salon, seeker, candidateId, conversationId, write } = await conversation(app);
    const reply = (body: string) =>
      seeker.api("POST", `/v1/me/conversations/${conversationId}/messages`, { body });
    const rude = `You people are useless ${uid()}`;
    expect((await reply(rude)).status).toBe(201);

    const support = await staffMember("support");
    const reported = await owner.api<{ id: string; blocked: boolean }>(
      "POST",
      owner.at(`/candidates/${candidateId}/report`),
      { reason: "harassment" },
    );
    expect(reported.status).toBe(201);
    expect(reported.body.blocked).toBe(true);
    const open = await admin<{ data: Report[] }>(support, "GET", "/reports?limit=100");
    const report = open.body.data.find((r) => r.id === reported.body.id) as Report;
    expect(report).toMatchObject({
      about: "job_seeker",
      reports: 1,
      job_seeker: { id: candidateId },
      salon: { id: salon.id },
    });
    expect(report.messages.map((m) => m.body)).toContain(rude);

    // Neither writes; the job seeker isn't told they're blocked, and can't apply.
    expect((await reply("Hello?")).status).toBe(409);
    expect((await write("Hello?")).status).toBe(409);
    const theirs = await seeker.api<{ canSend: boolean; blocked: boolean; sendHint: string }>(
      "GET",
      `/v1/me/conversations/${conversationId}`,
    );
    expect(theirs.body).toMatchObject({ canSend: false, blocked: false });
    expect(theirs.body.sendHint).not.toContain("block");
    const another = await postJob(owner, { title: `Colourist ${uid()}` });
    const refused = await seeker.api<{ code: string }>(
      "POST",
      `/v1/jobs/${another.id}/apply`,
      APPLY,
    );
    expect(refused.status).toBe(403);
    expect(refused.body.code).toBe("cannot_apply");
    const thread = () =>
      owner.api<{ canSend: boolean; contact: { blocked: boolean; phone: boolean } }>(
        "GET",
        owner.at(`/candidates/${candidateId}/conversation`),
      );
    expect((await thread()).body).toMatchObject({
      canSend: false,
      contact: { blocked: true, phone: false },
    });

    const unblock = owner.at(`/blocked-candidates/${candidateId}`);
    expect((await owner.api("DELETE", unblock)).status).toBe(200);
    expect((await thread()).body).toMatchObject({ canSend: true, contact: { blocked: false } });
    expect((await reply("Sorry about that")).status).toBe(201);
    expect((await seeker.api("POST", `/v1/jobs/${another.id}/apply`, APPLY)).status).toBe(201);

    expect((await owner.api("PUT", unblock)).status).toBe(200);
    expect((await owner.api("PUT", unblock)).status).toBe(200);
    expect((await reply("Hi")).status).toBe(409);
  });

  it("is only for people the salon can see, and for its own team", async () => {
    const app = createTestApp();
    const { owner, seeker, candidateId } = await conversation(app);
    const { owner: stranger } = await salonOwner(app);
    const report = { reason: "spam" };
    expect(
      (await stranger.api("POST", owner.at(`/candidates/${candidateId}/report`), report)).status,
    ).toBe(404);
    expect((await stranger.api("PUT", owner.at(`/blocked-candidates/${candidateId}`))).status).toBe(
      404,
    );
    expect((await seeker.api("PUT", owner.at(`/blocked-candidates/${candidateId}`))).status).toBe(
      403,
    );
    expect(
      (await owner.api("PUT", owner.at("/blocked-candidates/usr_01k6q2x8h4f7tbn3m9vz5cdr0e")))
        .status,
    ).toBe(404);
  });
});

describe("the word filter (D-81)", () => {
  it("stops an ad and a message with offensive language, saying which field", async () => {
    const app = createTestApp();
    const { owner, write } = await conversation(app);
    const bad = await write("kill yourself");
    expect(bad.status).toBe(400);
    expect(JSON.stringify(bad.body)).toContain("offensive language");
    const job = await postJob(owner, { title: `Stylist ${uid()}` });
    const edited = await owner.api("PATCH", owner.at(`/jobs/${job.id}`), {
      description: "A lovely salon in Fitzroy, but the last stylist was a bitch to work with.",
    });
    expect(edited.status).toBe(400);
  });
});
