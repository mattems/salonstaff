import { claims, salonsFor } from "@salonstaff/db";
import { CONTACT_LIMITS, decodeId, encodeId, uuidv7 } from "@salonstaff/shared";
import { sql } from "drizzle-orm";
import { describe, expect, it, vi } from "vitest";
import { asSalon, postJob, randomAbn, salonOwner, testSuburb, uid } from "./fixtures";
import { APP_ORIGIN, codeFor, createTestApp, query, withDb } from "./helpers";

async function listing(options: { email?: string; abn?: string | null } = {}) {
  return withDb((db) =>
    salonsFor(db).addListing(
      {
        name: `Listing ${uid()}`,
        suburb: testSuburb(),
        state: "QLD",
        postcode: "4005",
        abn: options.abn === undefined ? randomAbn() : options.abn,
        email: options.email ?? null,
        phone: "0730001111",
      },
      { type: "system" },
    ),
  );
}

const claimBody = (abn: string, method: "email" | "review" = "email", email?: string) => ({
  abn,
  contactName: "Clare Claimant",
  phone: "0412000111",
  method,
  ...(email ? { email } : {}),
});

interface Claim {
  id: string;
  status: string;
  sentTo: string | null;
}

describe("claiming a directory listing", () => {
  it("by a link to the listing's email", async () => {
    const app = createTestApp();
    const email = `hello-${uid()}@listed.test`;
    const salon = await listing({ email });
    const salonId = encodeId("salon", salon.id);

    const claimant = await app.person("Claimant", { kind: "salon" });
    const wrongAbn = await claimant.api<{ code: string }>(
      "POST",
      `/v1/salons/${salonId}/claims`,
      claimBody(randomAbn(), "email", email),
    );
    expect(wrongAbn.status).toBe(409);

    // The listing's email is only shown masked: the claimant types it in full (D-36).
    const noEmail = await claimant.api<{ errors: { path: string }[] }>(
      "POST",
      `/v1/salons/${salonId}/claims`,
      claimBody(salon.abn as string),
    );
    expect(noEmail.status).toBe(400);
    expect(noEmail.body.errors).toEqual([expect.objectContaining({ path: "email" })]);
    const wrongEmail = await claimant.api<{ errors: { path: string }[] }>(
      "POST",
      `/v1/salons/${salonId}/claims`,
      claimBody(salon.abn as string, "email", `other-${email}`),
    );
    expect(wrongEmail.status).toBe(400);
    expect(wrongEmail.body.errors).toEqual([expect.objectContaining({ path: "email" })]);
    expect(app.sent.some((m) => m.to === email || m.to === `other-${email}`)).toBe(false);
    // A wrong guess counts towards the day's claims, but isn't a claim to show.
    expect(
      await query(sql`select status, decision_note from salon_claims where salon_id = ${salon.id}`),
    ).toEqual([{ status: "rejected", decision_note: "Wrong email" }]);
    expect((await claimant.api("GET", `/v1/salons/${salonId}/claims/mine`)).status).toBe(404);

    const started = await claimant.api<Claim>(
      "POST",
      `/v1/salons/${salonId}/claims`,
      claimBody(salon.abn as string, "email", ` ${email.toUpperCase()} `),
    );
    expect(started.status).toBe(201);
    expect(started.body.status).toBe("pending_email");
    expect(started.body.sentTo).toBe("h•••@l•••.test");
    const message = app.sent.find((m) => m.to === email);
    expect(message?.subject).toContain("is the code to manage");
    const token = new URL(message?.text.match(/https?:\/\/\S+/)?.[0] as string).searchParams.get(
      "token",
    ) as string;
    // Only the hash is stored.
    const stored = await query<{ token_hash: string }>(
      sql`select token_hash from salon_claims where id = ${decodeId("claim", started.body.id)}`,
    );
    expect(stored[0]?.token_hash).not.toContain(token);

    // Someone else holding the link can't use it.
    const stranger = await app.person("Stranger", { kind: "salon" });
    expect((await stranger.api("POST", `/v1/claims/verify/${token}`)).status).toBe(403);
    expect((await claimant.api("POST", "/v1/claims/verify/not-a-real-token")).status).toBe(400);

    const confirmed = await claimant.api<{
      claim: Claim;
      salon: { id: string; entitlement: { via: string } };
    }>("POST", `/v1/claims/verify/${token}`);
    expect(confirmed.status).toBe(200);
    expect(confirmed.body.claim.status).toBe("approved");
    expect(confirmed.body.salon.id).toBe(salonId);
    expect(confirmed.body.salon.entitlement.via).toBe("free");
    const me = await claimant.api<{ kind: string; salons: { id: string; role: string }[] }>(
      "GET",
      "/v1/me",
    );
    expect(me.body).toMatchObject({ kind: "salon", salons: [{ id: salonId, role: "owner" }] });
    // Single use.
    expect((await claimant.api("POST", `/v1/claims/verify/${token}`)).status).toBe(400);
    // Its owner has nothing more to claim; someone else still can (D-11). It can post jobs.
    expect(
      (
        await claimant.api(
          "POST",
          `/v1/salons/${salonId}/claims`,
          claimBody(salon.abn as string, "email", email),
        )
      ).status,
    ).toBe(409);
    expect(
      (
        await stranger.api(
          "POST",
          `/v1/salons/${salonId}/claims`,
          claimBody(salon.abn as string, "email", email),
        )
      ).status,
    ).toBe(201);
    await postJob(asSalon(claimant, salonId), {
      suburb: salon.suburb,
      state: "QLD",
      postcode: "4005",
    });
    const page = await claimant.api<{ claimable: boolean; jobs: unknown[] }>(
      "GET",
      `/v1/salons/by-path?path=/salons/queensland/${salon.suburbSlug}/${salon.slug}`,
    );
    expect(page.body.claimable).toBe(false);
    expect(page.body.jobs).toHaveLength(1);
  });

  it("tells the business who asked by the account's own name and phone (D-36)", async () => {
    const app = createTestApp();
    const email = `named-${uid()}@listed.test`;
    const salon = await listing({ email });
    const salonId = encodeId("salon", salon.id);

    // No name or phone on the account: they're needed in the claim.
    const nameless = await app.person("Nameless", { kind: "salon" });
    const missing = await nameless.api<{ errors: { path: string }[] }>(
      "POST",
      `/v1/salons/${salonId}/claims`,
      { abn: salon.abn, method: "email", email },
    );
    expect(missing.status).toBe(400);
    expect(missing.body.errors.map((e) => e.path)).toEqual(["contactName", "phone"]);

    // With them on the account, what's typed doesn't count.
    const named = await app.person("Named", { kind: "salon" });
    await query(
      sql`update users set name = 'Nina Named', contact_phone = '+61412000222' where email = ${named.email}`,
    );
    const started = await named.api<Claim>("POST", `/v1/salons/${salonId}/claims`, {
      abn: salon.abn,
      method: "email",
      email,
      contactName: "Someone Else",
    });
    expect(started.status).toBe(201);
    expect(app.sent.find((m) => m.to === email)?.text).toContain("Nina Named asked to manage");
    expect(
      await query(
        sql`select contact_name, phone from salon_claims where id = ${decodeId("claim", started.body.id)}`,
      ),
    ).toEqual([{ contact_name: "Nina Named", phone: "+61412000222" }]);
  });

  it("by staff review, which the admin portal approves or rejects", async () => {
    const app = createTestApp();
    // No email on the listing: review is the only way.
    const salon = await listing({ abn: null });
    const salonId = encodeId("salon", salon.id);
    const first = await app.person("First", { kind: "salon" });
    const second = await app.person("Second", { kind: "salon" });
    const a = await first.api<Claim>(
      "POST",
      `/v1/salons/${salonId}/claims`,
      claimBody(randomAbn()),
    );
    expect(a.body).toMatchObject({ status: "pending_review", sentTo: null });
    const b = await second.api<Claim>(
      "POST",
      `/v1/salons/${salonId}/claims`,
      claimBody(randomAbn()),
    );
    expect((await first.api<Claim>("GET", `/v1/salons/${salonId}/claims/mine`)).body.id).toBe(
      a.body.id,
    );
    // Their account says it's waiting, so it isn't taken for a new one with nothing (D-61).
    type Pending = { pendingClaims: { id: string; status: string; salon: { id: string } }[] };
    expect((await first.api<Pending>("GET", "/v1/me")).body.pendingClaims).toEqual([
      expect.objectContaining({
        id: a.body.id,
        status: "pending_review",
        salon: expect.objectContaining({ id: salonId }),
      }),
    ]);

    const staffId = uuidv7();
    const decision = await withDb((db) =>
      claims(db).approve(decodeId("claim", a.body.id) as string, staffId, "Checked the ABN"),
    );
    expect(decision.claim.status).toBe("approved");
    expect((await first.api<Pending>("GET", "/v1/me")).body.pendingClaims).toEqual([]);
    expect(decision.salon.claimedAt).not.toBeNull();
    expect(decision.otherOwners).toEqual([]);
    expect(
      await query(
        sql`select role from salon_members where salon_id = ${salon.id} and user_id = (select id from users where email = ${first.email})`,
      ),
    ).toEqual([{ role: "owner" }]);
    expect(decision.contact?.email).toBe(first.email);
    // The other open claim on it is closed.
    expect((await second.api<Claim>("GET", `/v1/salons/${salonId}/claims/mine`)).body.status).toBe(
      "rejected",
    );
    await expect(
      withDb((db) => claims(db).approve(decodeId("claim", b.body.id) as string, staffId)),
    ).rejects.toThrow(/already been decided/);
    const audit = await query<{ actor_type: string; actor_id: string }>(
      sql`select actor_type, actor_id from audit_log where action = 'claim.approved' and target_id = ${decodeId("claim", a.body.id)}`,
    );
    expect(audit).toEqual([{ actor_type: "staff", actor_id: staffId }]);

    const otherEmail = `x-${uid()}@listed.test`;
    const other = await listing({ email: otherEmail });
    const third = await app.person("Third", { kind: "salon" });
    const c = await third.api<Claim>(
      "POST",
      `/v1/salons/${encodeId("salon", other.id)}/claims`,
      claimBody(other.abn as string, "email", otherEmail),
    );
    expect(c.body.status).toBe("pending_email");
    // Can't reach the inbox: switch to review. The link stops working.
    const switched = await third.api<Claim>("POST", `/v1/claims/${c.body.id}/review`);
    expect(switched.body.status).toBe("pending_review");
    const rejected = await withDb((db) =>
      claims(db).reject(decodeId("claim", c.body.id) as string, staffId, "Couldn't confirm"),
    );
    expect(rejected.claim).toMatchObject({ status: "rejected", decisionNote: "Couldn't confirm" });
    expect((await third.api<{ salons: unknown[] }>("GET", "/v1/me")).body.salons).toEqual([]);
  });

  it("lets someone who already runs a salon claim another listing", async () => {
    const app = createTestApp();
    const { owner, salon: own } = await salonOwner(app);
    const salon = await listing({ abn: null });
    const started = await owner.api<Claim>(
      "POST",
      `/v1/salons/${encodeId("salon", salon.id)}/claims`,
      claimBody(randomAbn()),
    );
    expect(started.status).toBe(201);
    await withDb((db) =>
      claims(db).approve(decodeId("claim", started.body.id) as string, uuidv7()),
    );
    const mine = await owner.api<{ items: { id: string; business: { id: string } }[] }>(
      "GET",
      "/v1/employer/salons",
    );
    expect(mine.body.items.map((s) => s.id)).toEqual([own.id, encodeId("salon", salon.id)]);
    // Into the business they own (D-76).
    expect(mine.body.items[1]?.business.id).toBe(mine.body.items[0]?.business.id);
  });

  it("puts a claimed listing in a new business when asked (D-76)", async () => {
    const app = createTestApp();
    const { owner } = await salonOwner(app);
    const salon = await listing({ abn: null });
    const salonId = encodeId("salon", salon.id);
    const started = await owner.api<Claim>("POST", `/v1/salons/${salonId}/claims`, {
      ...claimBody(randomAbn()),
      businessId: "new",
    });
    expect(started.status).toBe(201);
    await withDb((db) =>
      claims(db).approve(decodeId("claim", started.body.id) as string, uuidv7()),
    );
    const theirs = await owner.api<{ items: { name: string; role: string }[] }>(
      "GET",
      "/v1/employer/businesses",
    );
    expect(theirs.body.items.map((b) => [b.name, b.role])).toEqual([
      [expect.any(String), "owner"],
      [salon.name, "owner"],
    ]);
    // A business that isn't theirs to add to is refused at the start.
    const other = await salonOwner(app);
    const business = (
      await other.owner.api<{ items: { id: string }[] }>("GET", "/v1/employer/businesses")
    ).body.items[0]?.id as string;
    const elsewhere = await listing({ abn: null });
    const refused = await owner.api(
      "POST",
      `/v1/salons/${encodeId("salon", elsewhere.id)}/claims`,
      { ...claimBody(randomAbn()), businessId: business },
    );
    expect(refused.status).toBe(404);
  });

  it("lets someone claim a listing that already has an owner, telling the owner", async () => {
    const app = createTestApp();
    const salon = await listing({ abn: null });
    const salonId = encodeId("salon", salon.id);
    const original = await app.person("Original", { kind: "salon" });
    const first = await original.api<Claim>(
      "POST",
      `/v1/salons/${salonId}/claims`,
      claimBody(randomAbn()),
    );
    const firstDecision = await withDb((db) =>
      claims(db).approve(decodeId("claim", first.body.id) as string, uuidv7()),
    );

    const successor = await app.person("Successor", { kind: "salon" });
    const second = await successor.api<Claim>(
      "POST",
      `/v1/salons/${salonId}/claims`,
      claimBody(firstDecision.salon.abn as string),
    );
    expect(second.status).toBe(201);
    const decision = await withDb((db) =>
      claims(db).approve(decodeId("claim", second.body.id) as string, uuidv7()),
    );
    // Both are owners now.
    expect(decision.otherOwners).toEqual([
      { userId: expect.any(String), email: original.email, phoneNumber: null },
    ]);
    const team = await successor.api<{ members: { role: string; you: boolean }[] }>(
      "GET",
      `/v1/employer/salons/${salonId}/team`,
    );
    expect(team.body.members.map((m) => m.role)).toEqual(["owner", "owner"]);
  });

  it("returns a claimed listing to the directory when its owner deletes their account", async () => {
    const app = createTestApp();
    const salon = await listing({ abn: null });
    const person = await app.person("Departing", { kind: "salon" });
    const started = await person.api<Claim>(
      "POST",
      `/v1/salons/${encodeId("salon", salon.id)}/claims`,
      claimBody(randomAbn()),
    );
    await withDb((db) =>
      claims(db).approve(decodeId("claim", started.body.id) as string, uuidv7()),
    );
    expect((await person.api("DELETE", "/v1/me")).status).toBe(200);
    expect(await query(sql`select claimed_at, source from salons where id = ${salon.id}`)).toEqual([
      { claimed_at: null, source: "directory" },
    ]);
    expect(await query(sql`select 1 from salon_members where salon_id = ${salon.id}`)).toEqual([]);
  });
});

