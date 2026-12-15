import { salonsFor } from "@salonstaff/db";
import { decodeId, encodeId } from "@salonstaff/shared";
import { describe, expect, it } from "vitest";
import {
  APPLY,
  type MySalon,
  postJob,
  randomAbn,
  readySeeker,
  salonOwner,
  testSuburb,
  uid,
} from "./fixtures";
import { createTestApp, withDb } from "./helpers";
import { admin, auditFor, SKIP, staffMember } from "./staff";

/** D-62: checking that someone runs a salon, and a directory of salons on Salon Staff only. */

type AdminSalon = {
  id: string;
  name: string;
  status: string;
  checked_at: string | null;
  checked_by: string | null;
};
type Page<T> = { data: T[] };

const toCheck = async (who: { email: string }, name: string) =>
  (
    await admin<Page<AdminSalon>>(who, "GET", `/salons?to_check=true&q=${encodeURIComponent(name)}`)
  ).body.data.map((s) => s.name);

describe("salons to check (D-62)", () => {
  it("puts a new salon in the queue once it posts a job, until staff check it with a passkey", async () => {
    const app = createTestApp();
    const support = await staffMember("support");
    const { owner, salon } = await salonOwner(app);
    expect(salon.checked).toBe(false);
    expect(await toCheck(support, salon.name)).toEqual([]);

    // Its job goes live at once; it waits for a check.
    const job = await postJob(owner);
    expect((await app.call(`/v1/jobs/by-path?path=${job.path}`)).status).toBe(200);
    expect(await toCheck(support, salon.name)).toEqual([salon.name]);

    const path = `/salons/${salon.id}/check`;
    const unconfirmed = await admin<{ code: string }>(support, "POST", path, { checked: true });
    expect(unconfirmed.body.code).toBe("confirmation_required");
    const dry = await admin<AdminSalon>(support, "POST", `${path}?dry_run=true`, {
      checked: true,
      confirmation: SKIP,
    });
    expect(dry.body.checked_at).not.toBeNull();
    expect(await toCheck(support, salon.name)).toEqual([salon.name]);

    const checked = await admin<AdminSalon>(support, "POST", path, {
      checked: true,
      confirmation: SKIP,
    });
    expect(checked.status).toBe(200);
    expect(checked.body.checked_at).not.toBeNull();
    expect(checked.body.checked_by).toMatch(/^stf_/);
    expect(await toCheck(support, salon.name)).toEqual([]);
    expect((await owner.api<MySalon>("GET", owner.at())).body.checked).toBe(true);
    const page = await app.call(`/v1/salons/by-path?path=${salon.path}`);
    expect(((await page.json()) as { salon: { verified: boolean } }).salon.verified).toBe(true);

    // Taken away, it's back to unchecked.
    const unchecked = await admin<AdminSalon>(support, "POST", path, {
      checked: false,
      confirmation: SKIP,
    });
    expect(unchecked.body.checked_at).toBeNull();
    expect((await owner.api<MySalon>("GET", owner.at())).body.checked).toBe(false);
    const salonUuid = decodeId("salon", salon.id) as string;
    expect(await auditFor(salonUuid, "salon.checked")).toHaveLength(1);
    expect(await auditFor(salonUuid, "salon.unchecked")).toHaveLength(1);
  });

  it("won't check a listing nobody runs", async () => {
    const support = await staffMember("support");
    const listing = await withDb((db) =>
      salonsFor(db).addListing(
        { name: `Unrun ${uid()}`, suburb: testSuburb(), state: "VIC", postcode: "3000" },
        { type: "system" },
      ),
    );
    const refused = await admin(support, "POST", `/salons/${encodeId("salon", listing.id)}/check`, {
      checked: true,
      confirmation: SKIP,
    });
    expect(refused.status).toBe(409);
  });

  it("tells whoever applied when staff suspend the salon", async () => {
    const app = createTestApp();
    const support = await staffMember("support");
    const { owner, salon } = await salonOwner(app);
    const job = await postJob(owner);
    const seeker = await readySeeker(app, "Applicant");
    expect((await seeker.api("POST", `/v1/jobs/${job.id}/apply`, APPLY)).status).toBe(201);

    const suspended = await admin<AdminSalon>(support, "POST", `/salons/${salon.id}/status`, {
      status: "suspended",
      reason: "Not a real salon",
      confirmation: SKIP,
    });
    expect(suspended.body.status).toBe("suspended");
    const told = admin.sent.filter((m) => m.to === seeker.email);
    expect(told.map((m) => m.subject)).toEqual([`${job.title} has been taken down`]);
    // The salon's own reason isn't passed on.
    expect(told[0]?.text).not.toContain("Not a real salon");
  });
});

describe("a directory of salons on Salon Staff (D-62)", () => {
  it("gives an unclaimed listing no page or search entry, but finds it when adding a salon", async () => {
    const app = createTestApp();
    const name = `Hidden Listing ${uid()}`;
    const listing = await withDb((db) =>
      salonsFor(db).addListing(
        { name, suburb: testSuburb(), state: "VIC", postcode: "3065", abn: randomAbn() },
        { type: "system" },
      ),
    );
    const path = `/salons/victoria/${listing.suburbSlug}/${listing.slug}`;
    expect((await app.call(`/v1/salons/by-path?path=${path}`)).status).toBe(404);
    const search = await app.call(`/v1/salons?q=${encodeURIComponent(name)}`);
    expect(JSON.stringify(await search.json())).not.toContain(name);

    const adding = await app.person("Adder", { kind: "salon" });
    const matches = await adding.api<{
      items: { id: string; claimed: boolean; listed: boolean }[];
    }>("GET", `/v1/salons/matches?name=${encodeURIComponent(name)}&postcode=3065`);
    expect(matches.body.items).toContainEqual(
      expect.objectContaining({ id: encodeId("salon", listing.id), claimed: false, listed: false }),
    );
    const options = await adding.api<{ salon: { name: string } }>(
      "GET",
      `/v1/salons/${encodeId("salon", listing.id)}/claim-options`,
    );
    expect(options.body.salon.name).toBe(name);
  });
});
