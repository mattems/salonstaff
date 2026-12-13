import { createRoute, z } from "@hono/zod-openapi";
import { billing, isLive, type Payment, type PaymentKind } from "@salonstaff/db";
import {
  ApiError,
  BRAND,
  dayIn,
  encodeId,
  isValidAbn,
  PRICING,
  randomBase62,
} from "@salonstaff/shared";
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
  pathParam,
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
  invoiceLinks,
  isMissingCustomer,
  type StripeEvent,
  verifiedEvent,
} from "../lib/stripe";
import { entitlementJson, freeListingsOf, pricesOf, realEmail } from "../lib/views";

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
        invoice: z.boolean().openapi({
          description:
            "Paid through Stripe, so it may have an invoice: GET /v1/employer/salons/{salonId}/billing/payments/{paymentId}/invoice.",
        }),
        createdAt: z.string(),
      }),
    ),
  })
  .openapi("Billing");

const mockAllowed = (c: Context<AppEnv>) => isLocal(c.env) && !billingOn(c.env);

const InvoiceLinksSchema = z
  .object({
    url: z.string().openapi({
      description: "Stripe's page for the invoice, where it and its receipt can be downloaded.",
    }),
    pdfUrl: z.string().openapi({ description: "The invoice as a PDF." }),
  })
  .openapi("InvoiceLinks");

/** Only a payment Stripe took can have Stripe's invoice; a mock checkout's has none. */
const hasInvoice = (p: Payment) => p.provider === "stripe" && p.status === "paid";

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
    const prices = await pricesOf(c);
    return c.json(
      {
        billingOn: billingOn(c.env) || mockAllowed(c),
        entitlement: entitlementJson(salon, freeListings),
        freeListings,
        freeUntil: salon.freeUntil?.toISOString() ?? null,
        listingCredits: salon.listingCredits,
        prices: {
          singleListingCents: prices.listingPriceCents,
          featuredCents: prices.featuredPriceCents,
          listingDays: PRICING.listingDurationDays,
        },
        payments: payments.map((p) => ({
          id: encodeId("payment", p.id),
          kind: p.kind,
          jobId: p.jobId ? encodeId("job", p.jobId) : null,
          amountCents: p.amountCents,
          status: p.status,
          invoice: hasInvoice(p),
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
    description: `Owners only. Returns a checkout \`url\` (Stripe Checkout; locally a mock page), at the prices in \`prices\` on GET /v1/employer/salons/{salonId}/billing (GST included). A listing adds one credit that publishes a job for ${PRICING.listingDurationDays} days. Featured (\`jobId\` needed) shows a live job first for the rest of its listing; relisting it starts it unfeatured. What you bought arrives once the payment is confirmed.`,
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
    const { salon, scope, actor, session: signedIn } = await requireSalon(c, salonId, "owner");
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
    // Today's price (D-65): the payment keeps it, and the webhook checks Stripe took the same.
    const prices = await pricesOf(c);
    const amountCents = kind === "featured" ? prices.featuredPriceCents : prices.listingPriceCents;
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

    // Made by the owner buying first: Checkout fills in their email and the receipts go there. The
    // salon's owners can change it in the billing portal.
    const newCustomer = async () => {
      const id = await createCustomer(c.env, {
        name: salon.name,
        email: realEmail(signedIn.user.email),
        phone: salon.phone,
        address: {
          line1: salon.address,
          suburb: salon.suburb,
          state: salon.state,
          postcode: salon.postcode,
        },
        abn: salon.abn && isValidAbn(salon.abn) ? salon.abn.replace(/\s+/g, "") : null,
        salonId: encodeId("salon", salon.id),
      });
      await scope.setStripeCustomer(id, actor);
      return id;
    };
    const customerId = salon.stripeCustomerId ?? (await newCustomer());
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
    // Featured from today to the end of the job's listing, as days in the salon's own time. A
    // listing's days aren't known yet: they start when the credit publishes a job.
    const featuredFor = job?.expiresAt
      ? ` (${dayIn(salon.state, new Date())} – ${dayIn(salon.state, job.expiresAt)})`
      : "";
    const checkout = (customer: string) =>
      createCheckout(c.env, {
        customerId: customer,
        amountCents,
        productName: job
          ? `${BRAND.name} featured job: ${job.title}${featuredFor}`
          : `${BRAND.name} job listing (${PRICING.listingDurationDays} days)`,
        // `paymentId` is ours as stored: the webhook matches it. The others as the site shows them.
        metadata: {
          paymentId: payment.id,
          kind: paymentKind,
          salonId: encodeId("salon", salon.id),
          ...(job ? { jobId: encodeId("job", job.id) } : {}),
        },
        successUrl: `${back}?status=success`,
        cancelUrl: `${back}?status=cancelled`,
      });
    // A customer deleted in Stripe's dashboard would fail every checkout: start a new one instead.
    const session = await checkout(customerId).catch(async (error: unknown) => {
      if (!isMissingCustomer(error)) throw error;
      return checkout(await newCustomer());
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
    ).catch((error: unknown) => {
      // Deleted in Stripe's dashboard, and its invoices with it. The next purchase starts a new one.
      if (!isMissingCustomer(error)) throw error;
      throw new ApiError("conflict", {
        detail: "There's nothing to manage yet",
        hint: "Buy a listing with POST /v1/employer/salons/{salonId}/billing/checkout first.",
      });
    });
    return c.json({ url }, 200);
  },
);

billingRoutes.openapi(
  createRoute({
    method: "get",
    path: "/v1/employer/salons/{salonId}/billing/payments/{paymentId}/invoice",
    summary: "A payment's invoice",
    description:
      "Owners only. Links to a paid payment's invoice: Stripe's page for it, where it and its receipt can be downloaded, and the invoice as a PDF. Only payments with `invoice` in GET /v1/employer/salons/{salonId}/billing.",
    tags: TAGS,
    request: {
      params: SalonParams.extend({
        paymentId: pathParam("paymentId", "pay_01k6q2x8h4f7tbn3m9vz5cdr0e"),
      }),
    },
    responses: {
      200: json(InvoiceLinksSchema, "The invoice"),
      401: errors[401],
      403: problemResponse("Only owners see invoices"),
      404: problemResponse("Not one of your salon's payments, or it has no invoice"),
    },
  }),
  async (c) => {
    const { salonId, paymentId } = c.req.valid("param");
    const { scope } = await requireSalon(c, salonId, "owner");
    const hint = "List your payments with GET /v1/employer/salons/{salonId}/billing.";
    const payment = await scope.payment(
      idFrom("payment", paymentId, "payment of your salon", hint),
    );
    const noInvoice = () =>
      new ApiError("not_found", {
        detail: "That payment has no invoice",
        hint: "Only paid payments taken through Stripe have one, and those from before invoices were switched on have only Stripe's emailed receipt.",
      });
    if (!hasInvoice(payment) || !payment.checkoutRef) throw noInvoice();
    const links = await invoiceLinks(c.env, payment.checkoutRef);
    if (!links) throw noInvoice();
    return c.json(links, 200);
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
