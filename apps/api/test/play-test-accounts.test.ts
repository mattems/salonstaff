import { schema } from "@salonstaff/db";
import { confirmationTargets, encodeId, uuidv7 } from "@salonstaff/shared";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { withDb } from "./helpers";
import { admin, auditFor, confirm, register, SKIP, staffMember } from "./staff";

type Body = Record<string, unknown>;
type Account = {
  id: string;
  email: string | null;
  created_at: string;
  last_sign_in: {
    at: string;
    ip: string | null;
    user_agent: string | null;
    device: string | null;
  } | null;
  addresses: string[];
};

const ANDROID = "okhttp/4.12.0";
/** Firebase Test Lab's physical devices, where Google Play's pre-launch robot connects from. */
const TEST_LAB = "108.177.6.20";
/** An Australian phone company. */
const TELSTRA = "1.128.0.1";

/**
 * An account made straight in the database as Google sign-in makes one: a Gmail address, a
 * Google `accounts` row, a session and the audit rows signing up and in leave. Every value is
 * unique, so tests running in parallel never touch each other's rows.
 */
async function signedUpWithGoogle(options: {
  ip: string;
  userAgent?: string;
  /** No session left, as 60 days after it ended: only the audit log says where it was. */
  noSession?: boolean;
  /** A job seeker's account (signed up by mobile, then added Google's email) instead. */
  seeker?: boolean;
  /** On a salon's team. */
  salon?: boolean;
}) {
  const id = uuidv7();
  const tag = crypto.randomUUID().slice(0, 8);
  const email = `bessiepratt.${tag}@gmail.com`;
  await withDb(async (db) => {
    await db.insert(schema.users).values({
      id,
      name: `Bessie Pratt ${tag}`,
      email,
      emailVerified: true,
      // Google sign-in makes a salon's account (D-61).
      kind: options.seeker ? "seeker" : "salon",
      ...(options.seeker
        ? {
            phoneNumber: `+6141${String(Math.floor(Math.random() * 1e7)).padStart(7, "0")}`,
            phoneNumberVerified: true,
          }
        : {}),
    });
    await db
      .insert(schema.accounts)
      .values({ id: uuidv7(), userId: id, providerId: "google", accountId: `g-${tag}` });
    if (!options.noSession) {
      await db.insert(schema.sessions).values({
        id: uuidv7(),
        userId: id,
        token: `t-${tag}-${crypto.randomUUID()}`,
        expiresAt: new Date(Date.now() + 86_400_000),
        ipAddress: options.ip,
        userAgent: options.userAgent ?? ANDROID,
      });
    }
    for (const action of ["auth.signed_up", "auth.signed_in"]) {
      await db.insert(schema.auditLog).values({
        id: uuidv7(),
        actorType: "user",
        actorId: id,
        action,
        targetType: "user",
        targetId: id,
        ip: options.ip,
      });
    }
    if (options.salon) {
      const salonId = uuidv7();
      await db.insert(schema.salons).values({
        id: salonId,
        name: `Bessie's ${tag}`,
        slug: `bessies-${tag}`,
        suburb: "Melbourne",
        suburbSlug: "melbourne",
        state: "VIC",
        postcode: "3000",
      });
      await db.insert(schema.salonMembers).values({ salonId, userId: id, role: "owner" });
    }
  });
  return { uuid: id, id: encodeId("user", id), email };
}

const exists = async (uuid: string) =>
  (await withDb((db) => db.select().from(schema.users).where(eq(schema.users.id, uuid)))).length >
  0;

const list = async (who: { email: string }) => {
  const { status, body } = await admin<{ data: Account[] }>(who, "GET", "/play-test-accounts");
  expect(status).toBe(200);
  return body.data;
};

