import { createRoute, z } from "@hono/zod-openapi";
import { billing, isLive, type PaymentKind } from "@salonstaff/db";
import { ApiError, BRAND, encodeId, PRICING, randomBase62 } from "@salonstaff/shared";
import type { Context } from "hono";
import type { AppEnv } from "../env";
import { isLocal } from "../lib/auth-config";
import { appUrl } from "../lib/notify";
import { problemResponse } from "../lib/openapi";
import { createRouter } from "../lib/router";
import {
  EntitlementSchema,
  errors,
  json,
  jsonBody,
  SalonParams,
  UrlResponse,
} from "../lib/schemas";
import { idFrom, requireSalon } from "../lib/session";
import {
  billingOn,
  billingPortalUrl,
  createCheckout,
  createCustomer,
  expireCheckout,
  type StripeEvent,
  verifiedEvent,
} from "../lib/stripe";
import { entitlementJson, freeListingsOf } from "../lib/views";

/**
 * Buying listings and featuring jobs (D-32; Stripe, or a mock checkout locally), and Stripe's
 * webhooks.
 */
export const billingRoutes = createRouter();

const TAGS = ["Billing"];

const BillingSchema = z
  .object({
    billingOn: z.boolean().openapi({ description: "Real payments are switched on here." }),
    entitlement: EntitlementSchema,
    freeListings: z
      .boolean()
      .openapi({ description: "Every salon publishes jobs free right now." }),
    freeUntil: z
      .string()
      .nullable()
      .openapi({ description: "The end of a free period we gave your salon." }),
    listingCredits: z.number().int(),
    prices: z.object({
      singleListingCents: z.number().int(),
      featuredCents: z
        .number()
        .int()
        .openapi({ description: "Featuring a live job for the rest of its listing." }),
      listingDays: z.number().int(),
    }),
    payments: z.array(
      z.object({
        id: z.string(),
        // salon_plan and founding_plan: Salon Plan payments from before D-32.
        kind: z.enum(["single_listing", "featured", "salon_plan", "founding_plan"]),
        jobId: z
          .string()
          .nullable()
          .openapi({ description: "The job a `featured` payment features." }),
        amountCents: z.number().int(),
        status: z.enum(["pending", "paid", "failed"]),
        createdAt: z.string(),
      }),
    ),
  })
  .openapi("Billing");

const mockAllowed = (c: Context<AppEnv>) => isLocal(c.env) && !billingOn(c.env);

const billingOff = () =>
  new ApiError("billing_off", {
    detail: "Payments aren't switched on yet",
    hint: `Contact ${BRAND.supportEmail} to buy listings or feature a job.`,
  });

billingRoutes.openapi(
  createRoute({
    method: "get",
    path: "/v1/employer/salons/{salonId}/billing",
    summary: "Your salon's billing",
    description:
      "Owners only. Whether you can publish now and how (free for everyone, a free period we gave you, or credits), your prices and recent payments.",
    tags: TAGS,
    request: { params: SalonParams },
    responses: {
      200: json(BillingSchema, "Billing"),
      401: errors[401],
      403: problemResponse("Managers can't see billing"),
      404: problemResponse("Not one of your salons"),
    },
  }),
  async (c) => {
    const { salon, scope } = await requireSalon(c, c.req.valid("param").salonId, "owner");
    const payments = await scope.payments(10);
    const freeListings = await freeListingsOf(c);
    return c.json(
      {
        billingOn: billingOn(c.env) || mockAllowed(c),
        entitlement: entitlementJson(salon, freeListings),
        freeListings,
        freeUntil: salon.freeUntil?.toISOString() ?? null,
        listingCredits: salon.listingCredits,
        prices: {
          singleListingCents: PRICING.singleListingCents,
          featuredCents: PRICING.featuredCents,
          listingDays: PRICING.listingDurationDays,
        },
        payments: payments.map((p) => ({
          id: encodeId("payment", p.id),
          kind: p.kind,
          jobId: p.jobId ? encodeId("job", p.jobId) : null,
          amountCents: p.amountCents,
          status: p.status,
          createdAt: p.createdAt.toISOString(),
        })),
      },
      200,
    );
  },
);

const CheckoutBody = z
  .object({
    kind: z.enum(["single_listing", "featured"]),
    jobId: z.string().optional().openapi({
      description: "With `featured`: the live job to feature.",
      example: "job_01k6q2x8h4f7tbn3m9vz5cdr0e",
    }),
  })
  .openapi("Checkout");

