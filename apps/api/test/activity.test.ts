import { describe, expect, it } from "vitest";
import {
  APPLY,
  postJob,
  readySeeker,
  salonOwner,
  seekerWithProfile,
  verifiedSalonOwner,
} from "./fixtures";
import { createTestApp } from "./helpers";

interface Activity {
  activeApplications: number;
  awaitingReply: number;
  applications: number;
  seenBySalons: number;
  profileViews: number;
  linkVisitors: number;
}

describe("a job seeker's activity and the Applications badge (D-43)", () => {
  it("counts applications, salons moving them on, and profile views", async () => {
    const app = createTestApp();
    const { owner } = await salonOwner(app);
    const job = await postJob(owner);
    const seeker = await readySeeker(app);
    const me = await seeker.api<{ id: string; applicationUpdates: number }>("GET", "/v1/me");
    expect(me.body.applicationUpdates).toBe(0);

    const empty = await seeker.api<Activity>("GET", "/v1/me/activity");
    expect(empty.status).toBe(200);
    expect(empty.body).toEqual({
      activeApplications: 0,
      awaitingReply: 0,
      applications: 0,
      seenBySalons: 0,
      profileViews: 0,
      linkVisitors: 0,
    });

    const sent = await seeker.api<{ id: string }>("POST", `/v1/jobs/${job.id}/apply`, APPLY);
    expect(sent.status).toBe(201);
    const applied = await seeker.api<Activity>("GET", "/v1/me/activity");
    expect(applied.body).toEqual({
      activeApplications: 1,
      awaitingReply: 0,
      applications: 1,
      seenBySalons: 0,
      profileViews: 0,
      linkVisitors: 0,
    });
    // Their own application isn't an update.
    expect(
      (await seeker.api<{ applicationUpdates: number }>("GET", "/v1/me")).body.applicationUpdates,
    ).toBe(0);

    // The salon shortlists it: an update, and seen.
    const moved = await owner.api("PATCH", owner.at(`/applications/${sent.body.id}`), {
      status: "shortlisted",
    });
    expect(moved.status).toBe(200);
    expect(
      (await seeker.api<{ applicationUpdates: number }>("GET", "/v1/me")).body.applicationUpdates,
    ).toBe(1);
    expect((await seeker.api<Activity>("GET", "/v1/me/activity")).body.seenBySalons).toBe(1);

    // Opening their applications clears it; a dry run doesn't.
    expect((await seeker.api("POST", "/v1/me/applications/seen?dry_run=true")).status).toBe(204);
    expect(
      (await seeker.api<{ applicationUpdates: number }>("GET", "/v1/me")).body.applicationUpdates,
    ).toBe(1);
    expect((await seeker.api("POST", "/v1/me/applications/seen")).status).toBe(204);
    expect(
      (await seeker.api<{ applicationUpdates: number }>("GET", "/v1/me")).body.applicationUpdates,
    ).toBe(0);

    // The salon opens their profile twice in a day: one view.
    for (let i = 0; i < 2; i++) {
      const opened = await owner.api("GET", owner.at(`/candidates/${me.body.id}`));
      expect(opened.status).toBe(200);
    }
    expect((await seeker.api<Activity>("GET", "/v1/me/activity")).body.profileViews).toBe(1);
  });
});

describe("share link visitors (D-49)", () => {
  const SAFARI =
    "Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Mobile/15E148 Safari/604.1";

  it("counts different people once, and not the job seeker, link previews or crawlers", async () => {
    const app = createTestApp();
    const seeker = await seekerWithProfile(app, "Linked");
    const opened = await seeker.api<{ shareCode: string }>("PATCH", "/v1/me/profile/settings", {
      visibility: "public",
    });
    expect(opened.status).toBe(200);
    const open = async (headers: Record<string, string>) => {
      const page = await app.call(`/v1/profiles/${opened.body.shareCode}`, { headers });
      expect(page.status).toBe(200);
    };
    const visitors = async () =>
      (await seeker.api<Activity>("GET", "/v1/me/activity")).body.linkVisitors;
    // Made up per test run: tests share one database.
    const ip = (n: number) => `203.0.${n}.${Math.floor(Math.random() * 250) + 1}`;
    const a = ip(1);

    // Someone signed out, three times today: one visitor.
    for (let i = 0; i < 3; i++) await open({ "CF-Connecting-IP": a, "User-Agent": SAFARI });
    expect(await visitors()).toBe(1);
    // Another address: someone else.
    await open({ "CF-Connecting-IP": ip(2), "User-Agent": SAFARI });
    expect(await visitors()).toBe(2);

    // Not counted: link previews, crawlers, no browser, the job seeker themselves.
    await open({ "CF-Connecting-IP": ip(3), "User-Agent": "WhatsApp/2.23.20.0 A" });
    await open({ "CF-Connecting-IP": ip(3), "User-Agent": "facebookexternalhit/1.1" });
    await open({ "CF-Connecting-IP": ip(3) });
    await open({ "CF-Connecting-IP": ip(4), "User-Agent": SAFARI, Cookie: seeker.cookie });
    expect(await visitors()).toBe(2);

    // Someone signed in counts as themselves, from any address.
    const { owner } = await salonOwner(app);
    await open({ "CF-Connecting-IP": a, "User-Agent": SAFARI, Cookie: owner.cookie });
    await open({ "CF-Connecting-IP": ip(5), "User-Agent": SAFARI, Cookie: owner.cookie });
    expect(await visitors()).toBe(3);

    // A visit to the link isn't a salon opening their profile.
    expect((await seeker.api<Activity>("GET", "/v1/me/activity")).body.profileViews).toBe(0);
  });
});

