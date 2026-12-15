import { env } from "cloudflare:test";
import { schema } from "@salonstaff/db";
import { confirmationTargets, decodeId, encodeId, formatAbn } from "@salonstaff/shared";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { postJob, salonOwner } from "./fixtures";
import { createTestApp, withDb } from "./helpers";
import {
  ACCESS,
  admin,
  auditFor,
  confirm,
  register,
  SKIP,
  seedJob,
  seedSalon,
  staffMember,
  testAbn,
  userIdOf,
} from "./staff";

type Body = Record<string, unknown>;
type Salon = {
  id: string;
  name: string;
  status: string;
  owner: { id: string } | null;
  live_jobs: number;
  abn_status: string;
};
type Page<T> = { data: T[]; next_cursor: string | null };
const { call, person } = createTestApp();
const id = (salon: { id: string }) => encodeId("salon", salon.id);
/** The public jobs feed's answer to a search, as text. */
const listed = async (q: string) =>
  JSON.stringify(await (await call(`/v1/jobs?q=${encodeURIComponent(q)}`)).json());

describe("finding salons", () => {
  it("searches by name, suburb, ABN and owner email, and filters", async () => {
    const support = await staffMember("support");
    const owner = await person("Olive", { role: "employer" });
    const abn = testAbn();
    const salon = await seedSalon({
      ownerId: await userIdOf(owner.email),
      abn,
      abnStatus: "pending",
    });
    await seedJob(salon.id);
    for (const q of [salon.name, salon.suburb, formatAbn(abn), owner.email]) {
      const found = await admin<Page<Salon>>(support, "GET", `/salons?q=${encodeURIComponent(q)}`);
      expect(found.body.data.map((s) => s.id)).toEqual([id(salon)]);
      expect(found.body.data[0]).toMatchObject({ live_jobs: 1, abn_status: "pending" });
    }
    const unclaimed = await admin<Page<Salon>>(
      support,
      "GET",
      `/salons?q=${encodeURIComponent(salon.name)}&claimed=unclaimed`,
    );
    expect(unclaimed.body.data).toEqual([]);
  });

  it("shows a salon's entitlement, jobs, payments and claims", async () => {
    const support = await staffMember("readonly");
    const salon = await seedSalon({
      freeUntil: new Date(Date.now() + 86_400_000),
      listingCredits: 2,
    });
    await seedJob(salon.id);
    await withDb((db) =>
      db.insert(schema.payments).values({
        salonId: salon.id,
        kind: "single_listing",
        amountCents: 4900,
        provider: "mock",
        status: "paid",
      }),
    );
    const { status, body } = await admin<Body & { jobs: Body[]; payments: Body[] }>(
      support,
      "GET",
      `/salons/${id(salon)}`,
    );
    expect(status).toBe(200);
    // Listings are free for everyone for now (D-32); its own free period shows too.
    expect(body.entitlement).toEqual({ ok: true, via: "free", reason: null });
    expect(body.free_until).toEqual(expect.any(String));
    expect(body.listing_credits).toBe(2);
    expect(body.jobs[0]).toMatchObject({ status: "live", applicants: 0 });
    expect(body.payments[0]).toMatchObject({ amount_cents: 4900, status: "paid" });
  });
});