billingRoutes.openapi(
  createRoute({
    method: "post",
    path: "/v1/employer/salons/{salonId}/billing/checkout",
    summary: "Buy a listing or feature a job",
    description: `Owners only. Returns a checkout \`url\` (Stripe Checkout; locally a mock page). A listing ($${PRICING.singleListingCents / 100}, GST included) adds one credit that publishes a job for ${PRICING.listingDurationDays} days. Featured ($${PRICING.featuredCents / 100}, GST included, \`jobId\` needed) shows a live job first for the rest of its listing; relisting it starts it unfeatured. What you bought arrives once the payment is confirmed.`,
    tags: TAGS,
    request: { params: SalonParams, ...jsonBody(CheckoutBody) },
    responses: {
      200: json(UrlResponse, "Where to pay"),
      400: errors[400],
      401: errors[401],
      403: problemResponse("Only owners buy listings"),
      404: problemResponse("Not one of your salons or jobs, or billing is off"),
      409: problemResponse("The job isn't live, or is already featured"),
    },
  }),
  async (c) => {
    const { salonId } = c.req.valid("param");
    const { salon, scope, actor } = await requireSalon(c, salonId, "owner");
    const { kind, jobId } = c.req.valid("json");
    if (!billingOn(c.env) && !mockAllowed(c)) throw billingOff();
    let job: Awaited<ReturnType<typeof scope.job>> | null = null;
    if (kind === "featured") {
      if (!jobId) {
        throw new ApiError("validation_failed", {
          detail: "Featuring needs the job",
          hint: "Send `jobId`, a live job's `id` from GET /v1/employer/salons/{salonId}/jobs.",
        });
      }
      const hint =
        "List the salon's jobs with GET /v1/employer/salons/{salonId}/jobs and use an `id` from there.";
      job = await scope.job(idFrom("job", jobId, "job at your salon", hint));
      if (!isLive(job)) {
        throw new ApiError("conflict", {
          detail: "Only a live job can be featured",
          hint: "Publish the job first with POST /v1/employer/salons/{salonId}/jobs/{id}/publish.",
        });
      }
      if (job.featured) {
        throw new ApiError("conflict", {
          detail: "That job is already featured",
          hint: "It stays featured until its listing ends.",
        });
      }
    }
    const paymentKind: PaymentKind = kind;
    const amountCents = kind === "featured" ? PRICING.featuredCents : PRICING.singleListingCents;
    const back = appUrl(c, `/employer/${salonId}/billing`);
    if (c.get("dryRun")) return c.json({ url: back }, 200);

    if (!billingOn(c.env)) {
      // As with Stripe below: one open checkout to feature a job at a time.
      if (job) {
        for (const open of await scope.openFeaturedCheckouts(job.id)) {
          await scope.endCheckout(open.id, actor);
        }
      }
      const ref = `mock_${randomBase62(12)}`;
      await scope.startPayment(
        {
          kind: paymentKind,
          amountCents,
          provider: "mock",
          checkoutRef: ref,
          ...(job ? { jobId: job.id } : {}),
        },
        actor,
      );
      return c.json({ url: appUrl(c, `/dev/mock-checkout?ref=${ref}&salon=${salonId}`) }, 200);
    }

    let customerId = salon.stripeCustomerId;
    if (!customerId) {
      customerId = await createCustomer(c.env, {
        name: salon.name,
        salonId: salon.id,
        abn: salon.abn,
      });
      await scope.setStripeCustomer(customerId, actor);
    }
    // One open checkout to feature a job at a time: two finished side by side would charge twice.
    if (job) {
      for (const open of await scope.openFeaturedCheckouts(job.id)) {
        // Closed at Stripe first. One Stripe won't close has been paid and is waiting for its
        // webhook: voiding it here would take the money and grant nothing.
        if (open.checkoutRef && !(await expireCheckout(c.env, open.checkoutRef))) {
          throw new ApiError("conflict", {
            detail: "A payment to feature this job is still being confirmed",
            hint: "Wait a minute and check the job before trying again.",
          });
        }
        await scope.endCheckout(open.id, actor);
      }
    }
    const payment = await scope.startPayment(
      { kind: paymentKind, amountCents, provider: "stripe", ...(job ? { jobId: job.id } : {}) },
      actor,
    );
    const session = await createCheckout(c.env, {
      customerId,
      amountCents,
      productName: job
        ? `${BRAND.name} featured job: ${job.title}`
        : `${BRAND.name} job listing (${PRICING.listingDurationDays} days)`,
      metadata: { paymentId: payment.id, salonId: salon.id, kind: paymentKind },
      successUrl: `${back}?status=success`,
      cancelUrl: `${back}?status=cancelled`,
    });
    await scope.setCheckoutRef(payment.id, session.id);
    return c.json({ url: session.url }, 200);
  },
);

