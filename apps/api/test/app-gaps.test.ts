/**
 * What the app's UX audit asked the API for (2026-12-11): why a check failed, applied and saved
 * marks on job lists, when an application last moved, searching by city, new-job pushes (D-48),
 * what deleting an account does to a salon, editing a qualification, and re-sending an
 * endorsement request.
 */
import { encodeId } from "@salonstaff/shared";
import { sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import {
  APPLY,
  form,
  PDF,
  type Person,
  postJob,
  profileInput,
  readySeeker,
  salonOwner,
  seekerWithProfile,
  uid,
} from "./fixtures";
import { createTestApp, query } from "./helpers";
import { admin, seedCheck, staffMember, userIdOf } from "./staff";

type App = ReturnType<typeof createTestApp>;
type Job = { id: string; path: string; applied: boolean; saved: boolean };
type Search = { items: Job[]; total: number };

const anonymous = async <T>(app: App, path: string) => {
  const response = await app.call(path);
  return { status: response.status, body: (await response.json()) as T };
};

describe("why a check failed", () => {
  type Checks = { checks: { id: string; status: string; message: string | null }[] };

  it("tells its owner the reason staff chose, and nothing while it's waiting", async () => {
    const app = createTestApp();
    const seeker = await seekerWithProfile(app, "Refused");
    const check = await seedCheck(await userIdOf(seeker.email));
    const id = encodeId("check", check.id);
    const mine = async () =>
      (await seeker.api<Checks>("GET", "/v1/me/checks")).body.checks.find((c) => c.id === id);
    expect(await mine()).toMatchObject({ status: "pending", message: null });

    const support = await staffMember("support");
    const decided = await admin(support, "POST", `/checks/${id}/decision`, {
      decision: "failed",
      reason: "visa_expired",
      note: "It ended 3 March.",
    });
    expect(decided.status).toBe(200);
    expect(await mine()).toMatchObject({
      status: "failed",
      message: "VEVO shows your visa has expired. It ended 3 March.",
    });
  });

  it("says a check nobody reviewed has expired, and keeps staff's note on a pass to staff", async () => {
    const app = createTestApp();
    const seeker = await seekerWithProfile(app, "Expired");
    const userId = await userIdOf(seeker.email);
    const expired = await seedCheck(userId, {
      status: "failed",
      reviewNote: "Expired without review",
      decidedAt: new Date(),
    });
    const passed = await seedCheck(userId, { kind: "qualification" });
    const support = await staffMember("support");
    await admin(support, "POST", `/checks/${encodeId("check", passed.id)}/decision`, {
      decision: "verified",
      note: "Rang the college to confirm",
    });
    const { checks } = (await seeker.api<Checks>("GET", "/v1/me/checks")).body;
    expect(checks.find((c) => c.id === encodeId("check", expired.id))?.message).toContain(
      "expired",
    );
    expect(checks.find((c) => c.id === encodeId("check", passed.id))).toMatchObject({
      status: "verified",
      message: null,
    });
  });
});

describe("applied and saved on job lists", () => {
  it("marks the signed-in person's jobs, and nobody else's", async () => {
    const app = createTestApp();
    const tag = `Marks ${uid()}`;
    const { owner } = await salonOwner(app, { name: `${tag} Salon` });
    const applied = await postJob(owner, { title: `${tag} applied` });
    const saved = await postJob(owner, { title: `${tag} saved` });
    const neither = await postJob(owner, { title: `${tag} neither` });
    const seeker = await readySeeker(app, "Marker");

    const application = await seeker.api<{ id: string; job: Job }>(
      "POST",
      `/v1/jobs/${applied.id}/apply`,
      APPLY,
    );
    expect(application.status).toBe(201);
    expect(application.body.job.applied).toBe(true);
    expect((await seeker.api("POST", `/v1/jobs/${saved.id}/save`)).status).toBe(200);

    const marks = (items: Job[]) =>
      Object.fromEntries(items.map((j) => [j.id, [j.applied, j.saved]]));
    const expected = {
      [applied.id]: [true, false],
      [saved.id]: [false, true],
      [neither.id]: [false, false],
    };
    const q = encodeURIComponent(tag);
    const search = await seeker.api<Search>("GET", `/v1/jobs?q=${q}`);
    expect(marks(search.body.items)).toEqual(expected);

    // Signed out, and to someone else: nothing is marked.
    const nobody = await anonymous<Search>(app, `/v1/jobs?q=${q}`);
    expect(nobody.body.items.every((j) => !j.applied && !j.saved)).toBe(true);
    const other = await seekerWithProfile(app, "Other");
    const theirs = await other.api<Search>("GET", `/v1/jobs?q=${q}`);
    expect(theirs.body.items.every((j) => !j.applied && !j.saved)).toBe(true);

    // The same marks on the saved list, their applications and the salon's page.
    const savedList = await seeker.api<{ items: Job[] }>("GET", "/v1/me/saved");
    expect(marks(savedList.body.items)).toEqual({ [saved.id]: [false, true] });
    const applications = await seeker.api<{ items: { job: Job }[] }>("GET", "/v1/me/applications");
    expect(marks(applications.body.items.map((a) => a.job))).toEqual({
      [applied.id]: [true, false],
    });

    // The ad says which application is theirs; withdrawn, it says none.
    type Ad = { job: Job; viewer: { applied: boolean; applicationId: string | null } | null };
    const ad = (who: Person, path: string) =>
      who.api<Ad>("GET", `/v1/jobs/by-path?path=${encodeURIComponent(path)}`);
    const mine = await ad(seeker, applied.path);
    expect(mine.body.viewer).toMatchObject({ applied: true, applicationId: application.body.id });
    expect(mine.body.job.applied).toBe(true);
    expect((await ad(seeker, saved.path)).body.viewer).toMatchObject({
      applied: false,
      applicationId: null,
    });
    expect((await anonymous<Ad>(app, `/v1/jobs/by-path?path=${applied.path}`)).body.viewer).toBe(
      null,
    );
    expect(
      (await seeker.api("POST", `/v1/me/applications/${application.body.id}/withdraw`)).status,
    ).toBe(200);
    expect((await ad(seeker, applied.path)).body.viewer).toMatchObject({
      applied: false,
      applicationId: null,
    });
    const after = await seeker.api<Search>("GET", `/v1/jobs?q=${q}`);
    expect(marks(after.body.items)[applied.id]).toEqual([false, false]);
  });
});

describe("when an application last moved", () => {
  it("is empty until the salon moves it on", async () => {
    const app = createTestApp();
    const { owner } = await salonOwner(app);
    const job = await postJob(owner);
    const seeker = await readySeeker(app, "Mover");
    const sent = await seeker.api<{ id: string }>("POST", `/v1/jobs/${job.id}/apply`, APPLY);
    type Mine = { id: string; status: string; statusChangedAt: string | null };
    const list = async () =>
      (await seeker.api<{ items: Mine[] }>("GET", "/v1/me/applications")).body.items[0];
    expect(await list()).toMatchObject({ status: "submitted", statusChangedAt: null });

    const before = Date.now();
    await owner.api("PATCH", owner.at(`/applications/${sent.body.id}`), { status: "shortlisted" });
    const moved = await list();
    expect(moved?.status).toBe("shortlisted");
    expect(new Date(moved?.statusChangedAt as string).getTime()).toBeGreaterThanOrEqual(
      before - 1000,
    );
    const one = await seeker.api<Mine>("GET", `/v1/me/applications/${sent.body.id}`);
    expect(one.body.statusChangedAt).toBe(moved?.statusChangedAt);
  });
});

describe("searching jobs by city", () => {
  it("finds jobs around a capital city by its name, and not ones far from it", async () => {
    const app = createTestApp();
    const { owner } = await salonOwner(app);
    // Suburbs nobody else has, placed by their postcodes: Parramatta's (about 20km from the
    // centre of Sydney) and Newcastle's (about 120km).
    const near = `Citytest ${uid()}`;
    const far = `Citytest ${uid()}`;
    const inSydney = await postJob(owner, { suburb: near, postcode: "2150" });
    await postJob(owner, { suburb: far, postcode: "2300" });
    const slug = (suburb: string) => suburb.toLowerCase().replace(" ", "-");
    const search = (q: string, suburb: string) =>
      anonymous<Search>(app, `/v1/jobs?q=${q}&suburb=${slug(suburb)}`);

    expect((await search("sydney", near)).body.items.map((j) => j.id)).toEqual([inSydney.id]);
    expect((await search("Sydney", near)).body.total).toBe(1);
    expect((await search("sydney", far)).body.total).toBe(0);
    expect((await search("melbourne", near)).body.total).toBe(0);
  });
});

describe("new jobs near you (D-48)", () => {
  const token = () =>
    Array.from({ length: 64 }, () => Math.floor(Math.random() * 16).toString(16)).join("");

  /** A job seeker with the app on a phone, in Surry Hills unless told otherwise. */
  async function withPhone(app: App, name: string, profile: Record<string, unknown> = {}) {
    const person = await app.person(name);
    expect(
      (await person.api("PUT", "/v1/me/profile", profileInput({ roles: ["educator"], ...profile })))
        .status,
    ).toBe(200);
    expect(
      (await person.api("PUT", "/v1/me/push-device", { platform: "ios", token: token() })).status,
    ).toBe(200);
    return { ...person, userId: await userIdOf(person.email) };
  }

  it("pushes a job that goes live to the people it suits, once", async () => {
    const app = createTestApp();
    const { owner, salon } = await salonOwner(app);
    const title = `Educator ${uid()}`;
    const pushes = (who: { userId: string }) =>
      app.sent.filter((m) => m.to === `push+${who.userId}@local.test` && m.text.includes(title));

    const nearby = await withPhone(app, "Nearby");
    const otherRole = await withPhone(app, "Otherrole", { roles: ["barber"] });
    const notLooking = await withPhone(app, "Notlooking", { openToWork: false });
    // Newcastle is about 120km away: too far by default, fine for someone who'd travel 200km.
    const tooFar = await withPhone(app, "Toofar", { suburb: "Newcastle", postcode: "2300" });
    const switchedOff = await withPhone(app, "Switchedoff");
    await switchedOff.api("PUT", "/v1/me/notifications", {
      messages: { push: true, email: true },
      applications: { push: true, email: true },
      account: { push: true, email: true },
      new_jobs: { push: false, email: true },
    });
    const hidden = await withPhone(app, "Hidden");
    expect((await hidden.api("PUT", `/v1/me/hidden-salons/${salon.id}`)).status).toBe(200);
    const noPhone = await seekerWithProfile(app, "Nophone");
    const travels = await withPhone(app, "Travels", { suburb: "Newcastle", postcode: "2300" });
    expect(
      (
        await query(
          sql`update seeker_profiles set travel_km = 200 where user_id = ${travels.userId} returning user_id`,
        )
      ).length,
    ).toBe(1);

    // A draft tells nobody.
    const job = await postJob(owner, { title, role: "educator" }, false);
    expect(app.sent.filter((m) => m.text.includes(title))).toEqual([]);

    expect((await owner.api("POST", owner.at(`/jobs/${job.id}/publish`))).status).toBe(200);
    const [push] = pushes(nearby);
    expect(pushes(nearby)).toHaveLength(1);
    expect(push?.subject).toBe(`Push: New job: ${title}`);
    // The link is the job's public page: the app opens its own job screen for it.
    expect(push?.text).toContain(`Opens: http://localhost:5300${job.path}`);
    expect(pushes(travels)).toHaveLength(1);
    for (const person of [otherRole, notLooking, tooFar, switchedOff, hidden]) {
      expect(pushes(person), person.name).toEqual([]);
    }
    // Push only: nobody gets an email about it.
    expect(app.sent.filter((m) => m.text.includes(title) && !m.to.startsWith("push+"))).toEqual([]);
    expect(app.sent.filter((m) => m.to === noPhone.email && m.text.includes(title))).toEqual([]);

    // Closed and relisted: nobody hears about it a second time.
    expect((await owner.api("POST", owner.at(`/jobs/${job.id}/close`))).status).toBe(200);
    expect((await owner.api("POST", owner.at(`/jobs/${job.id}/publish`))).status).toBe(200);
    expect(pushes(nearby)).toHaveLength(1);
  });

  it("never tells the salon's own team, and tells people when a job is made and published at once", async () => {
    const app = createTestApp();
    const { owner } = await salonOwner(app);
    const title = `Educator ${uid()}`;
    // Someone on the salon's team who is also looking for work.
    const manager = await withPhone(app, "Manager");
    await query(
      sql`insert into salon_members (salon_id, user_id, role)
          select m.salon_id, ${manager.userId}, 'manager' from salon_members m
          where m.user_id = ${await userIdOf(owner.email)}`,
    );
    const nearby = await withPhone(app, "Nearby");

    await postJob(owner, { title, role: "educator" });
    const to = (userId: string) =>
      app.sent.filter((m) => m.to === `push+${userId}@local.test` && m.text.includes(title));
    expect(to(nearby.userId)).toHaveLength(1);
    expect(to(manager.userId)).toEqual([]);
  });
});

describe("what deleting your account does to a salon", () => {
  it("says a salon you made and solely own would be deleted", async () => {
    const app = createTestApp();
    const { owner, salon } = await salonOwner(app);
    const me = await owner.api<{ salons: { id: string; onAccountDeletion: string }[] }>(
      "GET",
      "/v1/me",
    );
    expect(me.body.salons).toEqual([
      expect.objectContaining({ id: salon.id, onAccountDeletion: "deleted" }),
    ]);
    // A second owner: it would stay.
    await query(
      sql`insert into salon_members (salon_id, user_id, role)
          select m.salon_id, u.id, 'owner' from salon_members m, users u
          where m.user_id = ${await userIdOf(owner.email)}
            and u.email = ${(await app.person("Coowner", { role: "employer" })).email}`,
    );
    const now = await owner.api<{ salons: { onAccountDeletion: string }[] }>("GET", "/v1/me");
    expect(now.body.salons[0]?.onAccountDeletion).toBe("kept");
  });
});

describe("changing a qualification", () => {
  type Profile = { education: { id: string; qualification: string; year: number | null }[] };

  it("replaces an entry, but not once its certificate is with staff", async () => {
    const app = createTestApp();
    const seeker = await seekerWithProfile(app, "Studied");
    const added = await seeker.api<Profile>("POST", "/v1/me/education", {
      qualification: "Cert III in Hairdresing",
      institution: "TAFE NSW",
      year: 2019,
    });
    const id = added.body.education[0]?.id as string;

    const dry = await seeker.api<Profile>("PUT", `/v1/me/education/${id}?dry_run=true`, {
      qualification: "Changed",
    });
    expect(dry.status).toBe(200);
    expect(dry.body.education[0]?.qualification).toBe("Cert III in Hairdresing");
    const changed = await seeker.api<Profile>("PUT", `/v1/me/education/${id}`, {
      qualification: "Certificate III in Hairdressing",
      institution: "TAFE NSW",
    });
    expect(changed.status).toBe(200);
    expect(changed.body.education).toEqual([
      expect.objectContaining({ id, qualification: "Certificate III in Hairdressing", year: null }),
    ]);

    expect((await seeker.api("PUT", `/v1/me/education/${id}`, { qualification: "" })).status).toBe(
      400,
    );
    const stranger = await seekerWithProfile(app, "Stranger");
    expect(
      (await stranger.api("PUT", `/v1/me/education/${id}`, { qualification: "Mine now" })).status,
    ).toBe(404);

    const sent = await seeker.api(
      "POST",
      "/v1/me/checks/qualification",
      form({ file: { bytes: PDF, name: "c.pdf", type: "application/pdf" }, educationId: id }),
    );
    expect(sent.status).toBe(201);
    const refused = await seeker.api<{ code: string; hint: string }>(
      "PUT",
      `/v1/me/education/${id}`,
      { qualification: "Diploma of Everything" },
    );
    expect(refused.status).toBe(409);
    expect(refused.body.hint).toBeTruthy();
    const still = await seeker.api<Profile>("GET", "/v1/me/profile");
    expect(still.body.education[0]?.qualification).toBe("Certificate III in Hairdressing");
  });
});

describe("sending an endorsement request again", () => {
  it("emails a new link a day later, once a day, while it's still waiting", async () => {
    const app = createTestApp();
    const seeker = await seekerWithProfile(app, "Asker");
    const refereeEmail = `referee-${uid()}@example.test`;
    const asked = await seeker.api<{ id: string; linkExpiresAt: string }>(
      "POST",
      "/v1/me/endorsements",
      { refereeName: "Olive", refereeEmail, note: "Would mean a lot!" },
    );
    expect(asked.status).toBe(201);
    const links = () =>
      app.sent
        .filter((m) => m.to === refereeEmail)
        .map((m) => m.text.match(/\/endorse\/([A-Za-z0-9_-]+)/)?.[1] as string);
    const resend = () =>
      seeker.api<{ id: string; status: string }>(
        "POST",
        `/v1/me/endorsements/${asked.body.id}/resend`,
      );

    // Just asked: not yet.
    expect((await resend()).status).toBe(429);
    expect(links()).toHaveLength(1);

    await query(
      sql`update seeker_endorsements set created_at = now() - interval '25 hours'
          where referee_email = ${refereeEmail}`,
    );
    const dry = await seeker.api(
      "POST",
      `/v1/me/endorsements/${asked.body.id}/resend?dry_run=true`,
    );
    // A dry run sends nothing and doesn't use up the day's resend.
    expect(dry.status).toBe(200);
    expect(links()).toHaveLength(1);
    const again = await resend();
    expect(again.status).toBe(200);
    expect(again.body).toMatchObject({ id: asked.body.id, status: "requested" });
    const [first, second] = links();
    expect(links()).toHaveLength(2);
    expect(second).toBeTruthy();
    expect(second).not.toBe(first);
    expect(app.sent.findLast((m) => m.to === refereeEmail)?.text).toContain("Would mean a lot!");
    // The old link is dead, the new one works.
    expect((await app.call(`/v1/endorsements/${first}`)).status).toBe(404);
    expect((await app.call(`/v1/endorsements/${second}`)).status).toBe(200);
    // Once a day.
    expect((await resend()).status).toBe(429);

    const stranger = await seekerWithProfile(app, "Stranger");
    expect((await stranger.api("POST", `/v1/me/endorsements/${asked.body.id}/resend`)).status).toBe(
      404,
    );
  });
});
