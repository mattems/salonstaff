import { describe, expect, it } from "vitest";
import { APPLY, postJob, readySeeker, salonOwner } from "./fixtures";
import { createTestApp } from "./helpers";

type App = ReturnType<typeof createTestApp>;

interface Note {
  kind: string;
  from: string;
  body: string;
  fromStatus: string | null;
  toStatus: string | null;
  teamOnly: boolean;
}
interface SalonThread {
  candidate: { firstName: string } | null;
  verification: { score: number };
  applications: { coverNote: string | null }[];
  messages: Note[];
  closed: boolean;
  canSend: boolean;
}
interface MyConversation {
  id: string;
  closed: boolean;
  unreadMessages: number;
}
interface MyThread extends MyConversation {
  messages: Note[];
  canSend: boolean;
  sendHint: string | null;
}

/** A salon with a live job, and a job seeker who applied to it. */
async function applied(app: App) {
  const { owner, salon } = await salonOwner(app);
  const job = await postJob(owner);
  const seeker = await readySeeker(app);
  const sent = await seeker.api<{ id: string }>("POST", `/v1/jobs/${job.id}/apply`, APPLY);
  expect(sent.status).toBe(201);
  const me = await seeker.api<{ id: string }>("GET", "/v1/me");
  const salonThread = async () =>
    (await owner.api<SalonThread>("GET", owner.at(`/candidates/${me.body.id}/conversation`))).body;
  const mine = async () =>
    (await seeker.api<{ items: MyConversation[] }>("GET", "/v1/me/conversations")).body.items;
  const myThread = async (id: string) =>
    (await seeker.api<MyThread>("GET", `/v1/me/conversations/${id}`)).body;
  return {
    owner,
    salon,
    job,
    seeker,
    applicationId: sent.body.id,
    seekerId: me.body.id,
    salonThread,
    mine,
    myThread,
  };
}

describe("status changes in the conversation (D-51)", () => {
  it("notes every change for the team, and only the ones they're told about for the job seeker", async () => {
    const app = createTestApp();
    const { owner, applicationId, salonThread, mine, myThread } = await applied(app);

    // Not told: the team sees it, the job seeker has no conversation yet, and Messages stays empty.
    const quiet = await owner.api("PATCH", owner.at(`/applications/${applicationId}`), {
      status: "viewed",
      notify: false,
    });
    expect(quiet.status).toBe(200);
    // The thread carries who they are, for the details beside it.
    const opened = await salonThread();
    expect(opened.candidate?.firstName).toBeTruthy();
    expect(typeof opened.verification.score).toBe("number");
    expect(opened.applications[0]).toHaveProperty("coverNote");
    expect(opened.messages).toEqual([
      expect.objectContaining({
        kind: "status_changed",
        fromStatus: "submitted",
        toStatus: "viewed",
        teamOnly: true,
      }),
    ]);
    expect(await mine()).toEqual([]);
    const list = await owner.api<{ items: unknown[] }>("GET", owner.at("/conversations"));
    expect(list.body.items).toEqual([]);

    // Told, with a message: both see the note, then the message, and they're told once.
    const before = app.sent.length;
    const told = await owner.api("PATCH", owner.at(`/applications/${applicationId}`), {
      status: "interview",
      notify: true,
      message: "  Can you come in Tuesday at 10?  ",
    });
    expect(told.status).toBe(200);
    const [conversation] = await mine();
    expect(conversation).toBeTruthy();
    const theirs = await myThread(conversation?.id ?? "");
    expect(theirs.messages.map((m) => [m.kind, m.toStatus ?? m.body])).toEqual([
      ["status_changed", "interview"],
      ["text", "Can you come in Tuesday at 10?"],
    ]);
    expect(theirs.messages.every((m) => !m.teamOnly)).toBe(true);
    expect((await salonThread()).messages).toHaveLength(3);
    const notices = app.sent
      .slice(before)
      .filter((m) => /Update on your application/.test(m.subject));
    expect(notices).toHaveLength(1);
    expect(notices[0]?.text).toContain("Tuesday at 10");

    // A message without telling them is refused.
    const refused = await owner.api("PATCH", owner.at(`/applications/${applicationId}`), {
      status: "hired",
      notify: false,
      message: "Welcome!",
    });
    expect(refused.status).toBe(400);
  });

  it("closes the conversation with a status change, and writing or applying again reopens it", async () => {
    const app = createTestApp();
    const { owner, seekerId, applicationId, salonThread, mine, myThread, seeker } =
      await applied(app);
    await owner.api("POST", owner.at(`/candidates/${seekerId}/messages`), { body: "Hi there" });
    const [conversation] = await mine();
    const id = conversation?.id ?? "";
    expect(
      (await seeker.api("POST", `/v1/me/conversations/${id}/messages`, { body: "Hi!" })).status,
    ).toBe(201);

    const moved = await owner.api("PATCH", owner.at(`/applications/${applicationId}`), {
      status: "declined",
      closeConversation: true,
    });
    expect(moved.status).toBe(200);
    expect(await salonThread()).toMatchObject({ closed: true, canSend: true });
    const closed = await myThread(id);
    expect(closed).toMatchObject({ closed: true, canSend: false });
    expect(closed.sendHint).toMatch(/closed/);
    expect(closed.messages.at(-1)).toMatchObject({ kind: "closed" });
    const blocked = await seeker.api("POST", `/v1/me/conversations/${id}/messages`, {
      body: "Why?",
    });
    expect(blocked.status).toBe(409);

    // The salon reopens it by button…
    const reopened = await owner.api<{ closed: boolean }>(
      "POST",
      owner.at(`/candidates/${seekerId}/conversation/reopen`),
    );
    expect(reopened.body).toEqual({ closed: false });
    expect((await myThread(id)).canSend).toBe(true);

    // …closes it again, and writing reopens it.
    await owner.api("POST", owner.at(`/candidates/${seekerId}/conversation/close`));
    expect((await myThread(id)).closed).toBe(true);
    await owner.api("POST", owner.at(`/candidates/${seekerId}/messages`), {
      body: "One more thing",
    });
    const after = await myThread(id);
    expect(after.closed).toBe(false);
    expect(after.messages.slice(-2).map((m) => m.kind)).toEqual(["reopened", "text"]);
  });

  it("notes a withdrawal for both sides, and applying again reopens a closed conversation", async () => {
    const app = createTestApp();
    const { owner, job, seeker, seekerId, applicationId, salonThread, mine } = await applied(app);
    const withdrawn = await seeker.api("POST", `/v1/me/applications/${applicationId}/withdraw`);
    expect(withdrawn.status).toBe(200);
    expect((await salonThread()).messages).toEqual([
      expect.objectContaining({ kind: "withdrawn", from: "seeker", teamOnly: false }),
    ]);
    const salonEmail = app.sent.find((m) => m.to === owner.email && /withdrew/.test(m.subject));
    expect(salonEmail?.text).toContain("Close your conversation");

    await owner.api("POST", owner.at(`/candidates/${seekerId}/conversation/close`));
    expect((await mine())[0]?.closed).toBe(true);
    expect((await seeker.api("POST", `/v1/jobs/${job.id}/apply`, APPLY)).status).toBe(201);
    expect((await mine())[0]?.closed).toBe(false);
  });
});
