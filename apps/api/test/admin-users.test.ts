import { env } from "cloudflare:test";
import { schema } from "@salonstaff/db";
import { encodeId, type VerificationStatus, verificationScore } from "@salonstaff/shared";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import type { Env } from "../src/env";
import { APP_ORIGIN, codeFor, createTestApp, withDb } from "./helpers";
import {
  admin,
  auditFor,
  confirm,
  register,
  SKIP,
  seedCheck,
  seedJob,
  seedSalon,
  staffMember,
  userIdOf,
} from "./staff";

type Body = Record<string, unknown>;
type User = {
  id: string;
  name: string;
  email: string | null;
  banned_at: string | null;
  open_flags: number;
  kind: "seeker" | "salon";
};
type Page<T> = { data: T[]; next_cursor: string | null };
const { person, call, sent } = createTestApp();

/** Signs in with an email code, as the website does. */
async function signInWithCode(email: string) {
  const post = (path: string, body: unknown) =>
    call(path, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: APP_ORIGIN },
      body: JSON.stringify(body),
    });
  await post("/v1/auth/email-otp/send-verification-otp", { email, type: "sign-in" });
  return post("/v1/auth/sign-in/email-otp", { email, otp: codeFor(sent, email) });
}

async function someone(name = "Bea", role: "seeker" | "employer" = "seeker") {
  const who = await person(name, { role });
  const id = await userIdOf(who.email);
  return { ...who, uuid: id, id: encodeId("user", id) };
}

const sessionOf = async (cookie: string) =>
  (await (
    await call("/v1/auth/get-session", { headers: { Cookie: cookie } })
  ).json()) as Body | null;

