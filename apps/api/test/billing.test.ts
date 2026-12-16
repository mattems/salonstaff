import { businessScope } from "@salonstaff/db";
import { decodeId } from "@salonstaff/shared";
import { sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import {
  businessOf,
  businessRoute,
  type MySalon,
  postJob,
  type SalonPerson,
  salonInput,
  salonOwner,
  teamMember,
  uid,
} from "./fixtures";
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

type Billing = {
  business: { id: string; name: string };
  billingOn: boolean;
  freeListings: boolean;
  freeUntil: string | null;
  listingCredits: number;
  prices: { singleListingCents: number; featuredCents: number };
  requests: { id: string; kind: string; job: { id: string } }[];
  payments: {
    id: string;
    kind: string;
    jobId: string | null;
    salon: { id: string; name: string } | null;
    amountCents: number;
    status: string;
    invoice: boolean;
  }[];
};
type Job = {
  id: string;
  status: string;
  featured: boolean;
  paidVia: string | null;
  paymentRequests: { id: string; kind: string; requestedBy: { userId: string } | null }[];
};
/** The salon's business's billing (D-76). */
const billingOf = (person: SalonPerson, path = "") =>
  businessRoute(person.salonId, `/billing${path}`);

/** A payment for one of the salon's jobs, started as the checkout route would. */
async function startPayment(salonId: string, ref: string) {
  const salon = decodeId("salon", salonId) as string;
  const business = await businessOf(salonId);
  return withDb((db) =>
    businessScope(db, business).startPayment(
      {
        salonId: salon,
        kind: "single_listing",
        amountCents: 4900,
        provider: "stripe",
        checkoutRef: ref,
      },
      { type: "system" },
    ),
  );
}

/** Pays a mock checkout from its URL, as the local checkout page would. */
async function payMock(person: SalonPerson, url: string, outcome = "paid") {
  const ref = new URL(url).searchParams.get("ref") as string;
  return person.api<{ status: string }>("POST", `/v1/dev/checkout/${ref}`, { outcome });
}

describe("billing (D-76)", () => {
  it("shows the business its terms", async () => {
    const app = createTestApp();
    const { owner } = await salonOwner(app);
    const billing = await owner.api<Billing>("GET", await billingOf(owner));
    expect(billing.status).toBe(200);
    expect(billing.body).toMatchObject({
      business: { id: expect.stringMatching(/^biz_/) },
      billingOn: true,
      freeListings: true,
      listingCredits: 0,
      prices: { singleListingCents: 4900, featuredCents: 2900 },
      requests: [],
      payments: [],
    });
    // Off locally, there's no Stripe portal.
    expect((await owner.api("POST", await billingOf(owner, "/portal"))).status).toBe(404);
  });

  it("is for owners and managers who can pay", async () => {
    const app = createTestApp();
    const { owner } = await salonOwner(app);
    const manager = await teamMember(app, owner);
    const payer = await teamMember(app, owner, { canPay: true });
    expect((await manager.api("GET", await billingOf(manager))).status).toBe(403);
    expect((await payer.api("GET", await billingOf(payer))).status).toBe(200);
    expect((await manager.api<MySalon>("GET", manager.at())).body.canPay).toBe(false);
    expect((await payer.api<MySalon>("GET", payer.at())).body.canPay).toBe(true);
    // The portal (the saved card, invoices) is the owners'.
    expect((await payer.api("POST", await billingOf(payer, "/portal"))).status).toBe(403);
    // Someone on no team has no billing.
    const stranger = await app.person("Stranger", { kind: "salon" });
    expect((await stranger.api("GET", await billingOf(owner))).status).toBe(404);
  });

  it("only accepts webhooks Stripe signed, and fulfils a checkout once", async () => {
    const off = createTestApp();
    expect((await off.call("/v1/webhooks/stripe", { method: "POST", body: "{}" })).status).toBe(
      404,
    );

    const app = createTestApp({ env: STRIPE });
    const { owner, salon } = await salonOwner(app);
    const ref = `cs_test_${uid()}`;
    const payment = await startPayment(salon.id, ref);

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
    // A listing paid for with no job to publish is kept for the business.
    const billing = await owner.api<Billing>("GET", await billingOf(owner));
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
    const ref = `cs_test_${uid()}`;
    const payment = await startPayment(salon.id, ref);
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
    const billing = await owner.api<Billing>("GET", await billingOf(owner));
    expect(billing.body.listingCredits).toBe(0);
    const [row] = await query<{ status: string }>(
      sql`select status from payments where id = ${payment.id}`,
    );
    expect(row?.status).toBe("failed");
  });

  it("shares one business's listings and free period across its salons", async () => {
    const app = createTestApp({ env: { FREE_LISTINGS: "off" } });
    const { owner, salon } = await salonOwner(app);
    const second = await owner.api<MySalon>("POST", "/v1/employer/salons", salonInput());
    expect(second.status).toBe(201);
    await query(
      sql`update businesses set listing_credits = 1 where id = ${await businessOf(salon.id)}`,
    );
    const there = await owner.api<Job>("POST", `/v1/employer/salons/${second.body.id}/jobs`, {
      title: `Stylist ${uid()}`,
      role: "stylist",
      employmentType: "full_time",
      suburb: "Surry Hills",
      state: "NSW",
      postcode: "2010",
      description: "A friendly salon looking for a stylist who loves colour and cutting.",
      publish: true,
    });
    expect(there.status).toBe(201);
    expect(there.body.paidVia).toBe("credit");
    // The one listing is used: the first salon has none left either.
    const first = await owner.api<MySalon>("GET", owner.at());
    expect(first.body).toMatchObject({
      listingCredits: 0,
      entitlement: { ok: false, reason: "needs_listing" },
    });
  });
});

describe("paying for a job (D-76)", () => {
  it("pays and publishes a draft in one go, and settles nothing twice", async () => {
    const app = createTestApp({ env: { FREE_LISTINGS: "off" } });
    const { owner } = await salonOwner(app);
    const draft = await postJob(owner, {}, false);
    const checkout = await owner.api<{ url: string }>(
      "POST",
      owner.at(`/jobs/${draft.id}/checkout`),
      { kind: "single_listing" },
    );
    expect(checkout.status).toBe(200);
    const url = new URL(checkout.body.url);
    expect(url.pathname).toBe("/dev/mock-checkout");
    expect(url.searchParams.get("back")).toBe(`/employer/${owner.salonId}/jobs/${draft.id}`);
    expect((await payMock(owner, checkout.body.url)).status).toBe(200);

    const job = await owner.api<Job>("GET", owner.at(`/jobs/${draft.id}`));
    expect(job.body).toMatchObject({ status: "published", paidVia: "credit" });
    const billing = await owner.api<Billing>("GET", await billingOf(owner));
    // Bought and used at once: none left over.
    expect(billing.body.listingCredits).toBe(0);
    expect(billing.body.payments[0]).toMatchObject({
      kind: "single_listing",
      jobId: draft.id,
      salon: { id: owner.salonId },
      status: "paid",
    });
    // It's live now: nothing to pay for.
    const again = await owner.api("POST", owner.at(`/jobs/${draft.id}/checkout`), {
      kind: "single_listing",
    });
    expect(again.status).toBe(409);
  });

  it("has nothing to pay for while listings are free", async () => {
    const app = createTestApp();
    const { owner } = await salonOwner(app);
    const draft = await postJob(owner, {}, false);
    const paid = await owner.api<{ hint: string }>("POST", owner.at(`/jobs/${draft.id}/checkout`), {
      kind: "single_listing",
    });
    expect(paid.status).toBe(409);
    expect(paid.body.hint).toContain("/publish");
  });

  it("lets a manager ask an owner to pay, who pays and so publishes it", async () => {
    const app = createTestApp({ env: { FREE_LISTINGS: "off" } });
    const { owner } = await salonOwner(app);
    const manager = await teamMember(app, owner);
    const draft = await postJob(manager, {}, false);

    // They can't pay.
    const refused = await manager.api("POST", manager.at(`/jobs/${draft.id}/checkout`), {
      kind: "single_listing",
    });
    expect(refused.status).toBe(403);

    const asked = await manager.api<{ id: string; kind: string }>(
      "POST",
      manager.at(`/jobs/${draft.id}/payment-requests`),
      { kind: "single_listing" },
    );
    expect(asked.status).toBe(201);
    expect(asked.body.id).toMatch(/^prq_/);
    // One request waits per job.
    const twice = await manager.api("POST", manager.at(`/jobs/${draft.id}/payment-requests`), {
      kind: "single_listing",
    });
    expect(twice.status).toBe(409);
    // The owner was told, with a link to the job.
    const told = app.sent.find((m) => m.to === owner.email && m.text.includes(draft.id));
    expect(told).toBeDefined();

    const waiting = await owner.api<Billing>("GET", await billingOf(owner));
    expect(waiting.body.requests.map((r) => r.id)).toEqual([asked.body.id]);
    expect(
      (await owner.api<Job>("GET", owner.at(`/jobs/${draft.id}`))).body.paymentRequests,
    ).toHaveLength(1);

    const checkout = await owner.api<{ url: string }>(
      "POST",
      owner.at(`/jobs/${draft.id}/checkout`),
      { kind: "single_listing" },
    );
    await payMock(owner, checkout.body.url);
    const job = await manager.api<Job>("GET", manager.at(`/jobs/${draft.id}`));
    expect(job.body).toMatchObject({ status: "published", paymentRequests: [] });
    expect((await owner.api<Billing>("GET", await billingOf(owner))).body.requests).toEqual([]);
    // The manager was told it's paid for.
    expect(app.sent.some((m) => m.to === manager.email && m.text.includes(draft.id))).toBe(true);
  });

  it("lets a manager with Can pay pay, and someone who can pay can't ask", async () => {
    const app = createTestApp({ env: { FREE_LISTINGS: "off" } });
    const { owner } = await salonOwner(app);
    const payer = await teamMember(app, owner, { canPay: true });
    const draft = await postJob(payer, {}, false);
    const asked = await payer.api("POST", payer.at(`/jobs/${draft.id}/payment-requests`), {
      kind: "single_listing",
    });
    expect(asked.status).toBe(409);
    const checkout = await payer.api<{ url: string }>(
      "POST",
      payer.at(`/jobs/${draft.id}/checkout`),
      { kind: "single_listing" },
    );
    expect(checkout.status).toBe(200);
    await payMock(payer, checkout.body.url);
    expect((await payer.api<Job>("GET", payer.at(`/jobs/${draft.id}`))).body.status).toBe(
      "published",
    );
  });

  it("withdraws and declines requests, each by the right person", async () => {
    const app = createTestApp({ env: { FREE_LISTINGS: "off" } });
    const { owner } = await salonOwner(app);
    const manager = await teamMember(app, owner);
    const other = await teamMember(app, owner);
    const ask = async () => {
      const draft = await postJob(manager, {}, false);
      const asked = await manager.api<{ id: string }>(
        "POST",
        manager.at(`/jobs/${draft.id}/payment-requests`),
        { kind: "single_listing" },
      );
      expect(asked.status).toBe(201);
      return { job: draft, request: asked.body.id };
    };

    const first = await ask();
    // Only the person who asked withdraws it.
    expect(
      (await other.api("DELETE", `/v1/employer/payment-requests/${first.request}`)).status,
    ).toBe(403);
    expect(
      (await manager.api("DELETE", `/v1/employer/payment-requests/${first.request}`)).status,
    ).toBe(200);
    expect((await owner.api<Billing>("GET", await billingOf(owner))).body.requests).toEqual([]);

    const second = await ask();
    // A manager who can't pay can't decline it.
    expect(
      (
        await other.api("POST", `/v1/employer/payment-requests/${second.request}/decline`, {
          note: null,
        })
      ).status,
    ).toBe(403);
    const declined = await owner.api(
      "POST",
      `/v1/employer/payment-requests/${second.request}/decline`,
      { note: "Not this one" },
    );
    expect(declined.status).toBe(200);
    expect(app.sent.some((m) => m.to === manager.email && m.text.includes("Not this one"))).toBe(
      true,
    );
    const job = await manager.api<Job>("GET", manager.at(`/jobs/${second.job.id}`));
    expect(job.body).toMatchObject({ status: "draft", paymentRequests: [] });
  });

  it("settles a request when the job goes live another way", async () => {
    const app = createTestApp({ env: { FREE_LISTINGS: "off" } });
    const { owner, salon } = await salonOwner(app);
    const manager = await teamMember(app, owner);
    const draft = await postJob(manager, {}, false);
    await manager.api("POST", manager.at(`/jobs/${draft.id}/payment-requests`), {
      kind: "single_listing",
    });
    // Staff gave the business a free period.
    await query(
      sql`update businesses set free_until = now() + interval '1 day' where id = ${await businessOf(salon.id)}`,
    );
    expect((await manager.api("POST", manager.at(`/jobs/${draft.id}/publish`))).status).toBe(200);
    expect((await owner.api<Billing>("GET", await billingOf(owner))).body.requests).toEqual([]);
  });
});

describe("featuring a job", () => {
  it("features a live job once paid, and relisting starts it unfeatured", async () => {
    const app = createTestApp();
    const { owner } = await salonOwner(app);
    const draft = await postJob(owner, {}, false);
    const featureDraft = await owner.api("POST", owner.at(`/jobs/${draft.id}/checkout`), {
      kind: "featured",
    });
    expect(featureDraft.status).toBe(409);
    expect((await owner.api("POST", owner.at(`/jobs/${draft.id}/checkout`), {})).status).toBe(400);

    const job = await postJob(owner);
    // A checkout left open is replaced by the next one, so only one can ever be paid.
    const abandoned = await owner.api<{ url: string }>(
      "POST",
      owner.at(`/jobs/${job.id}/checkout`),
      { kind: "featured" },
    );
    const checkout = await owner.api<{ url: string }>(
      "POST",
      owner.at(`/jobs/${job.id}/checkout`),
      { kind: "featured" },
    );
    const late = await payMock(owner, abandoned.body.url);
    expect(late.body.status).toBe("failed");
    expect(checkout.status).toBe(200);
    expect((await owner.api<Job>("GET", owner.at(`/jobs/${job.id}`))).body.featured).toBe(false);
    expect((await payMock(owner, checkout.body.url)).status).toBe(200);
    expect((await owner.api<Job>("GET", owner.at(`/jobs/${job.id}`))).body.featured).toBe(true);

    const billing = await owner.api<Billing>("GET", await billingOf(owner));
    expect(billing.body.payments[0]).toMatchObject({
      kind: "featured",
      jobId: job.id,
      amountCents: 2900,
      status: "paid",
    });
    // Already featured: nothing more to buy.
    const again = await owner.api("POST", owner.at(`/jobs/${job.id}/checkout`), {
      kind: "featured",
    });
    expect(again.status).toBe(409);

    // Closed and relisted, it's a new listing: not featured.
    await owner.api("POST", owner.at(`/jobs/${job.id}/close`));
    const relisted = await owner.api<Job>("POST", owner.at(`/jobs/${job.id}/publish`));
    expect(relisted.body).toMatchObject({ status: "published", featured: false });
  });

  it("has no invoice for a mock payment, and keeps a payment to its own business", async () => {
    const app = createTestApp();
    const a = await salonOwner(app);
    const b = await salonOwner(app);
    const job = await postJob(a.owner);
    const checkout = await a.owner.api<{ url: string }>(
      "POST",
      a.owner.at(`/jobs/${job.id}/checkout`),
      { kind: "featured" },
    );
    await payMock(a.owner, checkout.body.url);
    const billing = await a.owner.api<Billing>("GET", await billingOf(a.owner));
    const paid = billing.body.payments[0];
    expect(paid).toMatchObject({ status: "paid", invoice: false });

    const invoice = async (owner: SalonPerson, id = paid?.id) =>
      owner.api("GET", await billingOf(owner, `/payments/${id}/invoice`));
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
    const stolen = await b.owner.api("POST", b.owner.at(`/jobs/${job.id}/checkout`), {
      kind: "featured",
    });
    expect(stolen.status).toBe(404);
    const elsewhere = await b.owner.api("POST", a.owner.at(`/jobs/${job.id}/checkout`), {
      kind: "featured",
    });
    expect(elsewhere.status).toBe(404);
  });
});
