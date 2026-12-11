/** D-29: site-wide switches staff set in the admin portal, starting with the optional ID check. */
import { schema } from "@salonstaff/db";
import { and, eq } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";
import { profileInput } from "./fixtures";
import { APP_ORIGIN, createTestApp, withDb } from "./helpers";
import { admin, SKIP, staffMember } from "./staff";

type Settings = { id_check: boolean; free_listings: boolean };
type Me = { features: { idCheck: boolean; freeListings: boolean } };

// The switch is one row for the whole site. Only this file changes it, and it's left off, as
// it starts. "Free job listings" (D-32) is only ever tried as a dry run: every test that posts a
// job relies on it being on.
afterAll(async () => {
  const owner = await staffMember("owner");
  await admin(owner, "PATCH", "/settings", { id_check: false, confirmation: SKIP });
});

describe("site settings", () => {
  it("lets an owner turn the ID check on and off, audited, and everyone sees it", async () => {
    const app = createTestApp();
    const owner = await staffMember("owner");
    const sam = await app.person("Sam");
    const features = async () => ({
      me: (await sam.api<Me>("GET", "/v1/me")).body.features,
      site: (await sam.api<Me["features"]>("GET", "/v1/site/features")).body,
    });

    const off = await admin<Settings>(owner, "PATCH", "/settings", {
      id_check: false,
      confirmation: SKIP,
    });
    expect(off.body).toEqual({ id_check: false, free_listings: true });
    expect(await features()).toEqual({
      me: { idCheck: false, freeListings: true },
      site: { idCheck: false, freeListings: true },
    });

    const on = await admin<Settings>(owner, "PATCH", "/settings", {
      id_check: true,
      confirmation: SKIP,
    });
    expect(on.status).toBe(200);
    expect(on.body).toEqual({ id_check: true, free_listings: true });
    expect((await admin<Settings>(owner, "GET", "/settings")).body).toEqual({
      id_check: true,
      free_listings: true,
    });
    expect(await features()).toEqual({
      me: { idCheck: true, freeListings: true },
      site: { idCheck: true, freeListings: true },
    });

    const audited = await withDb((db) =>
      db
        .select()
        .from(schema.auditLog)
        .where(
          and(
            eq(schema.auditLog.actorId, owner.id),
            eq(schema.auditLog.action, "settings.changed"),
          ),
        ),
    );
    expect(audited.map((row) => row.after)).toContainEqual({ idCheck: true, freeListings: true });

    // A dry run changes nothing; an empty change changes nothing either.
    const dry = await admin<Settings>(owner, "PATCH", "/settings?dry_run=true", {
      id_check: false,
      confirmation: SKIP,
    });
    expect(dry.body).toEqual({ id_check: false, free_listings: true });
    expect(
      (await admin<Settings>(owner, "PATCH", "/settings", { confirmation: SKIP })).body,
    ).toEqual({
      id_check: true,
      free_listings: true,
    });
    const paid = await admin<Settings>(owner, "PATCH", "/settings?dry_run=true", {
      free_listings: false,
      confirmation: SKIP,
    });
    expect(paid.body).toEqual({ id_check: true, free_listings: false });
    expect((await features()).site.freeListings).toBe(true);

    await admin(owner, "PATCH", "/settings", { id_check: false, confirmation: SKIP });
    expect((await features()).me).toEqual({ idCheck: false, freeListings: true });
  });

  it("refuses to start an ID check deployed while it's off, but not locally", async () => {
    const owner = await staffMember("owner");
    await admin(owner, "PATCH", "/settings", { id_check: false, confirmation: SKIP });
    const app = createTestApp();
    const mo = await app.person("Mo");
    expect((await mo.api("PUT", "/v1/me/profile", profileInput())).status).toBe(200);

    // Deployed, as the app asks: with a bearer token (the dev login gives one, locally).
    const login = await app.call("/v1/auth/dev-login", {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: APP_ORIGIN },
      body: JSON.stringify({ email: mo.email, role: "seeker" }),
    });
    const { token } = (await login.json()) as { token: string };
    const deployed = await app.call(
      "/v1/me/checks/identity",
      {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: "{}",
      },
      { ENVIRONMENT: "production" },
    );
    expect(deployed.status).toBe(503);
    expect(((await deployed.json()) as { code: string }).code).toBe("not_configured");

    // Locally the mock page still stands in, for development and the other tests.
    const local = await mo.api<{ url: string }>("POST", "/v1/me/checks/identity", {});
    expect(local.status).toBe(200);
    expect(local.body.url).toContain("/dev/mock-identity");
  });

  it("is for owners only", async () => {
    const support = await staffMember("support");
    const readonly = await staffMember("readonly");
    expect((await admin(support, "GET", "/settings")).status).toBe(403);
    expect(
      (await admin(support, "PATCH", "/settings", { id_check: true, confirmation: SKIP })).status,
    ).toBe(403);
    expect((await admin(readonly, "GET", "/settings")).status).toBe(403);
  });
});