describe("finding people", () => {
  it("searches by email, name, phone and verification ID, and filters", async () => {
    const support = await staffMember("support");
    const bea = await someone("Bea");
    const ref = `SSV-${crypto.randomUUID().slice(0, 4).toUpperCase()}-${crypto.randomUUID().slice(0, 4).toUpperCase()}`;
    await seedCheck(bea.uuid, {
      kind: "identity",
      provider: "mock",
      status: "verified",
      reference: ref,
      result: { nameMatched: true },
    });
    const phone = `+6141${String(Math.floor(Math.random() * 1e7)).padStart(7, "0")}`;
    await withDb((db) =>
      db
        .update(schema.users)
        .set({ phoneNumber: phone, name: `Beatrix ${bea.uuid.slice(0, 6)}` })
        .where(eq(schema.users.id, bea.uuid)),
    );

    for (const q of [
      bea.email,
      `Beatrix ${bea.uuid.slice(0, 6)}`,
      `0${phone.slice(3)}`,
      ref.toLowerCase(),
    ]) {
      const found = await admin<Page<User & { id_verified: boolean }>>(
        support,
        "GET",
        `/users?q=${encodeURIComponent(q)}`,
      );
      expect(found.status).toBe(200);
      expect(found.body.data.map((u) => u.id)).toEqual([bea.id]);
      expect(found.body.data[0]?.id_verified).toBe(true);
    }
    // A job seeker's account (D-61).
    const seekers = await admin<Page<User>>(
      support,
      "GET",
      `/users?q=${encodeURIComponent(bea.email)}&kind=seeker`,
    );
    expect(seekers.body.data.map((u) => u.kind)).toEqual(["seeker"]);
    const salons = await admin<Page<User>>(
      support,
      "GET",
      `/users?q=${encodeURIComponent(bea.email)}&kind=salon`,
    );
    expect(salons.body.data).toEqual([]);
    const paged = await admin<Page<User>>(support, "GET", "/users?limit=1");
    expect(paged.body.data).toHaveLength(1);
    expect(paged.body.next_cursor).toBeTruthy();
  });

  it("gives a job seeker's verification: the score and each check; none for a salon account", async () => {
    const support = await staffMember("support");
    const cara = await someone("Cara");
    const owner = await someone("Cal", "employer");
    await seedCheck(cara.uuid, {
      kind: "identity",
      provider: "mock",
      status: "verified",
      result: { nameMatched: true },
    });
    // A visa holder's My VEVO check, waiting for their email (D-08).
    await seedCheck(cara.uuid, {
      provider: "my_vevo",
      providerRef: crypto.randomUUID().slice(0, 10),
      status: "requires_input",
      result: { basis: "visa" },
    });
    type Verification = {
      score: number;
      mobile: boolean;
      email: boolean;
      identity: VerificationStatus;
      right_to_work: VerificationStatus;
      qualification: VerificationStatus;
    };
    const found = await admin<Page<User & { verification: Verification | null }>>(
      support,
      "GET",
      `/users?q=${encodeURIComponent(cara.email)}&kind=seeker`,
    );
    const v = found.body.data[0]?.verification as Verification;
    expect(v).toMatchObject({
      identity: "verified",
      right_to_work: "requires_input",
      qualification: "not_started",
    });
    expect(v.score).toBe(verificationScore({ ...v, rightToWork: v.right_to_work }));
    expect(v.score).toBeGreaterThanOrEqual(30);
    const page = await admin<{ user: { verification: Verification | null } }>(
      support,
      "GET",
      `/users/${cara.id}`,
    );
    expect(page.body.user.verification).toEqual(v);

    // Filtering by score: the database works it out the same way as the rule.
    const byScore = async (query: string) =>
      (
        await admin<Page<User>>(
          support,
          "GET",
          `/users?q=${encodeURIComponent(cara.email)}&${query}`,
        )
      ).body.data.map((u) => u.id);
    expect(await byScore(`score_min=${v.score}&score_max=${v.score}`)).toEqual([cara.id]);
    expect(await byScore(`score_min=${v.score + 1}`)).toEqual([]);
    expect(await byScore(`score_max=${v.score - 1}`)).toEqual([]);
    expect((await admin(support, "GET", "/users?score_min=101")).status).toBe(400);

    const salon = await admin<Page<User & { verification: Verification | null }>>(
      support,
      "GET",
      `/users?q=${encodeURIComponent(owner.email)}`,
    );
    expect(salon.body.data[0]).toMatchObject({ kind: "salon", verification: null });
    // Only job seekers have a score.
    const salonByScore = await admin<Page<User>>(
      support,
      "GET",
      `/users?q=${encodeURIComponent(owner.email)}&score_min=0`,
    );
    expect(salonByScore.body.data).toEqual([]);
  });

  it("shows a person's page: checks without evidence, applications, salons and flags", async () => {
    const support = await staffMember("support");
    const bea = await someone("Bea");
    await seedCheck(bea.uuid);
    const salon = await seedSalon();
    const job = await seedJob(salon.id);
    await withDb((db) =>
      db.insert(schema.applications).values({ jobId: job.id, seekerId: bea.uuid }),
    );

    const { status, body } = await admin<Body & { checks: Body[]; applications: Body[] }>(
      support,
      "GET",
      `/users/${bea.id}`,
    );
    expect(status).toBe(200);
    expect(body.checks[0]).toMatchObject({
      kind: "right_to_work",
      status: "pending",
      result: null,
    });
    expect(JSON.stringify(body)).not.toContain("0123456789012");
    expect(body.applications[0]).toMatchObject({
      job: { title: job.title },
      salon: { name: salon.name },
    });
    expect(body.active_sessions).toBeGreaterThanOrEqual(1);
    expect(
      (await admin(support, "GET", `/users/${encodeId("user", crypto.randomUUID())}`)).status,
    ).toBe(404);
  });

  it("shows their whole profile, every endorsement, and how and where they sign in", async () => {
    const support = await staffMember("support");
    const cam = await someone("Cam");
    await withDb(async (db) => {
      await db.insert(schema.seekerProfiles).values({
        userId: cam.uuid,
        firstName: "Cam",
        lastName: "Ng",
        about: "Colourist for eight years.",
        suburb: "Fitzroy",
        state: "VIC",
        postcode: "3065",
        rightToWork: "citizen",
        specialties: ["Balayage"],
        payMin: 35,
      });
      await db.insert(schema.seekerExperience).values({
        userId: cam.uuid,
        salonName: "Cut Above",
        title: "Senior stylist",
        startMonth: "2020-02",
      });
      await db
        .insert(schema.seekerEducation)
        .values({ userId: cam.uuid, qualification: "Cert III in Hairdressing" });
      // Asked for and not written: salons never see it, staff do.
      await db.insert(schema.seekerEndorsements).values({
        userId: cam.uuid,
        refereeEmail: "ref@example.test",
        refereeName: "Ref",
      });
    });

    const { status, body } = await admin<
      Body & {
        profile: Body & { experience: Body[]; education: Body[] };
        endorsements: Body[];
        sign_in: Body & { recent_sessions: Body[] };
      }
    >(support, "GET", `/users/${cam.id}`);
    expect(status).toBe(200);
    expect(body.profile).toMatchObject({
      about: "Colourist for eight years.",
      specialties: ["Balayage"],
      pay_min: 35,
      share_path: null,
    });
    expect(body.profile.experience[0]).toMatchObject({ salon_name: "Cut Above", end_month: null });
    expect(body.profile.education[0]).toMatchObject({
      qualification: "Cert III in Hairdressing",
      check_status: null,
    });
    expect(body.endorsements[0]).toMatchObject({ status: "requested", referee_name: "Ref" });
    expect(body.sign_in).toMatchObject({ providers: [], mobile_verified: true });
    expect(body.sign_in.recent_sessions[0]).toMatchObject({ active: true });
    // Never a session token.
    const [session] = await withDb((db) =>
      db.select().from(schema.sessions).where(eq(schema.sessions.userId, cam.uuid)),
    );
    expect(JSON.stringify(body)).not.toContain(session?.token);
  });
});

