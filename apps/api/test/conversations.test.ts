/** D-17, D-19: the salon's list of applicants, and the one conversation between a salon and a job seeker. */
import { decodeId } from "@salonstaff/shared";
import { sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import {
  APPLY,
  businessRoute,
  checkSalon,
  type Person,
  postJob,
  profileInput,
  readySeeker,
  type SalonPerson,
  salonOwner,
  seekerWithProfile,
  uid,
  verifiedSalonOwner,
  verifyAbn,
} from "./fixtures";
import { APP_ORIGIN, createTestApp, query } from "./helpers";

type App = ReturnType<typeof createTestApp>;

interface Applicants {
  items: {
    id: string;
    candidateId: string;
    status: string;
    isNew: boolean;
    candidate: { firstName: string; lastName: string; yearsExperience: number | null } | null;
    job: { id: string; title: string };
    unreadMessages: number;
  }[];
  counts: Record<string, number>;
  total: number;
  needsAction: number;
  truncated: boolean;
}

/** Keeps their name (a new one would expire their ID check) and changes their experience. */
async function setYears(person: Person, yearsExperience: number) {
  const { profile } = (
    await person.api<{ profile: { firstName: string; lastName: string } }>("GET", "/v1/me/profile")
  ).body;
  const saved = await person.api(
    "PUT",
    "/v1/me/profile",
    profileInput({ firstName: profile.firstName, lastName: profile.lastName, yearsExperience }),
  );
  expect(saved.status).toBe(200);
}

async function apply(person: Person, jobId: string) {
  const applied = await person.api<{ id: string }>("POST", `/v1/jobs/${jobId}/apply`, APPLY);
  expect(applied.status).toBe(201);
}

const list = (owner: SalonPerson, query = "") =>
  owner.api<Applicants>("GET", owner.at(`/applicants${query}`));

describe("a salon's applicants", () => {
  it("lists every job's applicants, filtered, sorted and counted", async () => {
    const app = createTestApp();
    const { owner } = await salonOwner(app);
    const colour = await postJob(owner, { title: `Colourist ${uid()}` });
    const barber = await postJob(owner, { title: `Barber ${uid()}` });
    const ana = await readySeeker(app, "Ana");
    const ben = await readySeeker(app, "Ben");
    await setYears(ana, 2);
    await setYears(ben, 12);
    await apply(ana, colour.id);
    await apply(ben, colour.id);
    await apply(ben, barber.id);

    const all = await list(owner);
    expect(all.status).toBe(200);
    expect(all.body.total).toBe(3);
    expect(all.body.truncated).toBe(false);
    expect(all.body.items.every((i) => i.isNew)).toBe(true);
    // Seen now: no longer new, and counted as viewed.
    const again = await list(owner);
    expect(again.body.items.some((i) => i.isNew)).toBe(false);
    expect(again.body.counts).toMatchObject({ submitted: 0, viewed: 3 });

    const oneJob = await list(owner, `?jobId=${barber.id}`);
    expect(oneJob.body.items.map((i) => i.job.title)).toEqual([barber.title]);
    expect((await list(owner, `?jobId=${barber.id},${colour.id}`)).body.total).toBe(3);
    expect((await list(owner, "?appliedWithin=7")).body.total).toBe(3);
    // Viewed but not decided: all three still wait on the salon.
    expect(again.body.needsAction).toBe(3);

    const benName = all.body.items.find((i) => i.candidate?.yearsExperience === 12)?.candidate
      ?.lastName as string;
    const byName = await list(owner, `?q=${encodeURIComponent(benName.toLowerCase())}`);
    expect(byName.body.items).toHaveLength(2);

    const experienced = await list(owner, "?sort=experience");
    expect(experienced.body.items.map((i) => i.candidate?.yearsExperience)).toEqual([12, 12, 2]);
    expect((await list(owner, "?minYears=10")).body.total).toBe(2);
    // Everyone here has a verified ID; nobody has had their work rights checked.
    expect((await list(owner, "?verified=identity")).body.total).toBe(3);
    expect((await list(owner, "?verified=identity,right_to_work")).body.total).toBe(0);
    expect((await list(owner, "?verified=passport")).status).toBe(400);

    const anaApp = all.body.items.find((i) => i.candidate?.yearsExperience === 2)?.id as string;
    await owner.api("PATCH", owner.at(`/applications/${anaApp}`), { status: "shortlisted" });
    const shortlisted = await list(owner, "?status=shortlisted");
    expect(shortlisted.body.items.map((i) => i.id)).toEqual([anaApp]);
    expect(shortlisted.body.counts).toMatchObject({ shortlisted: 1, viewed: 2 });
    // Decided on: no longer waiting on the salon.
    const waiting = await list(owner, "?needsAction=true");
    expect(waiting.body.needsAction).toBe(2);
    expect(waiting.body.items.map((i) => i.id)).not.toContain(anaApp);
    expect(waiting.body.items).toHaveLength(2);

    // Another salon sees none of them.
    const other = await salonOwner(app);
    expect((await list(other.owner)).body.total).toBe(0);
    expect((await other.owner.api("GET", other.owner.at(`/applications/${anaApp}`))).status).toBe(
      404,
    );
  });
});

interface Message {
  from: string;
  kind: string;
  body: string;
  about: { applicationId: string; jobTitle: string } | null;
}

describe("the conversation between a salon and a job seeker", () => {
  async function setup(app: App) {
    const { owner, salon } = await salonOwner(app);
    const first = await postJob(owner, { title: `Stylist ${uid()}` });
    const second = await postJob(owner, { title: `Colourist ${uid()}` });
    const seeker = await readySeeker(app, "Chat");
    await apply(seeker, first.id);
    await apply(seeker, second.id);
    const all = (await list(owner)).body.items;
    const firstApp = all.find((i) => i.job.id === first.id) as Applicants["items"][number];
    const secondApp = all.find((i) => i.job.id === second.id) as Applicants["items"][number];
    const write = (body: string, applicationId?: string) =>
      owner.api<Message>("POST", owner.at(`/candidates/${firstApp.candidateId}/messages`), {
        body,
        ...(applicationId ? { applicationId } : {}),
      });
    return { owner, salon, first, second, seeker, firstApp, secondApp, write };
  }

  it("is one thread for every application, told to the other side, with replies", async () => {
    const app = createTestApp();
    const { owner, salon, first, second, seeker, firstApp, secondApp, write } = await setup(app);

    // No conversation until the salon writes.
    const before = await seeker.api<{ conversationId: string | null; unreadMessages: number }>(
      "GET",
      `/v1/me/applications/${firstApp.id}`,
    );
    expect(before.body).toMatchObject({ conversationId: null, unreadMessages: 0 });

    const text = `Could you come in for a trial on Saturday? ${uid()}`;
    const sent = await write(text, firstApp.id);
    expect(sent.status).toBe(201);
    expect(sent.body).toMatchObject({
      from: "salon",
      kind: "text",
      body: text,
      about: { applicationId: firstApp.id, jobTitle: first.title },
    });
    const mail = app.sent.findLast((m) => m.to === seeker.email);
    expect(mail?.subject).toBe(`${salon.name} sent you a message about ${first.title}`);
    expect(mail?.text).toContain(`> ${text}`);
    expect(mail?.replyTo).toBeUndefined();
    // What it's about: the salon, the job (linked) and their application.
    expect(mail?.text).toContain(`It's about your application for ${first.title}.`);
    expect(mail?.text).toContain(`Salon: ${salon.name}, `);
    expect(mail?.text).toMatch(new RegExp(`Job: ${first.title} \\(https?://[^)]+/jobs/`));
    expect(mail?.text).toContain("You applied: ");
    expect(mail?.text).toContain("Your application: ");
    expect(mail?.html).toContain(first.title);

    const me = await seeker.api<{ unreadMessages: number }>("GET", "/v1/me");
    expect(me.body.unreadMessages).toBe(1);
    const conversations = await seeker.api<{
      items: { id: string; unreadMessages: number; salon: { name: string } }[];
    }>("GET", "/v1/me/conversations");
    expect(conversations.body.items).toHaveLength(1);
    const conversation = conversations.body.items[0] as (typeof conversations.body.items)[number];
    expect(conversation).toMatchObject({ unreadMessages: 1, salon: { name: salon.name } });
    expect(conversation.id).toMatch(/^cnv_/);

    // Both applications point to the same conversation, unread until it's opened.
    for (const application of [firstApp, secondApp]) {
      const seen = await seeker.api<{ conversationId: string; unreadMessages: number }>(
        "GET",
        `/v1/me/applications/${application.id}`,
      );
      expect(seen.body).toEqual(
        expect.objectContaining({ conversationId: conversation.id, unreadMessages: 1 }),
      );
    }

    const opened = await seeker.api<{
      applications: { jobTitle: string }[];
      messages: Message[];
      canSend: boolean;
    }>("GET", `/v1/me/conversations/${conversation.id}`);
    expect(opened.body.messages.map((m) => m.body)).toEqual([text]);
    expect(
      (await seeker.api<{ unreadMessages: number }>("GET", "/v1/me")).body.unreadMessages,
    ).toBe(0);
    expect(opened.body.applications.map((a) => a.jobTitle).sort()).toEqual(
      [first.title, second.title].sort(),
    );
    expect(opened.body.canSend).toBe(true);

    const reply = `Saturday works, and I'd love the colourist job too. ${uid()}`;
    const replied = await seeker.api<Message>(
      "POST",
      `/v1/me/conversations/${conversation.id}/messages`,
      { body: reply, applicationId: secondApp.id },
    );
    expect(replied.status).toBe(201);
    expect(replied.body.about?.jobTitle).toBe(second.title);
    const told = app.sent.findLast((m) => m.to === owner.email);
    expect(told?.subject).toContain(`replied about ${second.title}`);
    expect(told?.text).toContain(reply);
    // Without an application, a reply follows the salon's last message.
    const followed = await seeker.api<Message>(
      "POST",
      `/v1/me/conversations/${conversation.id}/messages`,
      { body: "See you then." },
    );
    expect(followed.body.about?.jobTitle).toBe(first.title);

    const salonView = await owner.api<{ unreadMessages: number }>("GET", owner.at());
    expect(salonView.body.unreadMessages).toBe(1);
    // Unread on both of their applications: it's the one conversation.
    expect((await list(owner, "?unread=true")).body.items.map((i) => i.id).sort()).toEqual(
      [firstApp.id, secondApp.id].sort(),
    );
    const salonList = await owner.api<{
      items: { candidateId: string; unreadMessages: number }[];
    }>("GET", owner.at("/conversations"));
    expect(salonList.body.items).toEqual([
      expect.objectContaining({ candidateId: firstApp.candidateId, unreadMessages: 2 }),
    ]);
    const thread = await owner.api<{ messages: Message[]; applications: unknown[] }>(
      "GET",
      owner.at(`/candidates/${firstApp.candidateId}/conversation`),
    );
    expect(thread.body.messages.map((m) => m.from)).toEqual(["salon", "seeker", "seeker"]);
    expect(thread.body.applications).toHaveLength(2);
    expect(
      (await owner.api<{ unreadMessages: number }>("GET", owner.at())).body.unreadMessages,
    ).toBe(0);
    // The application says how many are unread; it doesn't open the conversation.
    await seeker.api("POST", `/v1/me/conversations/${conversation.id}/messages`, {
      body: "One more thing.",
    });
    const onApplication = await owner.api<{ unreadMessages: number; candidateId: string }>(
      "GET",
      owner.at(`/applications/${secondApp.id}`),
    );
    expect(onApplication.body).toMatchObject({
      unreadMessages: 1,
      candidateId: firstApp.candidateId,
    });
    expect(
      (await owner.api<{ unreadMessages: number }>("GET", owner.at())).body.unreadMessages,
    ).toBe(1);

    // Nobody else can read it, or write about an application that isn't between them.
    const stranger = await readySeeker(app, "Stranger");
    expect((await stranger.api("GET", `/v1/me/conversations/${conversation.id}`)).status).toBe(404);
    const elsewhere = await salonOwner(app);
    const theirs = await postJob(elsewhere.owner, { title: `Barber ${uid()}` });
    await apply(seeker, theirs.id);
    const theirApp = (await list(elsewhere.owner)).body.items[0]?.id as string;
    expect((await write("About that other job", theirApp)).status).toBe(400);
  });

  it("has no daily limit once they've applied, but won't send an empty message", async () => {
    const app = createTestApp();
    const { write, salon, seeker, first, second } = await setup(app);
    // More than the 20 a day there used to be.
    for (let i = 0; i < 21; i++) expect((await write(`Message ${i}`)).status).toBe(201);
    expect((await write("  ")).status).toBe(400);
    // Not saying which application: the email lists both.
    const mail = app.sent.findLast((m) => m.to === seeker.email);
    expect(mail?.subject).toBe(`${salon.name} sent you a message`);
    expect(mail?.text).toContain(`You've applied to ${salon.name} for `);
    expect(mail?.text).toMatch(new RegExp(`${first.title} \\((Submitted|Viewed)\\)`));
    expect(mail?.text).toMatch(new RegExp(`${second.title} \\((Submitted|Viewed)\\)`));
  });
});

describe("a salon we haven't checked (S-03, D-62)", () => {
  it("reaches the people who applied, and nobody else", async () => {
    const app = createTestApp();
    const { owner, salon } = await salonOwner(app);
    const job = await postJob(owner);
    const applicant = await readySeeker(app, "Applied");
    expect((await applicant.api("POST", `/v1/jobs/${job.id}/apply`, APPLY)).status).toBe(201);
    const applicantId = (await applicant.api<{ id: string }>("GET", "/v1/me")).body.id;
    const stranger = await seekerWithProfile(app, "Stranger");
    const { shareCode } = (
      await stranger.api<{ shareCode: string }>("PATCH", "/v1/me/profile/settings", {
        visibility: "public",
      })
    ).body;
    const strangerId = (await stranger.api<{ id: string }>("GET", "/v1/me")).body.id;

    // Its applicant: open and written to.
    expect((await owner.api("GET", owner.at(`/candidates/${applicantId}`))).status).toBe(200);
    expect(
      (await owner.api("POST", owner.at(`/candidates/${applicantId}/messages`), { body: "Hi!" }))
        .status,
    ).toBe(201);

    // Anyone else: refused, saying how to get in, with nothing about them.
    const refusals = [
      await owner.api<{ detail: string; hint: string }>(
        "GET",
        owner.at(`/candidates/${strangerId}`),
      ),
      await owner.api<{ detail: string; hint: string }>(
        "POST",
        owner.at(`/candidates/${strangerId}/messages`),
        { body: "Free for a trial?" },
      ),
      await owner.api<{ detail: string; hint: string }>(
        "POST",
        owner.at(`/candidates/${strangerId}/messages?dry_run=true`),
        { body: "Free for a trial?" },
      ),
      await owner.api<{ detail: string; hint: string }>(
        "POST",
        owner.at(`/candidates/${strangerId}/phone?dry_run=true`),
      ),
      await owner.api<{ detail: string; hint: string }>(
        "GET",
        owner.at(`/candidates/${strangerId}/conversation`),
      ),
    ];
    for (const refused of refusals) {
      expect(refused.status).toBe(403);
      expect(refused.body.detail).toBe("We're still checking your salon");
      expect(refused.body.hint).toBeTruthy();
      expect(JSON.stringify(refused.body)).not.toContain("Sam");
    }
    expect(app.sent.filter((m) => m.to === stranger.email)).toEqual([]);
    // Their share page offers it no way to contact them.
    const page = await owner.api<{ viewer: { salons: { id: string }[] } }>(
      "GET",
      `/v1/profiles/${shareCode}`,
    );
    expect(page.body.viewer.salons).toEqual([]);

    // A verified ABN alone isn't enough (D-62).
    await verifyAbn(salon.id);
    expect((await owner.api("GET", owner.at(`/candidates/${strangerId}`))).status).toBe(403);
    // Checked, it may.
    await checkSalon(salon.id);
    expect((await owner.api("GET", owner.at(`/candidates/${strangerId}`))).status).toBe(200);
    expect(
      (
        await owner.api<{ viewer: { salons: { id: string }[] } }>(
          "GET",
          `/v1/profiles/${shareCode}`,
        )
      ).body.viewer.salons,
    ).toEqual([expect.objectContaining({ id: salon.id })]);
  });
});

describe("a suspended salon (T-05)", () => {
  it("can't see or contact job seekers, but its own pages still open", async () => {
    const app = createTestApp();
    const { owner, salon } = await salonOwner(app);
    const job = await postJob(owner);
    const seeker = await readySeeker(app, "Applied");
    const applied = await seeker.api<{ id: string }>("POST", `/v1/jobs/${job.id}/apply`, APPLY);
    expect(applied.status).toBe(201);
    const candidateId = (await seeker.api<{ id: string }>("GET", "/v1/me")).body.id;
    const say = (body: string) =>
      owner.api("POST", owner.at(`/candidates/${candidateId}/messages`), { body });
    expect((await say("Thanks for applying!")).status).toBe(201);
    const desk = async () => ({
      applicants: (await owner.api<Applicants>("GET", "/v1/employer/applicants")).body.items,
      conversations: (
        await owner.api<{ items: { salon: { id: string } }[] }>("GET", "/v1/employer/conversations")
      ).body.items,
    });
    expect((await desk()).applicants).toHaveLength(1);
    expect((await desk()).conversations).toHaveLength(1);

    await query(
      sql`update salons set status = 'suspended' where id = ${decodeId("salon", salon.id)}`,
    );
    const views = async () =>
      (await seeker.api<{ profileViews: number }>("GET", "/v1/me/activity")).body.profileViews;
    const viewsBefore = await views();

    const refused = [
      await owner.api<{ detail: string }>("GET", owner.at("/applicants")),
      await owner.api<{ detail: string }>("GET", owner.at(`/jobs/${job.id}/applicants`)),
      await owner.api<{ detail: string }>("GET", owner.at(`/applications/${applied.body.id}`)),
      await owner.api<{ detail: string }>("GET", owner.at("/conversations")),
      await owner.api<{ detail: string }>("GET", owner.at(`/candidates/${candidateId}`)),
      await owner.api<{ detail: string }>(
        "GET",
        owner.at(`/candidates/${candidateId}/conversation`),
      ),
      await owner.api<{ detail: string }>("POST", owner.at(`/candidates/${candidateId}/summary`)),
      await owner.api<{ detail: string }>("POST", owner.at(`/candidates/${candidateId}/phone`)),
      await say("Still there?"),
      await app.call(owner.at(`/candidates/${candidateId}/live`), {
        headers: { Cookie: owner.cookie, Origin: APP_ORIGIN, Upgrade: "websocket" },
      }),
    ];
    for (const res of refused) {
      const status = "status" in res ? res.status : 0;
      expect(status).toBe(403);
    }
    expect((refused[0] as { body: { detail: string } }).body.detail).toBe(
      "Your salon is suspended",
    );
    // Opening their profile didn't count as a view.
    expect(await views()).toBe(viewsBefore);
    // Nor do they show across the person's salons.
    expect(await desk()).toEqual({ applicants: [], conversations: [] });

    // Its own settings, team and billing still open, so its owners can see why.
    expect((await owner.api("GET", owner.at())).status).toBe(200);
    expect((await owner.api("GET", owner.at("/team"))).status).toBe(200);
    expect((await owner.api("GET", await businessRoute(owner.salonId, "/billing"))).status).toBe(
      200,
    );
  });
});

describe("the salon's list of conversations (T-06)", () => {
  it("shows only a first name and initial for someone who has since hidden from the salon", async () => {
    const app = createTestApp();
    const { owner, salon } = await verifiedSalonOwner(app);
    const seeker = await seekerWithProfile(app, "Hider");
    const candidateId = (await seeker.api<{ id: string }>("GET", "/v1/me")).body.id;
    expect(
      (await owner.api("POST", owner.at(`/candidates/${candidateId}/messages`), { body: "Hi" }))
        .status,
    ).toBe(201);
    const names = async () =>
      (
        await owner.api<{ items: { candidateId: string; name: string }[] }>(
          "GET",
          owner.at("/conversations"),
        )
      ).body.items
        .filter((i) => i.candidateId === candidateId)
        .map((i) => i.name);
    expect((await names())[0]).toMatch(/^Sam Tester/);
    await seeker.api("PUT", `/v1/me/hidden-salons/${salon.id}`);
    expect(await names()).toEqual(["Sam T."]);
  });
});

describe("a salon's conversation with someone", () => {
  it("says how the team can reach them, and isn't a profile view (D-43)", async () => {
    const app = createTestApp();
    const { owner } = await salonOwner(app);
    const job = await postJob(owner);
    const seeker = await readySeeker(app, "Inbox");
    await apply(seeker, job.id);
    const candidateId = (await seeker.api<{ id: string }>("GET", "/v1/me")).body.id;
    const views = async () =>
      (await seeker.api<{ profileViews: number }>("GET", "/v1/me/activity")).body.profileViews;

    const thread = await owner.api<{ contact: { message: boolean; phone: boolean } }>(
      "GET",
      owner.at(`/candidates/${candidateId}/conversation`),
    );
    expect(thread.status).toBe(200);
    expect(await views()).toBe(0);

    // The same options as the full profile, which does count.
    const profile = await owner.api<{ contact: { message: boolean; phone: boolean } }>(
      "GET",
      owner.at(`/candidates/${candidateId}`),
    );
    expect(thread.body.contact).toEqual(profile.body.contact);
    expect(thread.body.contact.message).toBe(true);
    expect(await views()).toBe(1);
  });
});