describe("active applications and replies waiting (D-50)", () => {
  it("counts applications still in play, and conversations where the salon wrote last", async () => {
    const app = createTestApp();
    // Checked (D-62), so it can see their number.
    const { owner, salon } = await verifiedSalonOwner(app);
    const kept = await postJob(owner);
    const left = await postJob(owner);
    const turnedDown = await postJob(owner);
    const seeker = await readySeeker(app, "Waiting");
    const activity = async () => (await seeker.api<Activity>("GET", "/v1/me/activity")).body;
    const apply = async (jobId: string) => {
      const sent = await seeker.api<{ id: string }>("POST", `/v1/jobs/${jobId}/apply`, APPLY);
      expect(sent.status).toBe(201);
      return sent.body.id;
    };
    const move = async (id: string, status: string) =>
      expect((await owner.api("PATCH", owner.at(`/applications/${id}`), { status })).status).toBe(
        200,
      );
    const keptId = await apply(kept.id);
    await apply(left.id);
    const turnedDownId = await apply(turnedDown.id);
    expect((await activity()).activeApplications).toBe(3);

    // Shortlisted stays active once the ad closes; one still waiting on the salon doesn't.
    await move(keptId, "shortlisted");
    for (const job of [kept, left]) {
      expect((await owner.api("POST", owner.at(`/jobs/${job.id}/close`))).status).toBe(200);
    }
    await move(turnedDownId, "declined");
    expect((await activity()).activeApplications).toBe(1);

    // The salon writes: waiting on them. They reply: not.
    const candidateId = (await seeker.api<{ id: string }>("GET", "/v1/me")).body.id;
    const salonSays = async (body: string) =>
      expect(
        (await owner.api("POST", owner.at(`/candidates/${candidateId}/messages`), { body })).status,
      ).toBe(201);
    await salonSays("Can you come in on Tuesday?");
    expect((await activity()).awaitingReply).toBe(1);
    const list = await seeker.api<{ items: { id: string }[] }>("GET", "/v1/me/conversations");
    const conversationId = list.body.items[0]?.id as string;
    // The Inbox marks the same conversations the count counts.
    const marked = async () =>
      (
        await seeker.api<{ items: { id: string; awaitingReply: boolean }[] }>(
          "GET",
          "/v1/me/conversations",
        )
      ).body.items.find((i) => i.id === conversationId)?.awaitingReply;
    expect(await marked()).toBe(true);
    const reply = await seeker.api("POST", `/v1/me/conversations/${conversationId}/messages`, {
      body: "Tuesday works",
    });
    expect(reply.status).toBe(201);
    expect((await activity()).awaitingReply).toBe(0);
    expect(await marked()).toBe(false);

    // Looking at their number isn't something to answer.
    expect((await owner.api("POST", owner.at(`/candidates/${candidateId}/phone`))).status).toBe(
      200,
    );
    expect((await activity()).awaitingReply).toBe(0);
    expect(await marked()).toBe(false);

    // Writing again is; blocking the salon takes it off.
    await salonSays("See you at 10");
    expect((await activity()).awaitingReply).toBe(1);
    expect(await marked()).toBe(true);
    expect((await seeker.api("PUT", `/v1/me/blocked-salons/${salon.id}`)).status).toBe(200);
    expect((await activity()).awaitingReply).toBe(0);
    expect(await marked()).toBe(false);
  });
});