describe("salon status", () => {
  it("suspends with a reason and a passkey, hides its jobs, and reinstates", async () => {
    const support = await staffMember("support");
    const salon = await seedSalon();
    const job = await seedJob(salon.id);
    const path = `/salons/${id(salon)}/status`;
    expect(await listed(job.title)).toContain(job.title);

    expect(
      (await admin(support, "POST", path, { status: "suspended", confirmation: SKIP })).status,
    ).toBe(400);
    expect(
      (await admin<Body>(support, "POST", path, { status: "suspended", reason: "Scam ads" })).body
        .code,
    ).toBe("confirmation_required");
    const suspended = await admin<Salon>(support, "POST", path, {
      status: "suspended",
      reason: "Scam ads",
      confirmation: SKIP,
    });
    expect(suspended.body.status).toBe("suspended");
    expect(await auditFor(salon.id, "salon.suspended")).toHaveLength(1);

    expect(await listed(job.title)).not.toContain(job.title);

    const back = await admin<Salon>(support, "POST", path, { status: "active" });
    expect(back.body.status).toBe("active");
    expect(await listed(job.title)).toContain(job.title);
    expect(await auditFor(salon.id, "salon.reinstated")).toHaveLength(1);
  });

  it("deletes a salon only for owners, with a passkey, and its logo goes too", async () => {
    const owner = await staffMember("owner");
    const support = await staffMember("support");
    const logo = `test-${crypto.randomUUID()}.png`;
    await env.MEDIA.put(logo, "logo");
    const salon = await seedSalon({ logoKey: logo });
    await seedJob(salon.id);
    expect(
      (
        await admin(support, "DELETE", `/salons/${id(salon)}`, {
          reason: "Closed down",
          confirmation: SKIP,
        })
      ).status,
    ).toBe(403);
    expect(
      (
        await admin(owner, "DELETE", `/salons/${id(salon)}`, {
          reason: "Closed down",
          confirmation: SKIP,
        })
      ).status,
    ).toBe(200);
    expect(await env.MEDIA.get(logo)).toBeNull();
    expect((await admin(owner, "GET", `/salons/${id(salon)}`)).status).toBe(404);
    expect(await auditFor(salon.id, "salon.deleted")).toHaveLength(1);
  });
});

describe("billing levers", () => {
  it("gives and takes credits, never below zero, with a reason", async () => {
    const support = await staffMember("support");
    const salon = await seedSalon({ listingCredits: 1 });
    const path = `/salons/${id(salon)}/credits`;
    expect((await admin(support, "POST", path, { delta: 3 })).status).toBe(400);
    expect((await admin(support, "POST", path, { delta: 101, reason: "Too many" })).status).toBe(
      400,
    );
    expect(
      (
        await admin<Body>(support, "POST", path, {
          delta: 3,
          reason: "Goodwill",
          confirmation: SKIP,
        })
      ).body.listing_credits,
    ).toBe(4);
    expect(
      (
        await admin<Body>(support, "POST", path, {
          delta: -10,
          reason: "Refunded",
          confirmation: SKIP,
        })
      ).body.listing_credits,
    ).toBe(0);
    // The listings are its business's (D-76).
    const audit = await auditFor(salon.businessId as string, "business.credits_changed");
    expect(audit.map((row) => row.reason)).toEqual(["Goodwill", "Refunded"]);
    expect(audit[0]).toMatchObject({ before: { credits: 1 }, after: { credits: 4, delta: 3 } });
  });

  it("extends and ends the free period", async () => {
    const support = await staffMember("support");
    const salon = await seedSalon();
    const extended = await admin<{ free_until: string }>(
      support,
      "POST",
      `/salons/${id(salon)}/free-period`,
      { days: 30, confirmation: SKIP },
    );
    expect(new Date(extended.body.free_until).getTime()).toBeGreaterThan(
      Date.now() + 29 * 86_400_000,
    );
    const ended = await admin<{ free_until: string }>(
      support,
      "POST",
      `/salons/${id(salon)}/free-period`,
      { end: true, confirmation: SKIP },
    );
    expect(new Date(ended.body.free_until).getTime()).toBeLessThanOrEqual(Date.now());
    const actions = (await auditFor(salon.businessId as string)).map((row) => row.action);
    expect(actions).toEqual(["business.free_period_extended", "business.free_period_ended"]);
  });

  it("checks an ABN, and detaches an owner", async () => {
    const support = await staffMember("support");
    const owner = await person("Olive", { role: "employer" });
    const salon = await seedSalon({
      ownerId: await userIdOf(owner.email),
      abn: testAbn(),
      abnStatus: "pending",
      claimedAt: new Date(),
    });
    expect(
      (
        await admin<Salon>(support, "POST", `/salons/${id(salon)}/abn`, {
          status: "verified",
          confirmation: SKIP,
        })
      ).body.abn_status,
    ).toBe("verified");
    const unclaimed = await admin<Salon & { source: string }>(
      support,
      "POST",
      `/salons/${id(salon)}/unclaim`,
      { confirmation: SKIP },
    );
    expect(unclaimed.body).toMatchObject({ owner: null, source: "directory" });
    expect((await admin(support, "POST", `/salons/${id(salon)}/unclaim`, {})).status).toBe(409);
    const noAbn = await seedSalon();
    expect(
      (
        await admin(support, "POST", `/salons/${id(noAbn)}/abn`, {
          status: "verified",
          confirmation: SKIP,
        })
      ).status,
    ).toBe(409);
  });
});