billingRoutes.openapi(
  createRoute({
    method: "post",
    path: "/v1/employer/salons/{salonId}/billing/portal",
    summary: "Your invoices",
    description: "Owners only. Returns a Stripe billing portal `url`: invoices and receipts.",
    tags: TAGS,
    request: { params: SalonParams },
    responses: {
      200: json(UrlResponse, "The billing portal"),
      401: errors[401],
      403: problemResponse("Only owners buy listings"),
      404: problemResponse("Not one of your salons, or billing is off"),
      409: problemResponse("Nothing bought yet"),
    },
  }),
  async (c) => {
    const { salon } = await requireSalon(c, c.req.valid("param").salonId, "owner");
    if (!billingOn(c.env)) throw billingOff();
    if (!salon.stripeCustomerId) {
      throw new ApiError("conflict", {
        detail: "There's nothing to manage yet",
        hint: "Buy a listing with POST /v1/employer/salons/{salonId}/billing/checkout first.",
      });
    }
    if (c.get("dryRun"))
      return c.json({ url: appUrl(c, `/employer/${c.req.valid("param").salonId}/billing`) }, 200);
    const url = await billingPortalUrl(
      c.env,
      salon.stripeCustomerId,
      appUrl(c, `/employer/${c.req.valid("param").salonId}/billing`),
    );
    return c.json({ url }, 200);
  },
);

// ---------------------------------------------------------------------------
// Stripe webhooks
// ---------------------------------------------------------------------------

/** Applies one Stripe event. Every branch is safe to run twice (Stripe retries). */
async function handle(c: Context<AppEnv>, event: StripeEvent): Promise<void> {
  const db = await c.get("db")();
  const system = { type: "system" as const, requestId: c.get("requestId") };
  switch (event.type) {
    case "checkout.session.completed":
    case "checkout.session.async_payment_succeeded": {
      const session = event.data.object;
      // A delayed method (a bank debit) completes checkout before the money arrives: wait for
      // `async_payment_succeeded`.
      if (session.payment_status === "unpaid") return;
      // Granted only for what was asked: the amount, in dollars, for this payment (B-6).
      const done = await billing(db).fulfil(session.id, system, {
        amountCents: session.amount_total,
        currency: session.currency,
        paymentId: session.metadata?.paymentId ?? null,
      });
      if (done?.mismatch) {
        console.error(
          JSON.stringify({
            level: "error",
            event: "stripe_payment_mismatch",
            request_id: c.get("requestId"),
            checkout: session.id,
            paymentId: done.id,
            reason: done.mismatch,
          }),
        );
      }
      return;
    }
    case "checkout.session.async_payment_failed":
    case "checkout.session.expired":
      await billing(db).fail(event.data.object.id, system);
      return;
    default:
      return;
  }
}

billingRoutes.openapi(
  createRoute({
    method: "post",
    path: "/v1/webhooks/stripe",
    summary: "Stripe webhooks",
    description:
      "Checkout payments, signed with the webhook secret (`Stripe-Signature`). For Stripe only.",
    tags: ["Webhooks"],
    responses: {
      200: json(z.object({ received: z.literal(true) }).openapi("WebhookReceived"), "Handled"),
      400: problemResponse("Not signed by Stripe"),
      404: problemResponse("Webhooks aren't set up here"),
    },
  }),
  async (c) => {
    if (!c.env.STRIPE_SECRET_KEY || !c.env.STRIPE_WEBHOOK_SECRET) {
      throw new ApiError("not_found", {
        detail: "Stripe webhooks aren't set up here",
        hint: "Set STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET (docs/runbooks/stripe.md).",
      });
    }
    const signature = c.req.header("Stripe-Signature");
    const event = signature ? await verifiedEvent(c.env, await c.req.text(), signature) : null;
    if (!event) {
      throw new ApiError("validation_failed", {
        detail: "The request isn't signed by Stripe",
        hint: "Check STRIPE_WEBHOOK_SECRET matches the webhook endpoint's signing secret in Stripe.",
      });
    }
    await handle(c, event);
    return c.json({ received: true as const }, 200);
  },
);