describe("App Review's accounts (D-28, D-61)", () => {
  it("are marked: the salon account by its email, the job seeker's by its mobile", async () => {
    const support = await staffMember("support");
    const reviewEmail = `review-${crypto.randomUUID().slice(0, 8)}@example.test`;
    const salonSide = await person("Jane", { email: reviewEmail, kind: "salon" });
    const seekerSide = await person("Jane", { email: reviewEmail, kind: "seeker" });
    const mobile = (await seekerSide.api<{ phoneNumber: string }>("GET", "/v1/me")).body
      .phoneNumber;
    const review = {
      APP_REVIEW_EMAIL: reviewEmail,
      APP_REVIEW_MOBILE: mobile,
      APP_REVIEW_CODE: "246810",
    };
    const idOf = async (who: typeof salonSide) =>
      (await who.api<{ id: string }>("GET", "/v1/me")).body.id;
    const [salonId, seekerId] = [await idOf(salonSide), await idOf(seekerSide)];

    const found = await admin<Page<User & { app_review: boolean }>>(
      support,
      "GET",
      `/users?q=${encodeURIComponent(reviewEmail)}`,
      undefined,
      review,
    );
    expect(found.body.data).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: salonId, kind: "salon", app_review: true }),
        expect.objectContaining({ id: seekerId, kind: "seeker", app_review: true }),
      ]),
    );

    // With no review accounts set, neither is one.
    const without = await admin<Body & { user: User & { app_review: boolean } }>(
      support,
      "GET",
      `/users/${salonId}`,
    );
    expect(without.body.user).toMatchObject({ kind: "salon", app_review: false });
  });
});

describe("flags", () => {
  it("adds and resolves a flag, each audited", async () => {
    const support = await staffMember("support");
    const bea = await someone();
    const flagged = await admin<{ id: string }>(support, "POST", `/users/${bea.id}/flags`, {
      reason: "Reported by a salon",
    });
    expect(flagged.status).toBe(201);
    const list = await admin<Page<User>>(
      support,
      "GET",
      `/users?flagged=true&q=${encodeURIComponent(bea.email)}`,
    );
    expect(list.body.data[0]?.open_flags).toBe(1);

    const resolved = await admin<Body>(support, "POST", `/flags/${flagged.body.id}/resolve`);
    expect(resolved.body.resolved_at).toBeTruthy();
    const actions = (await auditFor(bea.uuid)).map((row) => row.action);
    expect(actions).toEqual(expect.arrayContaining(["user.flagged", "user.flag_resolved"]));
  });
});

