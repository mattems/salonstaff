import { salonScope } from "@salonstaff/db";
import { decodeId } from "@salonstaff/shared";
import { sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { postJob, salonOwner, uid } from "./fixtures";
import { createTestApp, query, withDb } from "./helpers";

const SECRET = "whsec_test_secret_for_signatures";
const STRIPE = { STRIPE_SECRET_KEY: "sk_test_not_a_real_key", STRIPE_WEBHOOK_SECRET: SECRET };

/** Signs a webhook body the way Stripe does (`t=…,v1=HMAC-SHA256(secret, "t.body")`). */
async function stripeSignature(body: string, secret = SECRET) {
  const t = Math.floor(Date.now() / 1000);
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const mac = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${t}.${body}`));
  const hex = Array.from(new Uint8Array(mac), (b) => b.toString(16).padStart(2, "0")).join("");
  return `t=${t},v1=${hex}`;
}

const event = (type: string, object: Record<string, unknown>) =>
  JSON.stringify({
    id: `evt_${uid()}`,
    object: "event",
    type,
    data: { object },
    api_version: "2025-01-01",
    created: 0,
    livemode: false,
  });

describe("billing", () => {
  it("shows the salon its terms", async () => {
    const app = createTestApp();
    const { owner } = await salonOwner(app);
    const billing = await owner.api<{
      billingOn: boolean;
      entitlement: { via: string };
      freeListings: boolean;
      prices: { singleListingCents: number; featuredCents: number };
    }>("GET", owner.at("/billing"));
    expect(billing.status).toBe(200);
    expect(billing.body).toMatchObject({
      billingOn: true,
      entitlement: { via: "free" },
      freeListings: true,
      prices: { singleListingCents: 4900, featuredCents: 2900 },
    });
    // Off locally, there's no Stripe portal.
    expect((await owner.api("POST", owner.at("/billing/portal"))).status).toBe(404);
  });

  it("only accepts webhooks Stripe signed, and fulfils a checkout once", async () => {
    const off = createTestApp();
    expect((await off.call("/v1/webhooks/stripe", { method: "POST", body: "{}" })).status).toBe(
      404,
    );

    const app = createTestApp({ env: STRIPE });
    const { owner, salon } = await salonOwner(app);
    const salonId = decodeId("salon", salon.id) as string;
    const ref = `cs_test_${uid()}`;
    const payment = await withDb((db) =>
      salonScope(db, salonId).startPayment(
        { kind: "single_listing", amountCents: 4900, provider: "stripe", checkoutRef: ref },
        { type: "system" },
      ),
    );

    const body = event("checkout.session.completed", {
      id: ref,
      object: "checkout.session",
      payment_status: "paid",
      amount_total: 4900,
      currency: "aud",
      metadata: { paymentId: payment.id },
    });
    const forged = await app.call("/v1/webhooks/stripe", {
      method: "POST",
      headers: { "Stripe-Signature": await stripeSignature(body, "whsec_someone_else") },
      body,
    });
    expect(forged.status).toBe(400);

    for (let i = 0; i < 2; i++) {
      const delivered = await app.call("/v1/webhooks/stripe", {
        method: "POST",
        headers: { "Stripe-Signature": await stripeSignature(body) },
        body,
      });
      expect(delivered.status).toBe(200);
    }
    const billing = await owner.api<{ listingCredits: number }>("GET", owner.at("/billing"));
    expect(billing.body.listingCredits).toBe(1);
  });

  it.each([
    ["a smaller amount", { amount_total: 100 }],
    ["another currency", { currency: "usd" }],
    ["no payment", { metadata: {} }],
    ["another payment", { metadata: { paymentId: "00000000-0000-7000-8000-000000000000" } }],
  ])("grants nothing for a checkout that paid %s, and fails it (B-6)", async (_label, change) => {
    const app = createTestApp({ env: STRIPE });
    const { owner, salon } = await salonOwner(app);
    const salonId = decodeId("salon", salon.id) as string;
    const ref = `cs_test_${uid()}`;
    const payment = await withDb((db) =>
      salonScope(db, salonId).startPayment(
        { kind: "single_listing", amountCents: 4900, provider: "stripe", checkoutRef: ref },
        { type: "system" },
      ),
    );
    const body = event("checkout.session.completed", {
      id: ref,
      object: "checkout.session",
      payment_status: "paid",
      amount_total: 4900,
      currency: "aud",
      metadata: { paymentId: payment.id },
      ...change,
    });
    const delivered = await app.call("/v1/webhooks/stripe", {
      method: "POST",
      headers: { "Stripe-Signature": await stripeSignature(body) },
      body,
    });
    expect(delivered.status).toBe(200);
    const billing = await owner.api<{ listingCredits: number }>("GET", owner.at("/billing"));
    expect(billing.body.listingCredits).toBe(0);
    const [row] = await query<{ status: string }>(
      sql`select status from payments where id = ${payment.id}`,
    );
    expect(row?.status).toBe("failed");
  });
});

describe("featuring a job", () => {
  type Job = { id: string; status: string; featured: boolean };

  it("features a live job once paid, and relisting starts it unfeatured", async () => {
    const app = createTestApp();
    const { owner } = await salonOwner(app);
    const draft = await postJob(owner, {}, false);
    const featureDraft = await owner.api("POST", owner.at("/billing/checkout"), {
      kind: "featured",
      jobId: draft.id,
    });
    expect(featureDraft.status).toBe(409);
    expect(
      (await owner.api("POST", owner.at("/billing/checkout"), { kind: "featured" })).status,
    ).toBe(400);

    const job = await postJob(owner);
    // A checkout left open is replaced by the next one, so only one can ever be paid.
    const abandoned = await owner.api<{ url: string }>("POST", owner.at("/billing/checkout"), {
      kind: "featured",
      jobId: job.id,
    });
    const abandonedRef = new URL(abandoned.body.url).searchParams.get("ref") as string;
    const checkout = await owner.api<{ url: string }>("POST", owner.at("/billing/checkout"), {
      kind: "featured",
      jobId: job.id,
    });
    const late = await owner.api<{ status: string }>("POST", `/v1/dev/checkout/${abandonedRef}`, {
      outcome: "paid",
    });
    expect(late.body.status).toBe("failed");
    expect(checkout.status).toBe(200);
    const ref = new URL(checkout.body.url).searchParams.get("ref") as string;
    expect((await owner.api<Job>("GET", owner.at(`/jobs/${job.id}`))).body.featured).toBe(false);
    expect((await owner.api("POST", `/v1/dev/checkout/${ref}`, { outcome: "paid" })).status).toBe(
      200,
    );
    expect((await owner.api<Job>("GET", owner.at(`/jobs/${job.id}`))).body.featured).toBe(true);

    const billing = await owner.api<{
      payments: { kind: string; jobId: string | null; amountCents: number; status: string }[];
    }>("GET", owner.at("/billing"));
    expect(billing.body.payments[0]).toMatchObject({
      kind: "featured",
      jobId: job.id,
      amountCents: 2900,
      status: "paid",
    });
    // Already featured: nothing more to buy.
    const again = await owner.api("POST", owner.at("/billing/checkout"), {
      kind: "featured",
      jobId: job.id,
    });
    expect(again.status).toBe(409);

    // Closed and relisted, it's a new listing: not featured.
    await owner.api("POST", owner.at(`/jobs/${job.id}/close`));
    const relisted = await owner.api<Job>("POST", owner.at(`/jobs/${job.id}/publish`));
    expect(relisted.body).toMatchObject({ status: "published", featured: false });
  });

  it("has no invoice for a mock payment, and keeps a payment to its own salon", async () => {
    const app = createTestApp();
    const a = await salonOwner(app);
    const b = await salonOwner(app);
    const job = await postJob(a.owner);
    const checkout = await a.owner.api<{ url: string }>("POST", a.owner.at("/billing/checkout"), {
      kind: "featured",
      jobId: job.id,
    });
    const ref = new URL(checkout.body.url).searchParams.get("ref") as string;
    await a.owner.api("POST", `/v1/dev/checkout/${ref}`, { outcome: "paid" });
    const billing = await a.owner.api<{
      payments: { id: string; status: string; invoice: boolean }[];
    }>("GET", a.owner.at("/billing"));
    const paid = billing.body.payments[0];
    expect(paid).toMatchObject({ status: "paid", invoice: false });

    const invoice = (owner: typeof a.owner, id = paid?.id) =>
      owner.api("GET", owner.at(`/billing/payments/${id}/invoice`));
    // Stripe makes invoices; a mock checkout has none.
    expect((await invoice(a.owner)).status).toBe(404);
    expect((await invoice(b.owner)).status).toBe(404);
    expect((await invoice(a.owner, "pay_nonsense")).status).toBe(404);
  });

  it("doesn't feature another salon's job", async () => {
    const app = createTestApp();
    const a = await salonOwner(app);
    const b = await salonOwner(app);
    const job = await postJob(a.owner);
    const stolen = await b.owner.api("POST", b.owner.at("/billing/checkout"), {
      kind: "featured",
      jobId: job.id,
    });
    expect(stolen.status).toBe(404);
  });
});
