/** D-28: a job seeker blocks a salon, and reports its messages to staff. */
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
  salon: { id: string; name: string; reports: number };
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
  return { owner, salon, seeker, candidateId, conversationId, text, write };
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
      salon: { id: salon.id, reports: 1 },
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