describe("banning", () => {
  it("signs them out at once, stops them signing in again, and can be lifted", async () => {
    const support = await staffMember("support");
    // No mobile, so an email code signs them in (job seekers use their mobile, D-41).
    const bea = await someone("Bea", "employer");
    expect(await sessionOf(bea.cookie)).toMatchObject({ user: { email: bea.email } });

    const unconfirmed = await admin<Body>(support, "POST", `/users/${bea.id}/ban`, {
      reason: "Fake profile",
    });
    expect(unconfirmed.body.code).toBe("confirmation_required");
    expect(await sessionOf(bea.cookie)).not.toBeNull();

    const banned = await admin<User>(support, "POST", `/users/${bea.id}/ban`, {
      reason: "Fake profile",
      confirmation: SKIP,
    });
    expect(banned.status).toBe(200);
    expect(banned.body.banned_at).toBeTruthy();
    expect(await sessionOf(bea.cookie)).toBeNull();
    // Signing in again is refused while banned.
    expect((await signInWithCode(bea.email)).status).toBe(403);
    const [audit] = await auditFor(bea.uuid, "user.banned");
    expect(audit).toMatchObject({
      actorType: "staff",
      actorId: support.id,
      reason: "Fake profile",
    });

    const lifted = await admin<User>(support, "POST", `/users/${bea.id}/unban`);
    expect(lifted.body.banned_at).toBeNull();
    expect((await signInWithCode(bea.email)).status).toBe(200);
  });

  it("is confirmed with the staff member's passkey when they have one", async () => {
    const support = await staffMember("support");
    const { device } = await register(support);
    const bea = await someone();
    const confirmation = await confirm(support, device, "user.ban", bea.id);
    const banned = await admin(support, "POST", `/users/${bea.id}/ban`, {
      reason: "Scam ads",
      confirmation,
    });
    expect(banned.status).toBe(200);
    const [audit] = await auditFor(bea.uuid, "user.banned");
    expect(audit?.confirmedWith).toBeTruthy();
  });

  it("signs someone out everywhere without banning them", async () => {
    const support = await staffMember("support");
    const bea = await someone();
    const done = await admin<Body>(support, "POST", `/users/${bea.id}/sign-out-everywhere`);
    expect(done.body.sessions_ended).toBeGreaterThanOrEqual(1);
    expect(await sessionOf(bea.cookie)).toBeNull();
  });

  it("resets their verifications, so they can verify again (D-24)", async () => {
    const support = await staffMember("support");
    const readonly = await staffMember("readonly");
    const bea = await someone();
    await seedCheck(bea.uuid, { kind: "identity", status: "verified", provider: "mock" });
    await seedCheck(bea.uuid);
    expect((await admin(readonly, "POST", `/users/${bea.id}/reset-verifications`, {})).status).toBe(
      403,
    );

    const done = await admin<Body>(support, "POST", `/users/${bea.id}/reset-verifications`, {
      reason: "Testing verification again",
    });
    expect(done.status).toBe(200);
    expect(done.body.checks_removed).toBe(2);
    const page = await admin<{ checks: Body[] }>(support, "GET", `/users/${bea.id}`);
    expect(page.body.checks).toEqual([]);
    const [audit] = await auditFor(bea.uuid, "user.verifications_reset");
    expect(audit?.reason).toBe("Testing verification again");
  });
});

describe("logging in as someone (local development only)", () => {
  // Sent as local development sends it: no Cloudflare Access, the staff picker says who you are.
  const LOCAL = { ACCESS_AUD: "" };
  // ENVIRONMENT unset, as deployed (cloudflare.config.ts never sets it).
  const UNSET = { ENVIRONMENT: undefined } as unknown as Partial<Env>;
  type SignedIn = { token: string; sign_in_url: string; app_url: string };
  const toWebsite = (token: string, overrides = {}) =>
    call(
      "/v1/dev/session",
      {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded", Origin: APP_ORIGIN },
        body: new URLSearchParams({ token }),
      },
      overrides,
    );

  it("signs the website and the app in as them, and is audited", async () => {
    const support = await staffMember("support");
    const bea = await someone();
    const done = await admin<SignedIn>(
      support,
      "POST",
      `/users/${bea.id}/sign-in-as`,
      undefined,
      LOCAL,
    );
    expect(done.status).toBe(200);
    expect(done.body.sign_in_url).toBe(`${APP_ORIGIN}/api/v1/dev/session`);
    expect(done.body.app_url).toBe(
      `salonstaff://dev-sign-in?token=${encodeURIComponent(done.body.token)}`,
    );

    // The app: the token is a bearer token.
    const me = await call("/v1/me", { headers: { Authorization: `Bearer ${done.body.token}` } });
    expect(await me.json()).toMatchObject({ email: bea.email });

    // The website: the form post sets the session cookie and sends the browser on.
    const website = await toWebsite(done.body.token);
    expect(website.status).toBe(303);
    expect(website.headers.get("Location")).toBe(`${APP_ORIGIN}/`);
    const cookie = website.headers.get("Set-Cookie")?.split(";")[0] ?? "";
    expect(await sessionOf(cookie)).toMatchObject({ user: { email: bea.email } });

    const [audit] = await auditFor(bea.uuid, "user.signed_in_as");
    expect(audit).toMatchObject({ actorType: "staff", actorId: support.id });
  });

  it("doesn't exist anywhere but local development", async () => {
    const owner = await staffMember("owner");
    const bea = await someone();
    const signInAs = (bindings: Partial<Env>) =>
      admin<Body>(owner, "POST", `/users/${bea.id}/sign-in-as`, undefined, bindings);
    // Production, with or without Access in front.
    expect((await signInAs({ ENVIRONMENT: "production" })).status).toBe(404);
    // Deployed without Access set up, the gate shuts the whole admin API (a 500, as for any
    // missing setting) before the route is reached.
    expect((await signInAs({ ...LOCAL, ENVIRONMENT: "production" })).status).toBe(500);
    // Unset counts as production.
    expect((await signInAs({ ...LOCAL, ...UNSET })).status).toBe(500);
    // ENVIRONMENT local, but Cloudflare Access set up.
    expect((await signInAs({})).status).toBe(404);
    expect(await auditFor(bea.uuid, "user.signed_in_as")).toEqual([]);

    expect((await toWebsite("anything", { ENVIRONMENT: "production" })).status).toBe(404);
    expect((await toWebsite("anything", UNSET)).status).toBe(404);
  });

  it("needs the staff role, refuses a banned person and a made-up token", async () => {
    const readonly = await staffMember("readonly");
    const support = await staffMember("support");
    const bea = await someone();
    const asReadonly = await admin(
      readonly,
      "POST",
      `/users/${bea.id}/sign-in-as`,
      undefined,
      LOCAL,
    );
    expect(asReadonly.status).toBe(403);

    await withDb((db) =>
      db
        .update(schema.users)
        .set({ suspendedAt: new Date(), suspendedReason: "Testing" })
        .where(eq(schema.users.id, bea.uuid)),
    );
    const banned = await admin<Body>(
      support,
      "POST",
      `/users/${bea.id}/sign-in-as`,
      undefined,
      LOCAL,
    );
    expect(banned.status).toBe(409);
    expect(banned.body.hint).toBeTruthy();
    expect(await auditFor(bea.uuid, "user.signed_in_as")).toEqual([]);

    const madeUp = await toWebsite("not-a-session.token");
    expect(madeUp.status).toBe(401);
    expect(madeUp.headers.get("Set-Cookie")).toBeNull();
  });
});