describe("the directory", () => {
  it("adds one listing, unclaimed, and refuses it twice", async () => {
    const support = await staffMember("support");
    const name = `Willow & Ash ${crypto.randomUUID().slice(0, 6)}`;
    const listing = {
      name,
      suburb: "Surry Hills",
      state: "NSW",
      postcode: "2010",
      email: "Hello@Willow.example",
    };
    const added = await admin<Salon & { path: string; source: string }>(
      support,
      "POST",
      "/directory/listings",
      listing,
    );
    expect(added.status).toBe(201);
    expect(added.body).toMatchObject({ owner: null, source: "directory" });
    expect(added.body.path).toMatch(/^\/salons\/new-south-wales\/surry-hills\/willow-and-ash-/);
    expect((await admin(support, "POST", "/directory/listings", listing)).status).toBe(409);
    expect(
      (
        await admin(support, "POST", "/directory/listings", {
          ...listing,
          name: `${name} 2`,
          abn: "12345678901",
        })
      ).status,
    ).toBe(400);
  });

  it("changes a listing's details: a new place redirects, and cleared fields go", async () => {
    const support = await staffMember("support");
    const readonly = await staffMember("readonly");
    const name = `Placeholder ${crypto.randomUUID().slice(0, 6)}`;
    const added = await admin<Salon & { path: string }>(support, "POST", "/directory/listings", {
      name,
      suburb: "ACT Remainder - Tuggeranong",
      state: "ACT",
      postcode: "2900",
      phone: "0262000000",
      website: "https://placeholder.example",
    });
    expect(added.status).toBe(201);
    const path = `/salons/${added.body.id}`;

    expect((await admin(readonly, "PATCH", path, { suburb: "Greenway" })).status).toBe(403);
    expect((await admin(support, "PATCH", path, { email: "not an email" })).status).toBe(400);
    expect((await admin(support, "PATCH", path, { postcode: "29" })).status).toBe(400);
    expect((await admin(support, "PATCH", path, { name: "" })).status).toBe(400);

    const changed = await admin<Salon & { path: string; suburb: string; postcode: string }>(
      support,
      "PATCH",
      path,
      {
        suburb: "Greenway",
        address: "25 Reed St",
        email: "Hi@Placeholder.Example",
        phone: "",
        confirmation: SKIP,
      },
    );
    expect(changed.status).toBe(200);
    expect(changed.body).toMatchObject({ suburb: "Greenway", postcode: "2900" });
    expect(changed.body.path).toMatch(
      /^\/salons\/australian-capital-territory\/greenway\/placeholder-/,
    );

    const detail = await admin<Body>(support, "GET", path);
    expect(detail.body).toMatchObject({
      address: "25 Reed St",
      email: "hi@placeholder.example",
      phone: null,
      website: "https://placeholder.example",
    });
    // Claim codes go to the phone too (D-22): a new one needs a passkey, like the email.
    const phoneOnly = await admin<{ code: string }>(support, "PATCH", path, {
      phone: "0262000001",
    });
    expect(phoneOnly.status).toBe(403);
    expect(phoneOnly.body.code).toBe("confirmation_required");
    expect(
      (await admin(support, "PATCH", path, { phone: "0262000001", confirmation: SKIP })).status,
    ).toBe(200);
    // An unclaimed listing has no page (D-62), at its old address or its new one.
    expect((await call(`/v1/salons/by-path?path=${added.body.path}`)).status).toBe(404);
    expect((await call(`/v1/salons/by-path?path=${changed.body.path}`)).status).toBe(404);

    const [entry] = await auditFor(decodeId("salon", added.body.id) as string, "salon.updated");
    expect(entry).toMatchObject({ actorType: "staff" });
  });

  it("imports a CSV and reports what it added, skipped and why", async () => {
    const support = await staffMember("support");
    const t = crypto.randomUUID().slice(0, 6);
    const suburb = `Fitzroy ${t}`;
    const abn = testAbn();
    const csv = [
      "name,suburb,state,postcode,address,phone,email,website,instagram,abn,about",
      `The Fade Room ${t},${suburb},VIC,3065,"1 Smith St, Fitzroy",0390000000,fade@example.com,,@faderoom,${abn},"Barbers, since 2010"`,
      `The Fade Room ${t},${suburb},VIC,3065,,,,,,,`,
      `Glow ${t},${suburb},vic,3065,,,,,,,`,
      `Glow Two ${t},${suburb},XYZ,3065,,,,,,,`,
      `Bad Postcode ${t},${suburb},VIC,30,,,,,,,`,
      `Bad ABN ${t},${suburb},VIC,3065,,,,,,12345678901,`,
      `Bad Email ${t},${suburb},VIC,3065,,,not-an-email,,,,`,
      `Glow ${t},${suburb},VIC,3065,,,,,,,`,
    ].join("\n");
    const form = new FormData();
    form.append("file", new Blob([csv], { type: "text/csv" }), "salons.csv");
    const report = await admin<{
      added: number;
      duplicates: number;
      errors: { row: number; message: string }[];
    }>(support, "POST", "/directory/import", form);
    expect(report.status).toBe(200);
    expect(report.body.added).toBe(2);
    expect(report.body.duplicates).toBe(2);
    expect(report.body.errors.map((e) => e.row)).toEqual([5, 6, 7, 8]);

    const rows = await withDb((db) =>
      db.select().from(schema.salons).where(eq(schema.salons.suburb, suburb)),
    );
    expect(rows.map((r) => r.name).sort()).toEqual([`Glow ${t}`, `The Fade Room ${t}`]);
    const fade = rows.find((r) => r.abn === abn);
    expect(fade).toMatchObject({
      source: "directory",
      instagram: "faderoom",
      // An imported ABN isn't queued for staff; a claim checks it.
      abnStatus: "not_started",
      address: "1 Smith St, Fitzroy",
    });

    // The same file again adds nothing.
    const again = new FormData();
    again.append("file", new Blob([csv], { type: "text/csv" }), "salons.csv");
    expect(
      (await admin<{ added: number }>(support, "POST", "/directory/import", again)).body.added,
    ).toBe(0);

    const bad = new FormData();
    bad.append("file", new Blob(["title,town\nx,y\n"]), "wrong.csv");
    expect((await admin(support, "POST", "/directory/import", bad)).status).toBe(400);
  });
});