describe("Play test accounts (D-59)", () => {
  it("lists the robot's accounts and leaves out real people", async () => {
    const readonly = await staffMember("readonly");
    const robot = await signedUpWithGoogle({ ip: TEST_LAB });
    // Its session gone: the audit log still has the addresses, over IPv6 this time.
    const older = await signedUpWithGoogle({ ip: "2001:4860:1008::5", noSession: true });
    // A real Gmail sign-up who added their salon, from Telstra, same app.
    const real = await signedUpWithGoogle({ ip: TELSTRA, salon: true });
    // Google's address, but a job seeker's account: the robot never has a mobile.
    const seeker = await signedUpWithGoogle({ ip: TEST_LAB, seeker: true });
    // Google's address, but they added a salon.
    const hiring = await signedUpWithGoogle({ ip: TEST_LAB, salon: true });
    // A real one who hasn't set up yet: Not set up, but from an Australian address.
    const unfinished = await signedUpWithGoogle({ ip: TELSTRA });
    // The robot's address, but signed in on the website.
    const browser = await signedUpWithGoogle({
      ip: TEST_LAB,
      userAgent: "Mozilla/5.0 (Linux; Android 15) Chrome/140.0 Mobile Safari/537.36",
    });

    const rows = await list(readonly);
    const ids = rows.map((row) => row.id);
    expect(ids).toEqual(expect.arrayContaining([robot.id, older.id]));
    for (const person of [real, seeker, hiring, unfinished, browser]) {
      expect(ids).not.toContain(person.id);
    }
    expect(rows.find((row) => row.id === robot.id)).toMatchObject({
      email: robot.email,
      last_sign_in: { ip: TEST_LAB, user_agent: ANDROID, device: "Salon Staff app on Android" },
      addresses: [TEST_LAB],
    });
    expect(rows.find((row) => row.id === older.id)).toMatchObject({
      last_sign_in: { ip: "2001:4860:1008::5", user_agent: null, device: null },
    });
  });

  it("refuses to delete an account that isn't the robot's, and deletes nothing", async () => {
    const owner = await staffMember("owner");
    const robot = await signedUpWithGoogle({ ip: TEST_LAB });
    const real = await signedUpWithGoogle({ ip: TELSTRA, salon: true });

    const refused = await admin<Body>(owner, "DELETE", "/play-test-accounts", {
      ids: [robot.id, real.id],
      reason: "Pre-launch report",
      confirmation: SKIP,
    });
    expect(refused.status).toBe(409);
    expect(refused.body.code).toBe("conflict");
    expect(refused.body.detail).toContain(real.email);
    expect(refused.body.hint).toBeTruthy();
    expect(await exists(robot.uuid)).toBe(true);
    expect(await exists(real.uuid)).toBe(true);

    // Someone it doesn't know, or an ID that isn't a person's.
    for (const id of [encodeId("user", uuidv7()), "nonsense"]) {
      const missing = await admin<Body>(owner, "DELETE", "/play-test-accounts", {
        ids: [robot.id, id],
        reason: "Pre-launch report",
        confirmation: SKIP,
      });
      expect(missing.status).toBe(404);
      expect(missing.body.hint).toBeTruthy();
    }
    expect(await exists(robot.uuid)).toBe(true);
  });

  it("deletes the robot's accounts, each audited with the reason", async () => {
    const owner = await staffMember("owner");
    const support = await staffMember("support");
    const robots = [
      await signedUpWithGoogle({ ip: TEST_LAB }),
      await signedUpWithGoogle({ ip: "66.249.66.1" }),
    ];
    const ids = robots.map((robot) => robot.id);
    const send = (who: { email: string }, body: Body, query = "") =>
      admin<Body>(who, "DELETE", `/play-test-accounts${query}`, body);

    // Support staff can't delete people; nobody can without a passkey.
    expect(
      (await send(support, { ids, reason: "Pre-launch report", confirmation: SKIP })).status,
    ).toBe(403);
    expect((await send(owner, { ids, reason: "Pre-launch report" })).body.code).toBe(
      "confirmation_required",
    );
    // A dry run checks them and deletes nothing.
    const dry = await send(owner, { ids, reason: "Pre-launch report" }, "?dry_run=true");
    expect(dry.status).toBe(200);
    expect(dry.body.deleted).toBe(2);
    for (const robot of robots) expect(await exists(robot.uuid)).toBe(true);

    const deleted = await send(owner, { ids, reason: "Pre-launch report", confirmation: SKIP });
    expect(deleted.status).toBe(200);
    expect(deleted.body).toMatchObject({ deleted: 2 });
    expect((deleted.body.ids as string[]).toSorted()).toEqual(ids.toSorted());
    for (const robot of robots) {
      expect(await exists(robot.uuid)).toBe(false);
      const [audit] = await auditFor(robot.uuid, "user.deleted");
      expect(audit).toMatchObject({
        reason: "Pre-launch report",
        before: { email: robot.email },
        after: { play_test_account: true },
      });
    }
    expect((await list(owner)).map((row) => row.id)).not.toContain(robots[0]?.id);
  });

  it("is confirmed with a passkey for exactly those accounts", async () => {
    const owner = await staffMember("owner");
    const { device } = await register(owner);
    const [one, two] = [
      await signedUpWithGoogle({ ip: TEST_LAB }),
      await signedUpWithGoogle({ ip: TEST_LAB }),
    ];
    if (!one || !two) throw new Error("No accounts");
    const send = (ids: string[], confirmation: unknown) =>
      admin<Body>(owner, "DELETE", "/play-test-accounts", {
        ids,
        reason: "Pre-launch report",
        confirmation,
      });

    // Confirmed for one account, sent for two: refused.
    const forOne = await confirm(
      owner,
      device,
      "user.delete_play_test",
      await confirmationTargets.playTestAccounts([one.id]),
    );
    expect((await send([one.id, two.id], forOne)).body.code).toBe("confirmation_required");
    expect(await exists(one.uuid)).toBe(true);

    const forBoth = await confirm(
      owner,
      device,
      "user.delete_play_test",
      await confirmationTargets.playTestAccounts([two.id, one.id]),
    );
    expect((await send([one.id, two.id], forBoth)).status).toBe(200);
    const [audit] = await auditFor(one.uuid, "user.deleted");
    expect(audit?.confirmedWith).toBeTruthy();
  });
});
