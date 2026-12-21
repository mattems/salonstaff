/** D-29: site-wide switches staff set in the admin portal, starting with the optional ID check. */
import { schema } from "@salonstaff/db";
import { and, eq } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";
import { form, PNG, profileInput } from "./fixtures";
import { APP_ORIGIN, createTestApp, withDb } from "./helpers";
import { admin, SKIP, staffMember } from "./staff";

type Settings = {
  id_check: boolean;
  id_check_method: string;
  free_listings: boolean;
  listing_price_cents: number;
  featured_price_cents: number;
};
type Me = {
  features: {
    idCheck: boolean;
    idCheckMethod: string;
    freeListings: boolean;
    listingPriceCents: number;
    featuredPriceCents: number;
  };
};
// The prices as they start (D-65). Like free listings, they're only changed here as a dry run: other
// files check what a checkout charges.
const prices = { id_check_method: "manual", listing_price_cents: 4900, featured_price_cents: 2900 };
const featurePrices = {
  idCheckMethod: "manual",
  listingPriceCents: 4900,
  featuredPriceCents: 2900,
};

// The switch is one row for the whole site. Only this file changes it, and it's left off, as
// it starts. "Free job listings" (D-32) is only ever tried as a dry run: every test that posts a
// job relies on it being on.
afterAll(async () => {
  const owner = await staffMember("owner");
  await admin(owner, "PATCH", "/settings", {
    id_check: false,
    id_check_method: "manual",
    confirmation: SKIP,
  });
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
    expect(off.body).toEqual({ id_check: false, free_listings: true, ...prices });
    expect(await features()).toEqual({
      me: { idCheck: false, freeListings: true, ...featurePrices },
      site: { idCheck: false, freeListings: true, ...featurePrices },
    });

    const on = await admin<Settings>(owner, "PATCH", "/settings", {
      id_check: true,
      confirmation: SKIP,
    });
    expect(on.status).toBe(200);
    expect(on.body).toEqual({ id_check: true, free_listings: true, ...prices });
    expect((await admin<Settings>(owner, "GET", "/settings")).body).toEqual({
      id_check: true,
      free_listings: true,
      ...prices,
    });
    expect(await features()).toEqual({
      me: { idCheck: true, freeListings: true, ...featurePrices },
      site: { idCheck: true, freeListings: true, ...featurePrices },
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
    expect(audited.map((row) => row.after)).toContainEqual({
      idCheck: true,
      freeListings: true,
      ...featurePrices,
    });

    // A dry run changes nothing; an empty change changes nothing either.
    const dry = await admin<Settings>(owner, "PATCH", "/settings?dry_run=true", {
      id_check: false,
      confirmation: SKIP,
    });
    expect(dry.body).toEqual({ id_check: false, free_listings: true, ...prices });
    expect(
      (await admin<Settings>(owner, "PATCH", "/settings", { confirmation: SKIP })).body,
    ).toEqual({
      id_check: true,
      free_listings: true,
      ...prices,
    });
    const paid = await admin<Settings>(owner, "PATCH", "/settings?dry_run=true", {
      free_listings: false,
      confirmation: SKIP,
    });
    expect(paid.body).toEqual({ id_check: true, free_listings: false, ...prices });
    expect((await features()).site.freeListings).toBe(true);

    await admin(owner, "PATCH", "/settings", { id_check: false, confirmation: SKIP });
    expect((await features()).me).toEqual({ idCheck: false, freeListings: true, ...featurePrices });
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

  it("deployed, takes ID photos only while the ID check is on and done by photos (D-80)", async () => {
    const owner = await staffMember("owner");
    const app = createTestApp();
    const ivy = await app.person("Ivy");
    expect((await ivy.api("PUT", "/v1/me/profile", profileInput())).status).toBe(200);
    const login = await app.call("/v1/auth/dev-login", {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: APP_ORIGIN },
      body: JSON.stringify({ email: ivy.email, role: "seeker" }),
    });
    const { token } = (await login.json()) as { token: string };
    const deployed = async (path: string, body: FormData | string) => {
      const response = await app.call(
        path,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            ...(typeof body === "string" ? { "Content-Type": "application/json" } : {}),
          },
          body,
        },
        { ENVIRONMENT: "production" },
      );
      return { status: response.status, body: (await response.json()) as { detail: string } };
    };
    const photos = () =>
      form({
        front: { bytes: PNG, name: "front.png", type: "image/png" },
        selfie: { bytes: PNG, name: "selfie.png", type: "image/png" },
      });
    const PHOTOS = "/v1/me/checks/identity/photos?dry_run=true";
    const set = (change: Record<string, unknown>) =>
      admin(owner, "PATCH", "/settings", { ...change, confirmation: SKIP });

    try {
      await set({ id_check: false, id_check_method: "manual" });
      expect((await deployed(PHOTOS, photos())).status).toBe(503);

      // On, by photos: the photos are taken, and an app that only knows Vericheck is told why not.
      await set({ id_check: true });
      expect((await deployed(PHOTOS, photos())).status).toBe(201);
      const vericheck = await deployed("/v1/me/checks/identity", "{}");
      expect(vericheck.status).toBe(503);
      expect(vericheck.body.detail).toContain("photos");

      // By Vericheck: no photos.
      await set({ id_check_method: "vericheck" });
      expect((await deployed(PHOTOS, photos())).status).toBe(503);
      expect((await admin<Settings>(owner, "GET", "/settings")).body.id_check_method).toBe(
        "vericheck",
      );
      expect((await set({ id_check_method: "stripe" })).status).toBe(400);
    } finally {
      await set({ id_check: false, id_check_method: "manual" });
    }
  });

  it("lets an owner set the prices, in whole cents from $1 to $1,000 (D-65)", async () => {
    const owner = await staffMember("owner");
    const changed = await admin<Settings>(owner, "PATCH", "/settings?dry_run=true", {
      listing_price_cents: 5900,
      featured_price_cents: 3450,
      confirmation: SKIP,
    });
    expect(changed.status).toBe(200);
    expect(changed.body).toMatchObject({ listing_price_cents: 5900, featured_price_cents: 3450 });
    // A dry run: what checkouts charge is unchanged.
    expect((await admin<Settings>(owner, "GET", "/settings")).body).toMatchObject(prices);

    for (const listing_price_cents of [99, 100_001, 4900.5, -4900, "4900"]) {
      const refused = await admin(owner, "PATCH", "/settings?dry_run=true", {
        listing_price_cents,
        confirmation: SKIP,
      });
      expect(refused.status, String(listing_price_cents)).toBe(400);
    }
    for (const featured_price_cents of [100, 100_000]) {
      const edge = await admin(owner, "PATCH", "/settings?dry_run=true", {
        featured_price_cents,
        confirmation: SKIP,
      });
      expect(edge.status, String(featured_price_cents)).toBe(200);
    }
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