describe("claims hardened in the 2026-12-11 audit", () => {
  const app = createTestApp();
  const start = (
    who: { cookie: string },
    salonId: string,
    body: Record<string, unknown>,
    ip = `198.51.100.${Math.floor(Math.random() * 250) + 1}-${uid()}`,
  ) =>
    app.call(`/v1/salons/${salonId}/claims`, {
      method: "POST",
      headers: {
        Cookie: who.cookie,
        Origin: APP_ORIGIN,
        "Content-Type": "application/json",
        "CF-Connecting-IP": ip,
      },
      body: JSON.stringify(body),
    });
  const byEmail = (email: string) => ({
    contactName: "Clare Claimant",
    phone: "0412000111",
    method: "email",
    email,
  });

  it("C-8: a dry run doesn't ask the business register", async () => {
    const withRegister = createTestApp({ env: { ABR_GUID: "test-guid" } });
    const salon = await listing({ abn: null });
    const claimant = await withRegister.person("Dry", { kind: "salon" });
    const register = vi
      .spyOn(globalThis, "fetch")
      .mockImplementation(async () => new Response("callback({})"));
    try {
      const path = `/v1/salons/${encodeId("salon", salon.id)}/claims`;
      const body = claimBody(randomAbn(), "review");
      expect((await claimant.api("POST", `${path}?dry_run=true`, body)).status).toBe(201);
      const asked = () =>
        register.mock.calls.filter(([url]) => String(url).includes("abr.business.gov.au"));
      expect(asked()).toHaveLength(0);
      expect((await claimant.api("POST", path, body)).status).toBe(201);
      expect(asked()).toHaveLength(1);
    } finally {
      register.mockRestore();
    }
  });

  it("T-12: a claim started without an ABN can't be switched to a staff check", async () => {
    const email = `noabn-${uid()}@listed.test`;
    const salon = await listing({ email });
    const claimant = await app.person("NoAbn", { kind: "salon" });
    const started = await claimant.api<Claim>(
      "POST",
      `/v1/salons/${encodeId("salon", salon.id)}/claims`,
      byEmail(email),
    );
    expect(started.body.status).toBe("pending_email");
    for (const path of [
      `/v1/claims/${started.body.id}/review?dry_run=true`,
      `/v1/claims/${started.body.id}/review`,
    ]) {
      const refused = await claimant.api<{ errors: { path: string }[] }>("POST", path);
      expect(refused.status, path).toBe(400);
      expect(refused.body.errors).toEqual([expect.objectContaining({ path: "abn" })]);
    }
    expect(
      (await claimant.api<Claim>("GET", `/v1/salons/${encodeId("salon", salon.id)}/claims/mine`))
        .body.status,
    ).toBe("pending_email");
  });

  it("C-5: wrong guesses at one listing, from many accounts, stop claims by code there", async () => {
    const email = `guess-${uid()}@listed.test`;
    const salon = await listing({ email });
    const salonId = encodeId("salon", salon.id);
    for (let i = 0; i < CONTACT_LIMITS.wrongClaimGuessesPerListing; i++) {
      const guesser = await app.person(`Guesser${i}`, { kind: "salon" });
      expect((await start(guesser, salonId, byEmail(`info${i}@guess.test`))).status).toBe(400);
    }
    // Now even the right email answers the same refusal, so it tells nothing.
    const right = await start(
      await app.person("Owner", { kind: "salon" }),
      salonId,
      byEmail(email),
    );
    expect(right.status).toBe(429);
    expect(app.sent.some((m) => m.to === email)).toBe(false);
  });

  it("C-5: wrong guesses from one address stop its claims by code on any listing", async () => {
    const ip = `203.0.113.${Math.floor(Math.random() * 250) + 1}-${uid()}`;
    let guesses = 0;
    while (guesses < CONTACT_LIMITS.wrongClaimGuessesPerIp) {
      const guesser = await app.person("IpGuesser", { kind: "salon" });
      for (
        let i = 0;
        i < CONTACT_LIMITS.claimsPerDay && guesses < CONTACT_LIMITS.wrongClaimGuessesPerIp;
        i++
      ) {
        const salon = await listing({ email: `x-${uid()}@listed.test` });
        const wrong = await start(
          guesser,
          encodeId("salon", salon.id),
          byEmail(`no-${uid()}@guess.test`),
          ip,
        );
        expect(wrong.status).toBe(400);
        guesses++;
      }
    }
    const email = `fresh-${uid()}@listed.test`;
    const salon = await listing({ email });
    const from = await app.person("SameIp", { kind: "salon" });
    expect((await start(from, encodeId("salon", salon.id), byEmail(email), ip)).status).toBe(429);
    // Another address is fine.
    expect((await start(from, encodeId("salon", salon.id), byEmail(email))).status).toBe(201);
  });
});