describe("jobs", () => {
  type Job = { id: string; status: string; featured: boolean; paid_via: string | null };

  it("features, takes down and relists a job, each audited", async () => {
    const support = await staffMember("support");
    const salon = await seedSalon();
    const job = await seedJob(salon.id);
    const jobId = encodeId("job", job.id);

    const found = await admin<Page<Job>>(
      support,
      "GET",
      `/jobs?q=${encodeURIComponent(job.title)}&status=live`,
    );
    expect(found.body.data.map((j) => j.id)).toEqual([jobId]);

    expect(
      (await admin<Job>(support, "POST", `/jobs/${jobId}/feature`, { featured: true })).body
        .featured,
    ).toBe(true);
    expect((await admin(support, "POST", `/jobs/${jobId}/take-down`, {})).status).toBe(400);
    expect(
      (await admin<Job>(support, "POST", `/jobs/${jobId}/take-down`, { reason: "Scam" })).body
        .status,
    ).toBe("removed");
    expect(
      (await admin(support, "POST", `/jobs/${jobId}/take-down`, { reason: "Scam" })).status,
    ).toBe(409);
    expect((await admin<Body>(support, "POST", `/jobs/${jobId}/relist`, {})).body.code).toBe(
      "confirmation_required",
    );
    const relisted = await admin<Job>(support, "POST", `/jobs/${jobId}/relist`, {
      confirmation: SKIP,
    });
    expect(relisted.body).toMatchObject({ status: "live", paid_via: "staff" });

    const actions = (await auditFor(job.id)).map((row) => row.action);
    expect(actions).toEqual(["job.featured", "job.taken_down", "job.relisted"]);
    expect((await auditFor(job.id, "job.taken_down"))[0]?.reason).toBe("Scam");
  });

  it("lists payments", async () => {
    const readonly = await staffMember("readonly");
    const salon = await seedSalon();
    await withDb((db) =>
      db.insert(schema.payments).values({
        salonId: salon.id,
        kind: "featured",
        amountCents: 2900,
        provider: "mock",
        status: "paid",
      }),
    );
    const { status, body } = await admin<Page<{ salon: { name: string } }>>(
      readonly,
      "GET",
      "/payments?limit=100",
    );
    expect(status).toBe(200);
    expect(body.data.some((p) => p.salon.name === salon.name)).toBe(true);
  });
});