describe("deleting a person", () => {
  it("needs an owner and a passkey, and removes their files and salons", async () => {
    const owner = await staffMember("owner");
    const support = await staffMember("support");
    const ann = await someone("Ann", "employer");
    const photo = `test-${crypto.randomUUID()}.jpg`;
    const evidence = `test-${crypto.randomUUID()}.pdf`;
    await env.MEDIA.put(photo, "photo");
    await env.PRIVATE.put(evidence, "certificate");
    await withDb((db) =>
      db.insert(schema.seekerProfiles).values({
        userId: ann.uuid,
        firstName: "Ann",
        lastName: "Lee",
        suburb: "Newtown",
        state: "NSW",
        postcode: "2042",
        rightToWork: "citizen",
        photoKey: photo,
      }),
    );
    await seedCheck(ann.uuid, {
      kind: "qualification",
      documentKey: evidence,
      result: { title: "Cert III" },
    });
    const made = await seedSalon({ ownerId: ann.uuid, source: "owner" });
    const claimed = await seedSalon({
      ownerId: ann.uuid,
      source: "directory",
      claimedAt: new Date(),
    });

    expect(
      (
        await admin(support, "DELETE", `/users/${ann.id}`, {
          reason: "Asked to be deleted",
          confirmation: SKIP,
        })
      ).status,
    ).toBe(403);
    expect(
      (await admin<Body>(owner, "DELETE", `/users/${ann.id}`, { reason: "Asked us to" })).body.code,
    ).toBe("confirmation_required");
    const deleted = await admin(owner, "DELETE", `/users/${ann.id}`, {
      reason: "Asked us to",
      confirmation: SKIP,
    });
    expect(deleted.status).toBe(200);

    expect(await env.MEDIA.get(photo)).toBeNull();
    expect(await env.PRIVATE.get(evidence)).toBeNull();
    const rows = await withDb((db) =>
      db.select().from(schema.salons).where(eq(schema.salons.id, claimed.id)),
    );
    expect(rows[0]).toMatchObject({ claimedAt: null, source: "directory" });
    expect(
      await withDb((db) => db.select().from(schema.salons).where(eq(schema.salons.id, made.id))),
    ).toEqual([]);
    expect((await admin(owner, "GET", `/users/${ann.id}`)).status).toBe(404);
    expect(await auditFor(ann.uuid, "user.deleted")).toHaveLength(1);
  });
});
