import { sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import {
  addMobile,
  form,
  legacySeeker,
  PDF,
  PNG,
  profileInput,
  salonOwner,
  seekerWithProfile,
  verifyIdentity,
} from "./fixtures";
import { createTestApp, query } from "./helpers";

interface FullProfile {
  profile: {
    firstName: string;
    instagram: string | null;
    tiktok: string | null;
    payMin: number | null;
    payPeriod: string;
    photoUrl: string | null;
    specialties: string[];
    travelKm: number | null;
  };
  experience: { id: string; title: string; endMonth: string | null }[];
  education: { id: string; qualification: string }[];
  portfolio: { id: string; imageUrl: string; caption: string | null }[];
  verification: { identity: string; level: number; references: Record<string, string> };
}

describe("a job seeker's profile", () => {
  it("needs a job seeker's account with a verified mobile (D-41, D-61)", async () => {
    const app = createTestApp();
    expect((await app.call("/v1/me")).status).toBe(401);
    // A salon's account (Google, Apple or email) has no profile, ever.
    const salonSide = await app.person("Emailed", { kind: "salon" });
    const refused = await salonSide.api<{ hint: string }>("PUT", "/v1/me/profile", profileInput());
    expect(refused.status).toBe(403);
    expect(refused.body.hint).toContain("Job seekers have their own account");
    // A job seeker's account whose mobile came off ("Lost your number?") verifies one again.
    const lost = await legacySeeker(app, "Lost");
    const noMobile = await lost.api<{ hint: string }>("PUT", "/v1/me/profile", profileInput());
    expect(noMobile.status).toBe(403);
    expect(noMobile.body.hint).toContain("/v1/me/mobile");
    await addMobile(app, lost);
    expect((await lost.api("PUT", "/v1/me/profile", profileInput())).status).toBe(200);
  });

  it("saves the basics, then the sections", async () => {
    const app = createTestApp();
    const me = await app.person("Profile");
    expect((await me.api("GET", "/v1/me/profile")).status).toBe(404);
    // Sections need the basics first.
    expect(
      (
        await me.api("POST", "/v1/me/experience", {
          salonName: "A",
          title: "B",
          startMonth: "2020-01",
        })
      ).status,
    ).toBe(409);

    const bad = await me.api<{ errors: { path: string }[] }>(
      "PUT",
      "/v1/me/profile",
      profileInput({ postcode: "12", roles: [] }),
    );
    expect(bad.status).toBe(400);
    expect(bad.body.errors.map((e) => e.path).sort()).toEqual(["postcode", "roles"]);

    const saved = await me.api<FullProfile>(
      "PUT",
      "/v1/me/profile",
      profileInput({ instagram: "@sam.cuts", tiktok: "https://www.tiktok.com/@sam.cuts/" }),
    );
    expect(saved.status).toBe(200);
    expect(saved.body.profile.instagram).toBe("sam.cuts");
    expect(saved.body.profile.tiktok).toBe("sam.cuts");
    expect(saved.body.verification.identity).toBe("not_started");

    const details = await me.api<FullProfile>("PUT", "/v1/me/profile/details", {
      specialties: ["Balayage", "balayage", "Foils"],
      brands: ["Olaplex"],
      availableDays: ["mon", "tue"],
      employmentTypes: ["full_time"],
      travelKm: "",
      payMin: "38.5",
    });
    expect(details.status).toBe(200);
    expect(details.body.profile).toMatchObject({ payMin: 38.5, payPeriod: "hour" });
    expect(details.body.profile.specialties).toEqual(["balayage", "Foils"]);
    expect(details.body.profile.travelKm).toBeNull();

    const past = await me.api<FullProfile>("POST", "/v1/me/experience", {
      salonName: "Old Salon",
      title: "Stylist",
      startMonth: "2018-02",
      endMonth: "2020-06",
    });
    expect(past.status).toBe(201);
    const current = await me.api<FullProfile>("POST", "/v1/me/experience", {
      salonName: "New Salon",
      title: "Senior Colourist",
      startMonth: "2020-07",
    });
    // Current role first.
    expect(current.body.experience.map((e) => e.title)).toEqual(["Senior Colourist", "Stylist"]);
    const backwards = await me.api("POST", "/v1/me/experience", {
      salonName: "X",
      title: "Y",
      startMonth: "2020-07",
      endMonth: "2019-01",
    });
    expect(backwards.status).toBe(400);

    // Change a role: the whole role is sent, and a field left out is cleared.
    const pastRoleId = past.body.experience.find((e) => e.title === "Stylist")?.id as string;
    const changed = await me.api<FullProfile>("PUT", `/v1/me/experience/${pastRoleId}`, {
      salonName: "Old Salon",
      title: "Senior Stylist",
      location: "Newtown",
      startMonth: "2018-02",
    });
    expect(changed.status).toBe(200);
    expect(changed.body.experience.find((e) => e.id === pastRoleId)).toMatchObject({
      title: "Senior Stylist",
      endMonth: null,
    });
    const restored = await me.api<FullProfile>("PUT", `/v1/me/experience/${pastRoleId}`, {
      salonName: "Old Salon",
      title: "Stylist",
      startMonth: "2018-02",
      endMonth: "2020-06",
    });
    expect(restored.body.experience.find((e) => e.id === pastRoleId)).toMatchObject({
      title: "Stylist",
      endMonth: "2020-06",
    });
    expect(
      (
        await me.api("PUT", `/v1/me/experience/${pastRoleId}`, {
          salonName: "X",
          title: "Y",
          startMonth: "2020-07",
          endMonth: "2019-01",
        })
      ).status,
    ).toBe(400);

    const education = await me.api<FullProfile>("POST", "/v1/me/education", {
      qualification: "Cert III in Hairdressing",
      institution: "TAFE NSW",
      year: 2017,
    });
    expect(education.status).toBe(201);
    const eduId = education.body.education[0]?.id as string;
    expect(eduId).toMatch(/^edu_/);

    const removed = await me.api<FullProfile>("DELETE", `/v1/me/education/${eduId}`);
    expect(removed.status).toBe(200);
    expect(removed.body.education).toEqual([]);
    expect((await me.api("DELETE", `/v1/me/education/${eduId}`)).status).toBe(404);
    expect((await me.api("DELETE", "/v1/me/education/not-an-id")).status).toBe(404);

    const expId = current.body.experience[0]?.id as string;
    expect((await me.api("DELETE", `/v1/me/experience/${expId}`)).status).toBe(200);

    // Someone else can't remove your sections.
    const other = await seekerWithProfile(app, "Other");
    const pastId = past.body.experience[0]?.id as string;
    expect((await other.api("DELETE", `/v1/me/experience/${pastId}`)).status).toBe(404);
    const takeover = await other.api("PUT", `/v1/me/experience/${pastId}`, {
      salonName: "X",
      title: "Y",
      startMonth: "2020-07",
    });
    expect(takeover.status).toBe(404);

    const whoami = await me.api<{
      name: string;
      kind: string;
      profile: unknown;
      salons: unknown[];
    }>("GET", "/v1/me");
    expect(whoami.body.name).toMatch(/^Sam Tester/);
    expect(whoami.body.kind).toBe("seeker");
    expect(whoami.body.profile).not.toBeNull();
    expect(whoami.body.salons).toEqual([]);
  });

  it("uploads a photo and portfolio pictures to the media bucket", async () => {
    const app = createTestApp();
    const me = await seekerWithProfile(app, "Photo");

    const notAnImage = await me.api(
      "POST",
      "/v1/me/photo",
      form({ file: { bytes: PDF, name: "cv.pdf", type: "application/pdf" } }),
    );
    expect(notAnImage.status).toBe(415);
    expect((await me.api("POST", "/v1/me/photo", form({}))).status).toBe(400);

    const photo = await me.api<{ photoUrl: string }>(
      "POST",
      "/v1/me/photo",
      form({ file: { bytes: PNG, name: "me.png", type: "image/png" } }),
    );
    expect(photo.status).toBe(200);
    expect(photo.body.photoUrl).toMatch(/^http:\/\/localhost:8890\/media\/[0-9A-Za-z]+\.png$/);
    const key = photo.body.photoUrl.split("/").pop() as string;
    const served = await app.call(`/media/${key}`);
    expect(served.status).toBe(200);
    expect(served.headers.get("Content-Type")).toBe("image/png");

    // A new photo replaces (and deletes) the old one.
    const second = await me.api<{ photoUrl: string }>(
      "POST",
      "/v1/me/photo",
      form({ file: { bytes: PNG, name: "me2.png", type: "image/png" } }),
    );
    expect(second.body.photoUrl).not.toBe(photo.body.photoUrl);
    expect((await app.call(`/media/${key}`)).status).toBe(404);

    const item = await me.api<{ id: string; imageUrl: string; caption: string }>(
      "POST",
      "/v1/me/portfolio",
      form({ file: { bytes: PNG, name: "work.png", type: "image/png" }, caption: "Balayage" }),
    );
    expect(item.status).toBe(201);
    expect(item.body.id).toMatch(/^pfi_/);
    expect(item.body.caption).toBe("Balayage");

    // A dry run checks the file but stores nothing.
    const dry = await me.api(
      "POST",
      "/v1/me/portfolio?dry_run=true",
      form({ file: { bytes: PNG, name: "w.png", type: "image/png" } }),
    );
    expect(dry.status).toBe(201);
    const full = await me.api<FullProfile>("GET", "/v1/me/profile");
    expect(full.body.portfolio).toHaveLength(1);

    const removed = await me.api<FullProfile>("DELETE", `/v1/me/portfolio/${item.body.id}`);
    expect(removed.body.portfolio).toEqual([]);
    expect((await app.call(`/media/${item.body.imageUrl.split("/").pop()}`)).status).toBe(404);

    const gone = await me.api<{ photoUrl: null }>("DELETE", "/v1/me/photo");
    expect(gone.body.photoUrl).toBeNull();
  });

  it("changes portfolio captions and puts the photos in order", async () => {
    const app = createTestApp();
    const me = await seekerWithProfile(app, "Ordered");
    const add = async (caption: string) =>
      (
        await me.api<{ id: string }>(
          "POST",
          "/v1/me/portfolio",
          form({ file: { bytes: PNG, name: "w.png", type: "image/png" }, caption }),
        )
      ).body.id;
    const [a, b, c] = [await add("A"), await add("B"), await add("C")];

    const renamed = await me.api<{ caption: string | null }>("PATCH", `/v1/me/portfolio/${a}`, {
      caption: "  Lived-in blonde ",
    });
    expect(renamed.status).toBe(200);
    expect(renamed.body.caption).toBe("Lived-in blonde");
    const cleared = await me.api<{ caption: string | null }>("PATCH", `/v1/me/portfolio/${b}`, {
      caption: "",
    });
    expect(cleared.body.caption).toBeNull();

    const ordered = await me.api<FullProfile>("PUT", "/v1/me/portfolio/order", { ids: [c, a, b] });
    expect(ordered.status).toBe(200);
    expect(ordered.body.portfolio.map((p) => p.id)).toEqual([c, a, b]);

    // Not the whole portfolio, once each: refused, and the order stays.
    for (const ids of [
      [c, a],
      [c, a, a],
      [c, a, b, "pfi_01k6q2x8h4f7tbn3m9vz5cdr0e"],
      [c, a, "nope"],
    ]) {
      expect((await me.api("PUT", "/v1/me/portfolio/order", { ids })).status).toBe(409);
    }
    // A new one goes last, after reordering and removing.
    expect((await me.api("DELETE", `/v1/me/portfolio/${c}`)).status).toBe(200);
    const d = await add("D");
    const full = await me.api<FullProfile>("GET", "/v1/me/profile");
    expect(full.body.portfolio.map((p) => p.id)).toEqual([a, b, d]);

    // Only your own.
    const other = await seekerWithProfile(app, "Other");
    expect((await other.api("PATCH", `/v1/me/portfolio/${a}`, { caption: "Mine" })).status).toBe(
      404,
    );
    expect((await other.api("PUT", "/v1/me/portfolio/order", { ids: [a] })).status).toBe(409);
  });

  it("audits changes", async () => {
    const app = createTestApp();
    const me = await seekerWithProfile(app, "Audited");
    const whoami = await me.api<{ id: string }>("GET", "/v1/me");
    const rows = await query<{ action: string }>(
      sql`select action from audit_log where actor_id = (select id from users where email = ${me.email})`,
    );
    expect(whoami.body.id).toMatch(/^usr_/);
    expect(rows.map((r) => r.action)).toContain("profile.created");
  });
});

describe("an account's name", () => {
  it("is set by an employer, and by a job seeker's profile", async () => {
    const app = createTestApp();
    const { owner } = await salonOwner(app);
    expect((await owner.api("PATCH", "/v1/me", { name: "  " })).status).toBe(400);
    const dry = await owner.api<{ name: string }>("PATCH", "/v1/me?dry_run=true", {
      name: "Not Saved",
    });
    expect(dry.body.name).toBe("Not Saved");
    const renamed = await owner.api<{ name: string }>("PATCH", "/v1/me", {
      name: " Olive Owner ",
    });
    expect(renamed.status).toBe(200);
    expect(renamed.body.name).toBe("Olive Owner");
    expect((await owner.api<{ name: string }>("GET", "/v1/me")).body.name).toBe("Olive Owner");

    const seeker = await seekerWithProfile(app, "Named");
    const refused = await seeker.api<{ hint: string }>("PATCH", "/v1/me", { name: "Other" });
    expect(refused.status).toBe(409);
    expect(refused.body.hint).toContain("/v1/me/profile");
  });
});

describe("deleting an account", () => {
  it("removes the person, their files and the salon they created", async () => {
    const app = createTestApp();
    const me = await seekerWithProfile(app, "Leaving");
    await verifyIdentity(me);
    const photo = await me.api<{ photoUrl: string }>(
      "POST",
      "/v1/me/photo",
      form({ file: { bytes: PNG, name: "me.png", type: "image/png" } }),
    );
    const key = photo.body.photoUrl.split("/").pop() as string;

    const deleted = await me.api("DELETE", "/v1/me");
    expect(deleted.status).toBe(200);
    expect((await me.api("GET", "/v1/me")).status).toBe(401);
    expect((await app.call(`/media/${key}`)).status).toBe(404);
    const left = await query(sql`select 1 from users where email = ${me.email}`);
    expect(left).toHaveLength(0);

    const { owner, salon } = await salonOwner(app);
    expect((await owner.api("DELETE", "/v1/me")).status).toBe(200);
    const salons = await query(sql`select 1 from salons where name = ${salon.name}`);
    expect(salons).toHaveLength(0);
  });
});

describe("keeping a profile current (D-24)", () => {
  const setBack = (email: string) =>
    query(
      sql`update seeker_profiles set updated_at = now() - interval '100 days' where user_id = (select id from users where email = ${email})`,
    );
  const updatedAt = async (me: Awaited<ReturnType<typeof seekerWithProfile>>) => {
    const res = await me.api<{ profile: { updatedAt: string } }>("GET", "/v1/me/profile");
    return new Date(res.body.profile.updatedAt).getTime();
  };
  const recent = (t: number) => Date.now() - t < 60_000;

  it("moves when a part changes, or when they say it's still current", async () => {
    const app = createTestApp();
    const me = await seekerWithProfile(app, "Current");
    expect(recent(await updatedAt(me))).toBe(true);

    await setBack(me.email);
    expect(recent(await updatedAt(me))).toBe(false);
    const added = await me.api("POST", "/v1/me/experience", {
      salonName: "Salon",
      title: "Stylist",
      startMonth: "2021-01",
    });
    expect(added.status).toBe(201);
    expect(recent(await updatedAt(me))).toBe(true);

    await setBack(me.email);
    const confirmed = await me.api<{ profile: { updatedAt: string } }>(
      "POST",
      "/v1/me/profile/current",
    );
    expect(confirmed.status).toBe(200);
    expect(recent(new Date(confirmed.body.profile.updatedAt).getTime())).toBe(true);
    const audit = await query(
      sql`select 1 from audit_log where action = 'profile.confirmed_current' and target_id = (select id::text from users where email = ${me.email})`,
    );
    expect(audit).toHaveLength(1);
  });

  it("needs a profile first", async () => {
    const app = createTestApp();
    const me = await app.person("No profile yet");
    expect((await me.api("POST", "/v1/me/profile/current")).status).toBe(409);
  });
});
