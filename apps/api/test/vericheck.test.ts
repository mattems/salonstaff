/**
 * The ID check with Vericheck (D-25), against a fake of its test mode (vericheck-fake.ts): the
 * SDK's real requests, receipts signed with a real key, webhooks signed with a real secret.
 */
import { encodeId, LIMITS } from "@salonstaff/shared";
import { sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import type { Env } from "../src/env";
import { requireVericheck, vericheckFromEnv } from "../src/lib/vericheck";
import { type Person, profileInput } from "./fixtures";
import { createTestApp, query } from "./helpers";
import { adminCaller, staffMember, userIdOf } from "./staff";
import { fakeVericheck, SERVICE_ID, TEST_KEY } from "./vericheck-fake";

interface Started {
  url: string;
  sessionId: string | null;
  captureToken: string | null;
}

interface Checks {
  verification: { identity: string; references: { identity?: string }; nameMatched: boolean };
}

const checkRow = (sessionId: string) =>
  query<{
    id: string;
    user_id: string;
    status: string;
    provider: string;
    reference: string | null;
    result: Record<string, unknown>;
    receipt: string | null;
    person_id: string | null;
  }>(
    sql`select id, user_id, status, provider, reference, result, receipt, person_id
        from seeker_checks where provider_ref = ${sessionId}`,
  ).then((rows) => rows[0]);

const auditCount = (targetId: string, action: string) =>
  query<{ n: number }>(
    sql`select count(*)::int as n from audit_log where target_id = ${targetId} and action = ${action}`,
  ).then((rows) => rows[0]?.n ?? 0);

/** A webhook the fake sent: a retry's first attempt sends none. */
function sent<T>(delivery: T | null): T {
  expect(delivery).not.toBeNull();
  return delivery as T;
}

async function setup(options: { forgetFails?: boolean } = {}) {
  const fake = await fakeVericheck(options);
  const app = createTestApp({ env: fake.env, vericheckFetch: fake.send });
  /** Delivers a webhook as Vericheck would. */
  const deliver = (d: { body: string; headers: Record<string, string> }) =>
    app.call("/v1/webhooks/vericheck", { method: "POST", headers: d.headers, body: d.body });
  /** A job seeker with a profile, whose name is what the fake's documents say by default. */
  async function seeker(name = "Sam") {
    const person = await app.person(name);
    const profile = profileInput({
      firstName: "Sam",
      lastName: `Tester${crypto.randomUUID().slice(0, 6)}`,
    });
    expect((await person.api("PUT", "/v1/me/profile", profile)).status).toBe(200);
    const idName = { given_names: "SAM ALEX", family_name: profile.lastName.toUpperCase() };
    return Object.assign(person, { idName });
  }
  const start = (person: Person, body: Record<string, unknown> = {}) =>
    person.api<Started>("POST", "/v1/me/checks/identity", body);
  const verification = async (person: Person) =>
    (await person.api<Checks>("GET", "/v1/me/checks")).body.verification;
  return { fake, app, deliver, seeker, start, verification };
}

describe("the ID check with Vericheck", () => {
  it("starts a session for the signed-in seeker: our user ID, only what we ask for, remembered", async () => {
    const { fake, seeker, start } = await setup();
    const sam = await seeker();
    const started = await start(sam, { returnUrl: "salonstaff://verify-complete" });
    expect(started.status).toBe(200);
    expect(started.body.url).toMatch(/^http:\/\/vericheck\.test\/capture\//);
    expect(started.body.sessionId).toMatch(/^ses_/);
    expect(started.body.captureToken).toBe(started.body.url.split("/").pop());

    const sent = fake.created.at(-1);
    const row = await checkRow(started.body.sessionId as string);
    expect(row).toMatchObject({ provider: "vericheck", status: "pending", receipt: null });
    // The reference is our user ID: never an email or a name. The key went only to Vericheck.
    expect(sent).toMatchObject({
      reference: row?.user_id,
      request: { name: true, age_over: 18 },
      remember: true,
      redirect_url: "salonstaff://verify-complete",
      test_outcome: "approved",
      authorization: `Bearer ${TEST_KEY}`,
    });
    expect(JSON.stringify(started.body)).not.toContain(TEST_KEY);
    // Not the document's details (C-4): nothing reads them, and the receipt is kept.
    expect((sent as { request: unknown }).request).toEqual({ name: true, age_over: 18 });
  });

  it("passes on session.approved, keeping only the receipt, the person ID and whether the name matched", async () => {
    const { fake, deliver, seeker, start, verification } = await setup();
    const sam = await seeker();
    const { sessionId } = (await start(sam)).body;
    const approved = sent(await fake.finish(sessionId as string, { name: sam.idName }));

    // A retry of the same delivery changes nothing.
    for (let i = 0; i < 2; i++) expect((await deliver(approved)).status).toBe(204);

    const row = await checkRow(sessionId as string);
    const receipt = JSON.parse(approved.body as string).data.receipt as string;
    const personId = JSON.parse(approved.body as string).data.person_id as string;
    expect(row).toMatchObject({
      status: "verified",
      receipt,
      person_id: personId,
      result: { nameMatched: true },
    });
    expect(row?.reference).toMatch(/^SSV-/);
    // Nothing read from the document is kept outside the signed receipt.
    expect(JSON.stringify(row?.result)).not.toMatch(/SAM|passport|AUS|2031/);
    expect(await auditCount(row?.id as string, "check.verified")).toBe(1);
    expect(await verification(sam)).toMatchObject({ identity: "verified", nameMatched: true });
  });

  it("passes with nameMatched false when the ID's name isn't the profile's", async () => {
    const { fake, deliver, seeker, start, verification } = await setup();
    const sam = await seeker();
    const { sessionId } = (await start(sam)).body;
    const approved = sent(
      await fake.finish(sessionId as string, {
        name: { given_names: "ALEX", family_name: "SOMEONE" },
      }),
    );
    expect((await deliver(approved)).status).toBe(204);
    expect(await verification(sam)).toMatchObject({ identity: "verified", nameMatched: false });
  });

  it('fails on session.rejected (test_outcome "rejected"), and they can start again', async () => {
    const { fake, deliver, seeker, start, verification } = await setup();
    const sam = await seeker();
    const started = await start(sam, { testOutcome: "rejected" });
    expect(fake.created.at(-1)?.test_outcome).toBe("rejected");
    const rejected = sent(await fake.finish(started.body.sessionId as string));
    expect((await deliver(rejected)).status).toBe(204);

    const row = await checkRow(started.body.sessionId as string);
    expect(row).toMatchObject({
      status: "failed",
      receipt: null,
      person_id: null,
      reference: null,
    });
    expect(await verification(sam)).toMatchObject({ identity: "failed" });
    expect((await start(sam)).status).toBe(200);
  });

  it('stays pending through a retry (test_outcome "retry"), then passes', async () => {
    const { fake, deliver, seeker, start, verification } = await setup();
    const sam = await seeker();
    const { sessionId } = (await start(sam, { testOutcome: "retry" })).body;
    // The first attempt asks for another: Vericheck sends nothing.
    expect(await fake.finish(sessionId as string, { name: sam.idName })).toBeNull();
    expect(await verification(sam)).toMatchObject({ identity: "pending" });

    const approved = sent(await fake.finish(sessionId as string, { name: sam.idName }));
    expect((await deliver(approved)).status).toBe(204);
    expect(await verification(sam)).toMatchObject({ identity: "verified", nameMatched: true });
  });

  it('passes test_outcome "real" through, and its approval verifies them', async () => {
    const { fake, deliver, seeker, start, verification } = await setup();
    const sam = await seeker();
    const started = await start(sam, { testOutcome: "real" });
    expect(started.status).toBe(200);
    expect(fake.created.at(-1)?.test_outcome).toBe("real");
    const approved = sent(
      await fake.finish(started.body.sessionId as string, { name: sam.idName }),
    );
    expect((await deliver(approved)).status).toBe(204);
    expect(await verification(sam)).toMatchObject({ identity: "verified", nameMatched: true });
  });

  it("has no daily limit on starting checks locally", async () => {
    const { seeker, start } = await setup();
    const sam = await seeker();
    for (let i = 0; i < LIMITS.identityChecksPerDay + 2; i++) {
      expect((await start(sam)).status).toBe(200);
    }
  });

  it("fails a session that expired unused", async () => {
    const { fake, deliver, seeker, start, verification } = await setup();
    const sam = await seeker();
    const { sessionId } = (await start(sam)).body;
    const row = await checkRow(sessionId as string);
    const expired = fake.delivery("session.expired", {
      session_id: sessionId,
      reference: row?.user_id,
    });
    expect((await deliver(expired)).status).toBe(204);
    expect(await verification(sam)).toMatchObject({ identity: "failed" });
  });

  it("refuses webhooks and receipts Vericheck didn't sign, and events about someone else", async () => {
    const { app, fake, deliver, seeker, start, verification } = await setup();
    const sam = await seeker();
    const { sessionId } = (await start(sam)).body;

    // Signed with another secret.
    const approved = sent(await fake.finish(sessionId as string, { name: sam.idName }));
    const forged = fake.delivery("session.approved", JSON.parse(approved.body as string).data, {
      secret: `whsec_${btoa("someone else's endpoint")}`,
    });
    expect((await deliver(forged)).status).toBe(400);
    // Unsigned.
    const bare = await app.call("/v1/webhooks/vericheck", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: approved.body as string,
    });
    expect(bare.status).toBe(400);

    // Properly delivered, but its receipt is signed with a key that isn't Vericheck's.
    const second = (await start(sam)).body.sessionId as string;
    const badReceipt = sent(await fake.finish(second, { forgeReceipt: true, name: sam.idName }));
    expect((await deliver(badReceipt)).status).toBe(400);
    expect((await checkRow(second))?.status).toBe("pending");

    // An approval naming someone else for Sam's session is ignored.
    const other = JSON.parse(approved.body as string).data;
    const misdirected = fake.delivery("session.approved", {
      ...other,
      reference: crypto.randomUUID(),
    });
    expect((await deliver(misdirected)).status).not.toBe(500);
    expect(await verification(sam)).toMatchObject({ identity: "pending" });

    // Without the webhook secret, the endpoint isn't there.
    const off = createTestApp({ vericheckFetch: fake.send });
    expect((await off.call("/v1/webhooks/vericheck", { method: "POST", body: "{}" })).status).toBe(
      404,
    );
  });

  it("takes testOutcome only with a test key, and refuses a test key deployed", async () => {
    const { app, fake, seeker, start } = await setup();
    const sam = await seeker();

    const mock = createTestApp();
    const mockSeeker = await mock.person("Mo");
    expect((await mockSeeker.api("PUT", "/v1/me/profile", profileInput())).status).toBe(200);
    const refused = await mockSeeker.api("POST", "/v1/me/checks/identity", {
      testOutcome: "rejected",
    });
    expect(refused.status).toBe(400);
    // Without a key, locally, the mock page still stands in.
    const mocked = await mockSeeker.api<Started>("POST", "/v1/me/checks/identity", {});
    expect(mocked.body).toMatchObject({ sessionId: null, captureToken: null });
    expect(mocked.body.url).toContain("/dev/mock-identity");

    // Deployed (no ENVIRONMENT), a test key proves nothing: no check starts with it.
    const testKey = vericheckFromEnv(fake.env as Env, fake.send);
    const context = (environment: Env["ENVIRONMENT"]) =>
      ({ env: { ENVIRONMENT: environment }, get: () => () => testKey }) as never;
    expect(requireVericheck(context("local")).testMode).toBe(true);
    expect(() => requireVericheck(context(undefined))).toThrow(/test key/);

    // And a test session's approval, if one arrived there, passes nobody.
    const { sessionId } = (await start(sam)).body;
    const approved = sent(await fake.finish(sessionId as string, { name: sam.idName }));
    const delivered = await app.call(
      "/v1/webhooks/vericheck",
      { method: "POST", headers: approved.headers, body: approved.body },
      { ENVIRONMENT: "production" },
    );
    expect(delivered.status).toBe(204);
    expect((await checkRow(sessionId as string))?.status).toBe("pending");
  });

  it("calls Workers' own fetch properly when given none", async () => {
    // A closed local port: the call fails, but as a connection error, not "Illegal invocation".
    const vericheck = vericheckFromEnv({
      VERICHECK_KEY: TEST_KEY,
      VERICHECK_URL: "http://127.0.0.1:9",
    } as Env);
    const error = await vericheck?.sessions.create({ reference: "x" }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(Error);
    expect(String(error)).not.toMatch(/Illegal invocation/);
  });

  it("drops the person ID when Vericheck forgets them", async () => {
    const { fake, deliver, seeker, start } = await setup();
    const sam = await seeker();
    const { sessionId } = (await start(sam)).body;
    const approved = sent(await fake.finish(sessionId as string, { name: sam.idName }));
    expect((await deliver(approved)).status).toBe(204);
    const personId = (await checkRow(sessionId as string))?.person_id as string;

    const forgotten = fake.delivery("person.forgotten", { person_id: personId, reason: "deleted" });
    expect((await deliver(forgotten)).status).toBe(204);
    const row = await checkRow(sessionId as string);
    // Still verified, with its receipt: only the re-check is gone.
    expect(row).toMatchObject({ status: "verified", person_id: null });
    expect(row?.receipt).toBeTruthy();
  });

  it("has Vericheck forget them before their account is deleted, and keeps it if Vericheck is down", async () => {
    const { fake, deliver, seeker, start } = await setup();
    const sam = await seeker();
    const { sessionId } = (await start(sam)).body;
    const approved = sent(await fake.finish(sessionId as string, { name: sam.idName }));
    expect((await deliver(approved)).status).toBe(204);
    const row = await checkRow(sessionId as string);

    fake.setForgetFails(true);
    expect((await sam.api("DELETE", "/v1/me")).status).toBe(502);
    expect(await checkRow(sessionId as string)).toBeTruthy();

    fake.setForgetFails(false);
    expect((await sam.api("DELETE", "/v1/me")).status).toBe(200);
    expect(fake.forgotten).toContain(row?.person_id);
    expect(await checkRow(sessionId as string)).toBeUndefined();
  });

  it("has Vericheck forget them when staff reset their verifications", async () => {
    const { fake, deliver, seeker, start } = await setup();
    const admin = adminCaller({ vericheckFetch: fake.send });
    const support = await staffMember("support");
    const sam = await seeker();
    const { sessionId } = (await start(sam)).body;
    const approved = sent(await fake.finish(sessionId as string, { name: sam.idName }));
    expect((await deliver(approved)).status).toBe(204);
    const personId = (await checkRow(sessionId as string))?.person_id as string;

    const id = encodeId("user", await userIdOf(sam.email));
    const reset = await admin(support, "POST", `/users/${id}/reset-verifications`, {}, fake.env);
    expect(reset.status).toBe(200);
    expect(fake.forgotten).toContain(personId);
  });

  it("refuses a receipt issued to another Vericheck app", async () => {
    const { fake, seeker, start } = await setup();
    const elsewhere = createTestApp({
      env: { ...fake.env, VERICHECK_APP: "svc_someone_else" },
      vericheckFetch: fake.send,
    });
    const sam = await seeker();
    const { sessionId } = (await start(sam)).body;
    const approved = sent(await fake.finish(sessionId as string, { name: sam.idName }));
    const delivered = await elsewhere.call("/v1/webhooks/vericheck", {
      method: "POST",
      headers: approved.headers,
      body: approved.body,
    });
    expect(delivered.status).toBe(400);
    expect((await checkRow(sessionId as string))?.status).toBe("pending");
    expect(SERVICE_ID).not.toBe("svc_someone_else");
  });
});