describe("a job staff take down (security audit T-02)", () => {
  it("loses its page, its place in saved lists and the sitemap, until staff relist it", async () => {
    const app = createTestApp();
    const support = await staffMember("support");
    const { owner } = await salonOwner(app);
    const job = await postJob(owner);
    const seeker = await app.person("Saver");
    await seeker.api("POST", `/v1/jobs/${job.id}/save`);
    const page = async () => (await app.call(`/v1/jobs/by-path?path=${job.path}`)).status;
    const saved = async () =>
      (await seeker.api<{ items: { id: string }[] }>("GET", "/v1/me/saved")).body.items.map(
        (j) => j.id,
      );
    const inSitemap = async () =>
      (
        (await (await app.call("/v1/site/sitemap")).json()) as { entries: { path: string }[] }
      ).entries.some((e) => e.path === job.path);
    const own = async () =>
      (
        await owner.api<{ status: string; removedReason: string | null }>(
          "GET",
          owner.at(`/jobs/${job.id}`),
        )
      ).body;
    expect([await page(), await saved(), await inSitemap()]).toEqual([200, [job.id], true]);

    const taken = await admin<Body>(support, "POST", `/jobs/${job.id}/take-down`, {
      reason: "Scam",
    });
    expect(taken.body).toMatchObject({ status: "removed", removed_reason: "Scam" });
    expect([await page(), await saved(), await inSitemap()]).toEqual([404, [], false]);
    // Its salon sees why, and can't put it back up.
    expect(await own()).toMatchObject({ status: "closed", removedReason: "Scam" });
    const republished = await owner.api<Body>("POST", owner.at(`/jobs/${job.id}/publish`));
    expect(republished.status).toBe(403);
    expect(republished.body.hint).toBeTruthy();
    expect(await page()).toBe(404);
    const removed = await admin<{ data: { id: string }[] }>(support, "GET", "/jobs?status=removed");
    expect(removed.body.data.map((j) => j.id)).toContain(job.id);

    const relisted = await admin<Body>(support, "POST", `/jobs/${job.id}/relist`, {
      confirmation: SKIP,
    });
    expect(relisted.body).toMatchObject({ status: "live", removed_reason: null });
    expect([await page(), await saved(), await inSitemap()]).toEqual([200, [job.id], true]);
    expect(await own()).toMatchObject({ removedReason: null });
  });

  it("can take down a job its salon already closed", async () => {
    const app = createTestApp();
    const support = await staffMember("support");
    const { owner } = await salonOwner(app);
    const job = await postJob(owner);
    await owner.api("POST", owner.at(`/jobs/${job.id}/close`));
    const taken = await admin<Body>(support, "POST", `/jobs/${job.id}/take-down`, {
      reason: "Discriminatory wording",
    });
    expect(taken.body).toMatchObject({ status: "removed" });
    expect((await owner.api("POST", owner.at(`/jobs/${job.id}/publish`))).status).toBe(403);
  });
});

