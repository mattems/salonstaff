import { salonsFor } from "@salonstaff/db";
import { encodeId } from "@salonstaff/shared";
import { sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import {
  APPLY,
  businessOf,
  businessRoute,
  checkSalon,
  jobInput,
  type MySalon,
  phonePerson,
  postJob,
  profileInput,
  randomAbn,
  readySeeker,
  type SalonJob,
  salonInput,
  salonOwner,
  testSuburb,
  uid,
  verifyIdentity,
} from "./fixtures";
import { createTestApp, query, withDb } from "./helpers";

describe("salon onboarding", () => {
  it("checks the ABN, makes the salon account its owner and starts listing it", async () => {
    const app = createTestApp();
    const person = await app.person("Founder", { kind: "salon" });
    const badAbn = await person.api<{ errors: { path: string }[] }>(
      "POST",
      "/v1/employer/salons",
      salonInput({ abn: "12345678901" }),
    );
    expect(badAbn.status).toBe(400);
    expect(badAbn.body.errors[0]?.path).toBe("abn");

    const dry = await person.api("POST", "/v1/employer/salons?dry_run=true", salonInput());
    expect(dry.status).toBe(201);
    expect(
      (await person.api<{ items: unknown[] }>("GET", "/v1/employer/salons")).body.items,
    ).toEqual([]);

    const created = await person.api<MySalon & { abnStatus: string }>(
      "POST",
      "/v1/employer/salons",
      salonInput({ abn: randomAbn().replace(/^(\d{2})(\d{3})(\d{3})(\d{3})$/, "$1 $2 $3 $4") }),
    );
    expect(created.status).toBe(201);
    expect(created.body.id).toMatch(/^sln_/);
    expect(created.body.role).toBe("owner");
    expect(created.body.path).toMatch(
      /^\/salons\/new-south-wales\/testvale-[a-z0-9]+\/test-salon-[a-z0-9]+$/,
    );
    // No ABR_GUID in tests: the ABN waits for staff.
    expect(created.body.abnStatus).toBe("pending");
    // Listings are free for every salon for now (D-32); no free period of its own.
    expect(created.body.entitlement).toEqual({ ok: true, via: "free", reason: null });
    expect(created.body.freeUntil).toBeNull();

    const me = await person.api<{ kind: string; salons: { id: string; role: string }[] }>(
      "GET",
      "/v1/me",
    );
    expect(me.body.kind).toBe("salon");
    expect(me.body.salons).toEqual([
      expect.objectContaining({ id: created.body.id, role: "owner" }),
    ]);
  });

  it("lets one account run several salons, each with its own jobs", async () => {
    const app = createTestApp();
    const { owner, salon: first } = await salonOwner(app);
    const second = await owner.api<MySalon>("POST", "/v1/employer/salons", salonInput());
    expect(second.status).toBe(201);
    const mine = await owner.api<{ items: MySalon[] }>("GET", "/v1/employer/salons");
    expect(mine.body.items.map((s) => s.id)).toEqual([first.id, second.body.id]);
    expect(second.body.entitlement.via).toBe("free");

    const atFirst = await postJob(owner, { title: "First location stylist" });
    const atSecond = await owner.api<SalonJob>(
      "POST",
      `/v1/employer/salons/${second.body.id}/jobs`,
      { ...jobInput({ title: "Second location stylist" }), publish: true },
    );
    expect(atSecond.status).toBe(201);
    const listed = async (id: string) =>
      (
        await owner.api<{ items: SalonJob[] }>("GET", `/v1/employer/salons/${id}/jobs`)
      ).body.items.map((j) => j.id);
    expect(await listed(first.id)).toEqual([atFirst.id]);
    expect(await listed(second.body.id)).toEqual([atSecond.body.id]);
    // A job is only reachable under its own salon.
    expect(
      (await owner.api("GET", `/v1/employer/salons/${second.body.id}/jobs/${atFirst.id}`)).status,
    ).toBe(404);
  });

  it("sends the owner of a directory listing to claim it instead", async () => {
    const app = createTestApp();
    const abn = randomAbn();
    const listing = await withDb((db) =>
      salonsFor(db).addListing(
        { name: `Listed ${uid()}`, suburb: testSuburb(), state: "VIC", postcode: "3065", abn },
        { type: "system" },
      ),
    );
    const person = await app.person("Lister", { kind: "salon" });
    const refused = await person.api<{ code: string; hint: string }>(
      "POST",
      "/v1/employer/salons",
      salonInput({ abn }),
    );
    expect(refused.status).toBe(409);
    // It names the listing (unclaimed listings have no page, D-62); claim-options shows it.
    const listingId = encodeId("salon", listing.id);
    expect(refused.body.hint).toContain(listingId);
    const options = await person.api<{ salon: { id: string; name: string; postcode: string } }>(
      "GET",
      `/v1/salons/${listingId}/claim-options`,
    );
    expect(options.body.salon).toMatchObject({
      id: listingId,
      name: listing.name,
      postcode: "3065",
    });
  });

  it("renames with a redirect and a -2 for a clash in the same suburb", async () => {
    const app = createTestApp();
    const suburb = testSuburb();
    const name = `Clash ${uid()}`;
    const first = await salonOwner(app, { name, suburb });
    const second = await salonOwner(app, { name, suburb });
    expect(second.salon.slug).toBe(`${first.salon.slug}-2`);

    const job = await postJob(first.owner, { title: "Barber", suburb });
    const renamed = await first.owner.api<MySalon>("PATCH", first.owner.at(), {
      name: `${name} Studio`,
    });
    expect(renamed.status).toBe(200);
    expect(renamed.body.slug).toBe(`${first.salon.slug}-studio`);

    const old = await app.call(`/v1/salons/by-path?path=${first.salon.path}`);
    expect(await old.json()).toEqual({ kind: "redirect", redirect: renamed.body.path });
    // The job's address carries the salon's name, so it moved too.
    const oldJob = await app.call(`/v1/jobs/by-path?path=${job.path}`);
    const moved = (await oldJob.json()) as { kind: string; redirect: string };
    expect(moved.kind).toBe("redirect");
    expect(moved.redirect).toContain("-studio");
    // The freed-up slug isn't handed to the next salon: the old address keeps redirecting.
    const third = await salonOwner(app, { name, suburb });
    expect(third.salon.slug).toBe(`${first.salon.slug}-3`);
  });

  it("clears an optional field sent blank or null, and keeps one left out", async () => {
    const app = createTestApp();
    const { owner } = await salonOwner(app, {
      website: "https://example.com",
      instagram: "@testsalon",
    });
    type Details = MySalon & {
      website: string | null;
      instagram: string | null;
      about: string | null;
    };
    const cleared = await owner.api<Details>("PATCH", owner.at(), { website: "", about: null });
    expect(cleared.status).toBe(200);
    expect(cleared.body).toMatchObject({ website: null, about: null, instagram: "testsalon" });
    const again = await owner.api<Details>("PATCH", owner.at(), { instagram: null });
    expect(again.body).toMatchObject({ website: null, instagram: null });
  });

  it("keeps a TikTok handle, from a handle or a link", async () => {
    const app = createTestApp();
    const { owner } = await salonOwner(app, { tiktok: "@testsalon" });
    type Details = MySalon & { tiktok: string | null };
    expect((await owner.api<Details>("GET", owner.at())).body.tiktok).toBe("testsalon");
    const changed = await owner.api<Details>("PATCH", owner.at(), {
      tiktok: "https://www.tiktok.com/@other.salon/",
    });
    expect(changed.body.tiktok).toBe("other.salon");
    expect((await owner.api<Details>("PATCH", owner.at(), { tiktok: "" })).body.tiktok).toBeNull();
  });
});

describe("posting and publishing", () => {
  it("publishes free while listings are free", async () => {
    const app = createTestApp();
    const { owner } = await salonOwner(app);
    const draft = await postJob(owner, {}, false);
    expect(draft.status).toBe("draft");
    expect(draft.id).toMatch(/^job_/);

    const published = await owner.api<SalonJob & { expiresAt: string }>(
      "POST",
      owner.at(`/jobs/${draft.id}/publish`),
    );
    expect(published.body).toMatchObject({ status: "published", paidVia: "free" });
    const days = (new Date(published.body.expiresAt).getTime() - Date.now()) / 86400000;
    expect(Math.round(days)).toBe(30);
    expect((await owner.api<MySalon>("GET", owner.at())).body.listingCredits).toBe(0);
  });

  it("with listings paid: a free period staff gave, then credits, then needs a listing", async () => {
    // As if staff had turned "Free job listings" off (local-only override, D-32).
    const app = createTestApp({ env: { FREE_LISTINGS: "off" } });
    const { owner, salon } = await salonOwner(app);
    expect((await owner.api<MySalon>("GET", owner.at())).body.entitlement).toEqual({
      ok: false,
      via: null,
      reason: "needs_listing",
    });

    // A free period staff gave its business (D-76).
    const business = await businessOf(salon.id);
    await query(
      sql`update businesses set free_until = now() + interval '1 day' where id = ${business}`,
    );
    const first = await postJob(owner, {}, true);
    expect(first.paidVia).toBe("free_period");

    // The free period is over, with one credit left.
    await query(
      sql`update businesses set free_until = now() - interval '1 day', listing_credits = 1 where id = ${business}`,
    );
    const second = await postJob(owner, {}, true);
    expect(second.paidVia).toBe("credit");
    expect((await owner.api<MySalon>("GET", owner.at())).body.listingCredits).toBe(0);

    // Publishing a live job again charges nothing.
    expect((await owner.api("POST", owner.at(`/jobs/${second.id}/publish`))).status).toBe(200);

    const third = await postJob(owner, {}, false);
    const refused = await owner.api<{ code: string; hint: string }>(
      "POST",
      owner.at(`/jobs/${third.id}/publish`),
    );
    expect(refused.status).toBe(402);
    expect(refused.body.code).toBe("listing_needed");
    expect(refused.body.hint).toContain("/checkout");
    // Posting with `publish: true` saves nothing when it can't publish.
    const before = (await owner.api<{ items: unknown[] }>("GET", owner.at("/jobs"))).body.items
      .length;
    const refusedPost = await owner.api("POST", owner.at("/jobs"), {
      ...jobInput(),
      publish: true,
    });
    expect(refusedPost.status).toBe(402);
    expect(
      (await owner.api<{ items: unknown[] }>("GET", owner.at("/jobs"))).body.items,
    ).toHaveLength(before);

    // A mock checkout (local only) pays for its listing and publishes it (D-76).
    const checkout = await owner.api<{ url: string }>(
      "POST",
      owner.at(`/jobs/${third.id}/checkout`),
      { kind: "single_listing" },
    );
    expect(checkout.status).toBe(200);
    const ref = new URL(checkout.body.url).searchParams.get("ref") as string;
    expect((await owner.api("POST", `/v1/dev/checkout/${ref}`, { outcome: "paid" })).status).toBe(
      200,
    );
    // Fulfilling twice publishes it once, using the listing it bought.
    await owner.api("POST", `/v1/dev/checkout/${ref}`, { outcome: "paid" });
    const billing = await owner.api<{ listingCredits: number; payments: { status: string }[] }>(
      "GET",
      await businessRoute(owner.salonId, "/billing"),
    );
    expect(billing.body.listingCredits).toBe(0);
    expect(billing.body.payments[0]?.status).toBe("paid");
    const published = await owner.api<SalonJob>("GET", owner.at(`/jobs/${third.id}`));
    expect(published.body).toMatchObject({ status: "published", paidVia: "credit" });
  });

  it("keeps salons to their own jobs", async () => {
    const app = createTestApp();
    const a = await salonOwner(app);
    const b = await salonOwner(app);
    const job = await postJob(a.owner);
    expect((await b.owner.api("GET", b.owner.at(`/jobs/${job.id}`))).status).toBe(404);
    expect(
      (await b.owner.api("PATCH", b.owner.at(`/jobs/${job.id}`), { title: "Hijacked job" })).status,
    ).toBe(404);
    expect((await b.owner.api("POST", b.owner.at(`/jobs/${job.id}/close`))).status).toBe(404);
    expect((await b.owner.api("GET", b.owner.at(`/jobs/${job.id}/applicants`))).status).toBe(404);
    const noSalon = await app.person("NoSalon", { kind: "salon" });
    expect((await noSalon.api("GET", `/v1/employer/salons/${a.salon.id}/jobs`)).status).toBe(404);
    expect((await noSalon.api("GET", "/v1/employer/salons/sln_nonsense")).status).toBe(404);
    // A job seeker's account has no salon routes at all (D-61).
    const seeker = await app.person("Looking");
    expect((await seeker.api("GET", `/v1/employer/salons/${a.salon.id}/jobs`)).status).toBe(403);
  });

  it("changes a job, moving its address", async () => {
    const app = createTestApp();
    const { owner } = await salonOwner(app);
    const job = await postJob(owner, { title: "Junior Stylist" });
    const bad = await owner.api("PATCH", owner.at(`/jobs/${job.id}`), { payMin: 50, payMax: 40 });
    expect(bad.status).toBe(400);
    const changed = await owner.api<SalonJob>("PATCH", owner.at(`/jobs/${job.id}`), {
      title: "Senior Stylist",
    });
    expect(changed.status).toBe(200);
    expect(changed.body.path).not.toBe(job.path);
    expect(changed.body.slug).toMatch(/^senior-stylist-/);
    const old = (await (await app.call(`/v1/jobs/by-path?path=${job.path}`)).json()) as {
      redirect: string;
    };
    expect(old.redirect).toBe(changed.body.path);
  });

  it("keeps what a PATCH doesn't send", async () => {
    const app = createTestApp();
    const { owner } = await salonOwner(app);
    const job = await postJob(owner, {
      payPeriod: "week",
      hidePay: true,
      requireQualification: true,
    });
    const changed = await owner.api<SalonJob>("PATCH", owner.at(`/jobs/${job.id}`), { payMin: 40 });
    expect(changed.status).toBe(200);
    expect(changed.body).toMatchObject({
      payMin: 40,
      payPeriod: "week",
      hidePay: true,
      requireQualification: true,
    });
  });

  it("links the salon and lists its other jobs on an ad, unless the salon turns them off (D-34)", async () => {
    const app = createTestApp();
    const { owner } = await salonOwner(app);
    const job = await postJob(owner);
    const other = await postJob(owner, { title: `Junior Stylist ${Date.now()}` });
    type Ad = { job: { showSalonLink: boolean }; otherJobs: { id: string }[] };
    const adOf = async (path: string) =>
      (await (await app.call(`/v1/jobs/by-path?path=${path}`)).json()) as Ad;

    const ad = await adOf(job.path);
    expect(ad.job.showSalonLink).toBe(true);
    expect(ad.otherJobs.map((j) => j.id)).toEqual([other.id]);

    const changed = await owner.api<SalonJob & { showSalonLink: boolean; showOtherJobs: boolean }>(
      "PATCH",
      owner.at(`/jobs/${job.id}`),
      { showSalonLink: false, showOtherJobs: false },
    );
    expect(changed.body).toMatchObject({ showSalonLink: false, showOtherJobs: false });
    const after = await adOf(changed.body.path);
    expect(after.job.showSalonLink).toBe(false);
    expect(after.otherJobs).toEqual([]);
    // The other ad still chose to list this one.
    expect((await adOf(other.path)).otherJobs.map((j) => j.id)).toEqual([job.id]);
  });

  it("hides the pay from job seekers when the salon asks (D-33)", async () => {
    const app = createTestApp();
    const { owner } = await salonOwner(app);
    const job = await postJob(owner, { hidePay: true });
    const own = await owner.api<SalonJob>("GET", owner.at(`/jobs/${job.id}`));
    expect(own.body).toMatchObject({
      hidePay: true,
      payMin: 38,
      payMax: 45,
      pay: "$38–$45 per hour",
    });

    const seen = (await (await app.call(`/v1/jobs/by-path?path=${job.path}`)).json()) as {
      job: Record<string, unknown>;
    };
    expect(seen.job).toMatchObject({ payMin: null, payMax: null, pay: null });
    expect(seen.job).not.toHaveProperty("hidePay");

    const shown = await owner.api<SalonJob>("PATCH", owner.at(`/jobs/${job.id}`), {
      hidePay: false,
    });
    expect(shown.body.hidePay).toBe(false);
    const again = (await (await app.call(`/v1/jobs/by-path?path=${job.path}`)).json()) as {
      job: { pay: string | null };
    };
    expect(again.job.pay).toBe("$38–$45 per hour");
  });

  it("asks for a minimum of experience, which the salon can hide (D-35)", async () => {
    const app = createTestApp();
    const { owner } = await salonOwner(app);
    type Seen = { job: Record<string, unknown> };
    const adOf = async (path: string) =>
      (await (await app.call(`/v1/jobs/by-path?path=${path}`)).json()) as Seen;
    type Own = SalonJob & { minYearsExperience: number | null; hideMinYearsExperience: boolean };

    const job = await postJob(owner, { minYearsExperience: 3 });
    expect(job).toMatchObject({ minYearsExperience: 3, hideMinYearsExperience: false });
    expect((await adOf(job.path)).job.minYearsExperience).toBe(3);

    // Hidden: the salon still sees it; the ad looks the same as asking for none.
    const hidden = await owner.api<Own>("PATCH", owner.at(`/jobs/${job.id}`), {
      hideMinYearsExperience: true,
    });
    expect(hidden.body).toMatchObject({ minYearsExperience: 3, hideMinYearsExperience: true });
    const seen = await adOf(job.path);
    expect(seen.job.minYearsExperience).toBeNull();
    expect(seen.job).not.toHaveProperty("hideMinYearsExperience");

    // Whole years from 1 to 40.
    for (const bad of [0, 2.5, 41]) {
      const refused = await owner.api("PATCH", owner.at(`/jobs/${job.id}`), {
        minYearsExperience: bad,
      });
      expect(refused.status).toBe(400);
    }

    // Null clears it; left out keeps it.
    const cleared = await owner.api<Own>("PATCH", owner.at(`/jobs/${job.id}`), {
      minYearsExperience: null,
    });
    expect(cleared.body).toMatchObject({ minYearsExperience: null, hideMinYearsExperience: true });
  });

  it("clears the pay and requirements when a PATCH sends null", async () => {
    const app = createTestApp();
    const { owner } = await salonOwner(app);
    const job = await postJob(owner, { requirements: "Two years in a busy salon" });
    const cleared = await owner.api<SalonJob & { requirements: string | null }>(
      "PATCH",
      owner.at(`/jobs/${job.id}`),
      { payMin: null, payMax: null, requirements: null },
    );
    expect(cleared.status).toBe(200);
    expect(cleared.body).toMatchObject({ pay: null, requirements: null });
  });

  it("keeps the ad's formatting as it was sent (D-54)", async () => {
    const app = createTestApp();
    const { owner } = await salonOwner(app);
    const description =
      "A **busy** salon after a *calm* colourist.\n\n- Paid education\n- Free cuts\n\n1. Apply\n2. Trial day";
    const job = await postJob(owner, { description, requirements: "- Cert III" });
    expect(job).toMatchObject({ description, requirements: "- Cert III" });
  });

  it("refuses contact details in the ad, on the field they're in (D-54)", async () => {
    const app = createTestApp();
    const { owner } = await salonOwner(app);
    const posted = await owner.api<{ errors: { path: string; message: string }[] }>(
      "POST",
      owner.at("/jobs"),
      {
        ...jobInput({
          description: "A busy salon after a colourist. Call Jess on 0412 **345** 678 to chat.",
          requirements: "Send your folio to jobs@example.com",
        }),
        publish: false,
      },
    );
    expect(posted.status).toBe(400);
    expect(posted.body.errors).toEqual(
      expect.arrayContaining([
        { path: "description", message: expect.stringContaining("phone number") },
        { path: "requirements", message: expect.stringContaining("email address") },
      ]),
    );

    const job = await postJob(owner, {}, false);
    const changed = await owner.api<{ errors: { path: string }[] }>(
      "PATCH",
      owner.at(`/jobs/${job.id}`),
      { title: "Colourist, see @ourhairsalon" },
    );
    expect(changed.status).toBe(400);
    expect(changed.body.errors).toEqual([expect.objectContaining({ path: "title" })]);
  });
});

describe("applicants", () => {
  it("shows a salon only its own applicants, and marks them viewed", async () => {
    const app = createTestApp();
    const a = await salonOwner(app);
    const b = await salonOwner(app);
    const jobA = await postJob(a.owner);
    const jobB = await postJob(b.owner);
    const seeker = await readySeeker(app, "Candidate");
    const other = await readySeeker(app, "Elsewhere");
    expect((await seeker.api("POST", `/v1/jobs/${jobA.id}/apply`, APPLY)).status).toBe(201);
    expect((await other.api("POST", `/v1/jobs/${jobB.id}/apply`, APPLY)).status).toBe(201);

    const list = await a.owner.api<{
      job: SalonJob;
      items: {
        id: string;
        isNew: boolean;
        status: string;
        candidateId: string;
        verification: {
          level: number;
          references: { identity?: string };
          mobile: boolean;
          email: boolean;
          score: number;
        };
      }[];
    }>("GET", a.owner.at(`/jobs/${jobA.id}/applicants`));
    expect(list.status).toBe(200);
    expect(list.body.items).toHaveLength(1);
    const [applicant] = list.body.items;
    expect(applicant).toMatchObject({ isNew: true, status: "viewed" });
    expect(applicant?.verification.level).toBe(1);
    expect(applicant?.verification.references.identity).toMatch(/^SSV-/);
    // Verification score (D-41): mobile 20, email 15 and ID 30.
    expect(applicant?.verification).toMatchObject({ mobile: true, email: true, score: 65 });
    const again = await a.owner.api<{ items: { isNew: boolean }[] }>(
      "GET",
      a.owner.at(`/jobs/${jobA.id}/applicants`),
    );
    expect(again.body.items[0]?.isNew).toBe(false);

    // A hidden profile: only the salon they applied to sees it (D-13), and how it can contact them,
    // never their address or number in the profile itself.
    expect(
      (await seeker.api("PATCH", "/v1/me/profile/settings", { visibility: "hidden" })).status,
    ).toBe(200);
    const candidateId = applicant?.candidateId as string;
    const full = await a.owner.api<{
      contact: { message: boolean; phone: boolean; phoneAfterCheck: boolean };
      verification: { score: number };
      profile: { firstName: string };
      applications: { jobId: string }[];
    }>("GET", a.owner.at(`/candidates/${candidateId}`));
    expect(full.status).toBe(200);
    // Applying needs a mobile (D-08), and their settings let salons call or text it.
    // Not checked yet (D-62): their number shows once we've checked the salon.
    expect(full.body.contact).toEqual({
      message: true,
      phone: false,
      phoneAfterCheck: true,
      blocked: false,
    });
    for (const look of [
      `/candidates/${candidateId}/phone`,
      `/candidates/${candidateId}/phone?dry_run=true`,
    ]) {
      const refused = await a.owner.api<{ detail: string; hint: string }>("POST", a.owner.at(look));
      expect(refused.status).toBe(403);
      expect(refused.body.detail).toBe("Numbers show once we've checked your salon");
      expect(refused.body.hint).toBeTruthy();
    }
    await checkSalon(a.salon.id);
    const checked = await a.owner.api<{ contact: unknown }>(
      "GET",
      a.owner.at(`/candidates/${candidateId}`),
    );
    expect(checked.body.contact).toEqual({
      message: true,
      phone: true,
      phoneAfterCheck: false,
      blocked: false,
    });
    expect(full.body.verification.score).toBe(65);
    expect(JSON.stringify(full.body)).not.toContain(seeker.email);
    expect(full.body.applications.map((x) => x.jobId)).toEqual([jobA.id]);
    // Nor can another salon: not verified, it reaches only its own applicants (S-03).
    expect((await b.owner.api("GET", b.owner.at(`/candidates/${candidateId}`))).status).toBe(403);
    // Nor can a salon move another salon's applications along.
    expect(
      (
        await b.owner.api("PATCH", b.owner.at(`/applications/${applicant?.id}`), {
          status: "hired",
        })
      ).status,
    ).toBe(404);

    const shortlisted = await a.owner.api<{ status: string }>(
      "PATCH",
      a.owner.at(`/applications/${applicant?.id}`),
      { status: "shortlisted" },
    );
    expect(shortlisted.body.status).toBe("shortlisted");
    const told = app.sent.filter((m) => m.to === seeker.email);
    expect(told.map((m) => m.subject)).toEqual([
      expect.stringContaining("Update on your application"),
    ]);
    // The same status again tells nobody.
    await a.owner.api("PATCH", a.owner.at(`/applications/${applicant?.id}`), {
      status: "shortlisted",
    });
    expect(app.sent.filter((m) => m.to === seeker.email)).toHaveLength(1);
    // Nor does a move the salon chooses not to tell them about.
    const quiet = await a.owner.api<{ status: string }>(
      "PATCH",
      a.owner.at(`/applications/${applicant?.id}`),
      { status: "interview", notify: false },
    );
    expect(quiet.body.status).toBe("interview");
    expect(app.sent.filter((m) => m.to === seeker.email)).toHaveLength(1);
    await a.owner.api("PATCH", a.owner.at(`/applications/${applicant?.id}`), {
      status: "shortlisted",
    });
    expect(app.sent.filter((m) => m.to === seeker.email)).toHaveLength(2);
    const mine = await seeker.api<{ items: { status: string }[] }>("GET", "/v1/me/applications");
    expect(mine.body.items[0]?.status).toBe("shortlisted");
  });

  it("doesn't text people who signed up with a mobile number about their applications (D-24)", async () => {
    const app = createTestApp();
    const { owner } = await salonOwner(app);
    const job = await postJob(owner);
    const mobile = await phonePerson(app);
    expect((await mobile.api("PUT", "/v1/me/profile", profileInput())).status).toBe(200);
    await verifyIdentity(mobile);
    expect((await mobile.api("POST", `/v1/jobs/${job.id}/apply`, APPLY)).status).toBe(201);
    const list = await owner.api<{ items: { id: string }[] }>(
      "GET",
      owner.at(`/jobs/${job.id}/applicants`),
    );
    const before = app.sent.filter((m) => m.to === mobile.smsTo).length;
    await owner.api("PATCH", owner.at(`/applications/${list.body.items[0]?.id}`), {
      status: "interview",
    });
    // No email to send it to, and a topic's notices don't come by text: push only.
    expect(app.sent.filter((m) => m.to === mobile.smsTo)).toHaveLength(before);
    const me = await mobile.api<{
      email: string | null;
      phoneNumber: string;
      verification: { email: boolean; score: number };
    }>("GET", "/v1/me");
    expect(me.body).toMatchObject({ email: null, phoneNumber: mobile.phoneNumber });
    // A stand-in email isn't a verified one: mobile 20 and ID 30.
    expect(me.body.verification).toMatchObject({ email: false, score: 50 });
  });

  it("hides banned people's applications", async () => {
    const app = createTestApp();
    const { owner } = await salonOwner(app);
    const job = await postJob(owner);
    const banned = await readySeeker(app, "Banned");
    const fine = await readySeeker(app, "Fine");
    await banned.api("POST", `/v1/jobs/${job.id}/apply`, APPLY);
    await fine.api("POST", `/v1/jobs/${job.id}/apply`, APPLY);
    const before = await owner.api<{ items: { candidateId: string }[] }>(
      "GET",
      owner.at(`/jobs/${job.id}/applicants`),
    );
    expect(before.body.items).toHaveLength(2);

    await query(
      sql`update users set suspended_at = now(), suspended_reason = 'Spam' where email = ${banned.email}`,
    );
    const after = await owner.api<{ items: unknown[]; job: { applicants: number } }>(
      "GET",
      owner.at(`/jobs/${job.id}/applicants`),
    );
    expect(after.body.items).toHaveLength(1);
    expect(after.body.job.applicants).toBe(1);
    const bannedUser = await query<{ id: string }>(
      sql`select id from users where email = ${banned.email}`,
    );
    expect(
      (
        await owner.api(
          "GET",
          owner.at(`/candidates/${encodeId("user", bannedUser[0]?.id as string)}`),
        )
      ).status,
    ).toBe(404);
    // And they're signed out.
    expect((await banned.api("GET", "/v1/me")).status).toBe(401);
  });
});