describe("claims on a salon that already has owners (D-62)", () => {
  /** A listing with an email, claimed by its first owner with the code sent there. */
  async function ownedListing(app: ReturnType<typeof createTestApp>) {
    const email = `owned-${uid()}@listed.test`;
    const salon = await listing({ email });
    const salonId = encodeId("salon", salon.id);
    const first = await app.person("First", { kind: "salon" });
    const started = await first.api<Claim>(
      "POST",
      `/v1/salons/${salonId}/claims`,
      claimBody(salon.abn as string, "email", email),
    );
    const done = await first.api<{ claim: Claim; salon: { checked: boolean } }>(
      "POST",
      `/v1/claims/${started.body.id}/code`,
      { code: codeFor(app.sent, email) },
    );
    expect(done.body.claim.status).toBe("approved");
    // Proven by a code to its own email: the salon counts as checked.
    expect(done.body.salon.checked).toBe(true);
    return { salon, salonId, email, first };
  }

  it("takes a proven claim to the owners, and one of them says yes", async () => {
    const app = createTestApp();
    const { salon, salonId, email, first } = await ownedListing(app);

    const successor = await app.person("Successor", { kind: "salon" });
    const started = await successor.api<Claim>(
      "POST",
      `/v1/salons/${salonId}/claims`,
      claimBody(salon.abn as string, "email", email),
    );
    expect(started.status).toBe(201);
    const proven = await successor.api<{ claim: Claim; salon: unknown }>(
      "POST",
      `/v1/claims/${started.body.id}/code`,
      { code: codeFor(app.sent, email) },
    );
    expect(proven.status).toBe(200);
    expect(proven.body).toMatchObject({ claim: { status: "pending_owners" }, salon: null });
    expect(app.sent.filter((m) => m.to === first.email).map((m) => m.subject)).toContainEqual(
      expect.stringContaining("asked to be an owner of"),
    );
    const me = await successor.api<{ salons: unknown[]; pendingClaims: { status: string }[] }>(
      "GET",
      "/v1/me",
    );
    expect(me.body.salons).toEqual([]);
    expect(me.body.pendingClaims).toEqual([expect.objectContaining({ status: "pending_owners" })]);

    // Only the salon's owners see it and answer it.
    const team = await first.api<{ claims: { id: string; name: string }[] }>(
      "GET",
      `/v1/employer/salons/${salonId}/team`,
    );
    expect(team.body.claims).toEqual([
      expect.objectContaining({ id: started.body.id, name: "Clare Claimant" }),
    ]);
    const answer = (who: typeof first, to: "approve" | "decline", query = "") =>
      who.api(
        "POST",
        `/v1/employer/salons/${salonId}/team/claims/${started.body.id}/${to}${query}`,
      );
    expect((await answer(successor, "approve")).status).toBe(404);
    expect((await answer(first, "approve", "?dry_run=true")).status).toBe(200);
    expect(
      (await first.api<{ claims: unknown[] }>("GET", `/v1/employer/salons/${salonId}/team`)).body
        .claims,
    ).toHaveLength(1);

    expect((await answer(first, "approve")).status).toBe(200);
    const after = await successor.api<{ salons: { id: string; role: string }[] }>("GET", "/v1/me");
    expect(after.body.salons).toEqual([expect.objectContaining({ id: salonId, role: "owner" })]);
    expect(app.sent.filter((m) => m.to === successor.email).map((m) => m.subject)).toContainEqual(
      expect.stringContaining("You're now an owner of"),
    );
    // Answered once only.
    expect((await answer(first, "decline")).status).toBe(404);
    const [decided] = await query<{ decided_by: string }>(
      sql`select decided_by from salon_claims where id = ${decodeId("claim", started.body.id)}`,
    );
    expect(decided?.decided_by).toMatch(/^owner:/);
  });

  it("refuses the claim when an owner says no, and hands it to staff after a week", async () => {
    const app = createTestApp();
    const { salon, salonId, first } = await ownedListing(app);

    // Asking for a staff check goes to the owners first too.
    const declined = await app.person("Declined", { kind: "salon" });
    const asked = await declined.api<Claim>(
      "POST",
      `/v1/salons/${salonId}/claims`,
      claimBody(salon.abn as string, "review"),
    );
    expect(asked.body.status).toBe("pending_owners");
    expect(
      (
        await first.api(
          "POST",
          `/v1/employer/salons/${salonId}/team/claims/${asked.body.id}/decline`,
        )
      ).status,
    ).toBe(200);
    const mine = await declined.api<Claim & { decisionNote: string }>(
      "GET",
      `/v1/salons/${salonId}/claims/mine`,
    );
    expect(mine.body).toMatchObject({
      status: "rejected",
      decisionNote: "One of the salon's owners said no.",
    });
    expect(app.sent.filter((m) => m.to === declined.email).map((m) => m.subject)).toContainEqual(
      expect.stringContaining("wasn't approved"),
    );

    // Nobody answers this one for a week: staff decide.
    const waiting = await app.person("Waiting", { kind: "salon" });
    const unanswered = await waiting.api<Claim>(
      "POST",
      `/v1/salons/${salonId}/claims`,
      claimBody(salon.abn as string, "review"),
    );
    expect(unanswered.body.status).toBe("pending_owners");
    const claimId = decodeId("claim", unanswered.body.id) as string;
    await withDb((db) => claims(db).ownersDidntAnswer());
    expect((await waiting.api<Claim>("GET", `/v1/salons/${salonId}/claims/mine`)).body.status).toBe(
      "pending_owners",
    );
    await query(
      sql`update salon_claims set owners_asked_at = now() - interval '8 days' where id = ${claimId}`,
    );
    await withDb((db) => claims(db).ownersDidntAnswer());
    expect((await waiting.api<Claim>("GET", `/v1/salons/${salonId}/claims/mine`)).body.status).toBe(
      "pending_review",
    );
    expect(
      (await first.api<{ claims: unknown[] }>("GET", `/v1/employer/salons/${salonId}/team`)).body
        .claims,
    ).toEqual([]);
  });
});