describe("passkeys for money and trust (security audit)", () => {
  it("asks for one, deployed, before a free period, credits, an ABN, a relist or a setting", async () => {
    const owner = await staffMember("owner");
    const salon = await seedSalon({ abn: testAbn(), abnStatus: "pending" });
    const job = await seedJob(salon.id, { status: "closed" });
    const sid = id(salon);
    for (const [method, path, body] of [
      ["POST", `/salons/${sid}/free-period`, { days: 365 }],
      ["POST", `/salons/${sid}/credits`, { delta: 100, reason: "Testing" }],
      ["POST", `/salons/${sid}/abn`, { status: "verified" }],
      ["POST", `/jobs/${encodeId("job", job.id)}/relist`, {}],
      ["PATCH", "/settings", { free_listings: false }],
      // Skipping is for local development only.
      ["POST", `/salons/${sid}/free-period`, { days: 365, confirmation: SKIP }],
    ] as const) {
      const refused = await admin<Body>(owner, method, path, body, ACCESS);
      expect(`${path} ${refused.status} ${refused.body.code}`).toBe(
        `${path} 403 confirmation_required`,
      );
    }
    expect(await auditFor(salon.id)).toEqual([]);
    expect(await auditFor(job.id)).toEqual([]);
  });

  it("won't take an answer given for one value with another (T-08)", async () => {
    const owner = await staffMember("owner");
    const { device } = await register(owner);
    const salon = await seedSalon({ abn: testAbn(), abnStatus: "pending", listingCredits: 0 });
    const sid = id(salon);
    const refused = async (method: string, path: string, body: Body) =>
      (await admin<Body>(owner, method, path, body)).body.code;
    const send = async (method: string, path: string, body: Body) =>
      (await admin<Body>(owner, method, path, body)).status;

    const target = {
      freePeriod: confirmationTargets.freePeriod(sid, { days: 7 }),
      credits: confirmationTargets.credits(sid, 1),
      abn: confirmationTargets.abnStatus(sid, "failed"),
      contact: confirmationTargets.salonContact(sid, { email: "front@salon.test" }),
      settings: confirmationTargets.settings({ id_check: false }),
    };
    const pairs: [string, string, string, Body, Body][] = [
      ["salon.free_period", "POST", `/salons/${sid}/free-period`, { days: 365 }, { days: 7 }],
      [
        "salon.credits",
        "POST",
        `/salons/${sid}/credits`,
        { delta: 100, reason: "Testing" },
        { delta: 1, reason: "Testing" },
      ],
      ["salon.verify_abn", "POST", `/salons/${sid}/abn`, { status: "verified" }, {}],
      [
        "salon.change_email",
        "PATCH",
        `/salons/${sid}`,
        { email: "takeover@example.test" },
        { email: "front@salon.test" },
      ],
    ];
    const targets = [target.freePeriod, target.credits, target.abn, target.contact];
    for (const [i, [action, method, path, swapped, meant]] of pairs.entries()) {
      const answer = await confirm(owner, device, action, targets[i] as string);
      expect(await refused(method, path, { ...swapped, confirmation: answer })).toBe(
        "confirmation_required",
      );
      if (action === "salon.verify_abn") continue;
      const fresh = await confirm(owner, device, action, targets[i] as string);
      expect(await send(method, path, { ...meant, confirmation: fresh })).toBe(200);
    }
    // The phone can't ride on an email change's answer either.
    const emailOnly = await confirm(owner, device, "salon.change_email", target.contact);
    expect(
      await refused("PATCH", `/salons/${sid}`, {
        email: "front@salon.test",
        phone: "0400000000",
        confirmation: emailOnly,
      }),
    ).toBe("confirmation_required");
    // Site settings: confirmed for the ID check, sent to switch paid listings on. (Only refused
    // here: settings.test.ts owns the settings row.)
    const idCheck = await confirm(owner, device, "settings.change", target.settings);
    expect(
      await refused("PATCH", "/settings", { free_listings: false, confirmation: idCheck }),
    ).toBe("confirmation_required");

    const after = await admin<Salon & { email: string | null }>(owner, "GET", `/salons/${sid}`);
    expect(after.body.email).toBe("front@salon.test");
  });
});
