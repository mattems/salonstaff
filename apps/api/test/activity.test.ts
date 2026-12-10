import { describe, expect, it } from "vitest";
import { APPLY, postJob, readySeeker, salonOwner } from "./fixtures";
import { createTestApp } from "./helpers";

interface Activity {
  applications: number;
  seenBySalons: number;
  profileViews: number;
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
    expect(empty.body).toEqual({ applications: 0, seenBySalons: 0, profileViews: 0 });

    const sent = await seeker.api<{ id: string }>("POST", `/v1/jobs/${job.id}/apply`, APPLY);
    expect(sent.status).toBe(201);
    const applied = await seeker.api<Activity>("GET", "/v1/me/activity");
    expect(applied.body).toEqual({ applications: 1, seenBySalons: 0, profileViews: 0 });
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
