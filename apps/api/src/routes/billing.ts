import { createRoute, z } from "@hono/zod-openapi";
import {
  billing,
  businessesFor,
  isLive,
  type Payment,
  type PaymentRequestKind,
  requesterContact,
  salonScope,
  salonsFor,
} from "@salonstaff/db";
import {
  ApiError,
  BRAND,
  dayIn,
  encodeId,
  isValidAbn,
  PRICING,
  plainLine,
  randomBase62,
} from "@salonstaff/shared";
import type { Context } from "hono";
import type { AppEnv } from "../env";
import { isLocal } from "../lib/auth-config";
import { announceJob, appUrl, notify } from "../lib/notify";
import { problemResponse } from "../lib/openapi";
import { createRouter } from "../lib/router";
import {
  errors,
  json,
  jsonBody,
  PaymentRequestSchema,
  pathParam,
  SalonParams,
  UrlResponse,
} from "../lib/schemas";
import { idFrom, requireBusiness, requireBusinessById, requireSalon } from "../lib/session";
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
import {
  entitlementFor,
  freeListingsOf,
  paymentRequestJson,
  pricesOf,
  realEmail,
} from "../lib/views";

/**
 * Paying for jobs (D-32, D-76): a business's billing, paying to publish or feature a job (Stripe,
 * or a mock checkout locally), requests to pay from people who can't, and Stripe's webhooks.
 * Owners pay, and managers an owner let pay; anyone else asks an owner.
 */
export const billingRoutes = createRouter();

const TAGS = ["Billing"];

const KindSchema = z.enum(["single_listing", "featured"]).openapi({
  description: "`single_listing`: a listing that publishes the job. `featured`: featuring it.",
});

const BillingSchema = z
  .object({
    business: z.object({ id: z.string(), name: z.string() }),
    billingOn: z.boolean().openapi({ description: "Real payments are switched on here." }),
    freeListings: z
      .boolean()
      .openapi({ description: "Every salon publishes jobs free right now." }),
    freeUntil: z
      .string()
      .nullable()
      .openapi({ description: "The end of a free period we gave your business." }),
    listingCredits: z
      .number()
      .int()
      .openapi({ description: "Listings left, for any of the business's salons' jobs." }),
    prices: z.object({
      singleListingCents: z.number().int(),
      featuredCents: z
        .number()
        .int()
        .openapi({ description: "Featuring a live job for the rest of its listing." }),
      listingDays: z.number().int(),
    }),
    requests: z.array(PaymentRequestSchema).openapi({
      description: "Requests to pay waiting for you, oldest first: at the salons you reach.",
    }),
    payments: z.array(
      z.object({
        id: z.string(),
        // salon_plan and founding_plan: Salon Plan payments from before D-32.
        kind: z.enum(["single_listing", "featured", "salon_plan", "founding_plan"]),
        salon: z
          .object({ id: z.string(), name: z.string() })
          .nullable()
          .openapi({ description: "The salon it was for. Null if it's gone." }),
        job: z
          .object({ id: z.string(), title: z.string() })
          .nullable()
          .openapi({ description: "The job it published or featured, if any." }),
        jobId: z.string().nullable().openapi({ description: "`job.id`, kept for older pages." }),
        amountCents: z.number().int(),
        status: z.enum(["pending", "paid", "failed"]),
        invoice: z.boolean().openapi({
          description:
            "Paid through Stripe, so it may have an invoice: GET /v1/employer/businesses/{businessId}/billing/payments/{paymentId}/invoice.",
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
    hint: `Contact ${BRAND.supportEmail} to pay for a listing or feature a job.`,
  });

/** The salons someone reaches, when it's only some: null for an owner or an all-salons manager. */
async function reachOf(
  c: Context<AppEnv>,
  found: Awaited<ReturnType<typeof requireBusiness>>,
): Promise<string[] | undefined> {
  const { membership, session } = found;
  if (membership.role === "owner" || membership.allSalons) return undefined;
  const mine = await salonsFor(await c.get("db")()).ofUser(session.user.id);
  return mine.filter((m) => m.salon.businessId === membership.businessId).map((m) => m.salon.id);
}

const BILLING = "/v1/employer/businesses/{businessId}/billing";
const BusinessParams = z.object({
  businessId: pathParam("businessId", "biz_01k6q2x8h4f7tbn3m9vz5cdr0e"),
});

// ---------------------------------------------------------------------------
// The business's billing
// ---------------------------------------------------------------------------

billingRoutes.openapi(
  createRoute({
    method: "get",
    path: BILLING,
    summary: "A business's billing",
    description:
      "For owners and anyone who can pay (D-76). The business's listings left and free period, today's prices, requests to pay waiting, and recent payments with the salon and job each was for.",
    tags: TAGS,
    request: { params: BusinessParams },
    responses: {
      200: json(BillingSchema, "Billing"),
      401: errors[401],
      403: problemResponse("You can't pay for this business"),
      404: problemResponse("You're not on a business with that ID"),
    },
  }),
  async (c) => {
    const found = await requireBusiness(c, c.req.valid("param").businessId, "payer");
    const [row, payments, requests, freeListings, prices] = await Promise.all([
      found.business.get(),
      found.business.payments(30),
      reachOf(c, found).then((reach) => found.business.waitingRequests(reach)),
      freeListingsOf(c),
      pricesOf(c),
    ]);
    return c.json(
      {
        business: { id: encodeId("business", row.id), name: row.name },
        billingOn: billingOn(c.env) || mockAllowed(c),
        freeListings,
        freeUntil: row.freeUntil?.toISOString() ?? null,
        listingCredits: row.listingCredits,
        prices: {
          singleListingCents: prices.listingPriceCents,
          featuredCents: prices.featuredPriceCents,
          listingDays: PRICING.listingDurationDays,
        },
        requests: requests.map(paymentRequestJson),
        payments: payments.map((p) => ({
          id: encodeId("payment", p.id),
          kind: p.kind,
          salon: p.salonName ? { id: encodeId("salon", p.salonId), name: p.salonName } : null,
          job: p.jobId && p.jobTitle ? { id: encodeId("job", p.jobId), title: p.jobTitle } : null,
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

billingRoutes.openapi(
  createRoute({
    method: "post",
    path: `${BILLING}/portal`,
    summary: "Your invoices and saved card",
    description:
      "Owners only. Returns a Stripe billing portal `url`: the business's invoices and receipts, its billing details and its saved card.",
    tags: TAGS,
    request: { params: BusinessParams },
    responses: {
      200: json(UrlResponse, "The billing portal"),
      401: errors[401],
      403: problemResponse("Only owners manage billing"),
      404: problemResponse("You're not on a business with that ID, or billing is off"),
      409: problemResponse("Nothing paid for yet"),
    },
  }),
  async (c) => {
    const { business } = await requireBusiness(c, c.req.valid("param").businessId, "owner");
    if (!billingOn(c.env)) throw billingOff();
    const row = await business.get();
    const nothingYet = () =>
      new ApiError("conflict", {
        detail: "There's nothing to manage yet",
        hint: "Pay for a job first: POST /v1/employer/salons/{salonId}/jobs/{id}/checkout.",
      });
    if (!row.stripeCustomerId) throw nothingYet();
    const back = appUrl(c, `/employer/billing?business=${encodeId("business", row.id)}`);
    if (c.get("dryRun")) return c.json({ url: back }, 200);
    const url = await billingPortalUrl(c.env, row.stripeCustomerId, back).catch(
      (error: unknown) => {
        // Deleted in Stripe's dashboard, and its invoices with it. The next payment starts a new one.
        if (!isMissingCustomer(error)) throw error;
        throw nothingYet();
      },
    );
    return c.json({ url }, 200);
  },
);

billingRoutes.openapi(
  createRoute({
    method: "get",
    path: `${BILLING}/payments/{paymentId}/invoice`,
    summary: "A payment's invoice",
    description:
      "For owners and anyone who can pay. Links to a paid payment's invoice: Stripe's page for it, where it and its receipt can be downloaded, and the invoice as a PDF. Only payments with `invoice` in GET /v1/employer/businesses/{businessId}/billing.",
    tags: TAGS,
    request: {
      params: BusinessParams.extend({
        paymentId: pathParam("paymentId", "pay_01k6q2x8h4f7tbn3m9vz5cdr0e"),
      }),
    },
    responses: {
      200: json(InvoiceLinksSchema, "The invoice"),
      401: errors[401],
      403: problemResponse("You can't pay for your business"),
      404: problemResponse("Not one of your business's payments, or it has no invoice"),
    },
  }),
  async (c) => {
    const { business } = await requireBusiness(c, c.req.valid("param").businessId, "payer");
    const hint = "List your payments with GET /v1/employer/businesses/{businessId}/billing.";
    const payment = await business.payment(
      idFrom("payment", c.req.valid("param").paymentId, "payment of your business", hint),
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
// Paying for a job
// ---------------------------------------------------------------------------

const JobParams = SalonParams.extend({ id: pathParam("id", "job_01k6q2x8h4f7tbn3m9vz5cdr0e") });
const JOB_HINT =
  "List the salon's jobs with GET /v1/employer/salons/{salonId}/jobs and use an `id` from there.";
const KindBody = z.object({ kind: KindSchema });

/**
 * The job and what paying for it would buy, checked: a listing for a job that isn't live (and the
 * business can't publish it without one), or featuring a live job that isn't featured.
 */
async function payableJob(
  c: Context<AppEnv>,
  found: Awaited<ReturnType<typeof requireSalon>>,
  jobParam: string,
  kind: PaymentRequestKind,
) {
  const { salon, scope, businessRow } = found;
  const job = await scope.job(idFrom("job", jobParam, "job at your salon", JOB_HINT));
  if (job.removedAt) {
    throw new ApiError("forbidden", {
      detail: `Salon Staff took this job down${job.removedReason ? `: ${job.removedReason}` : ""}`,
      hint: "Contact support@salonstaff.com.au if you think this is a mistake.",
    });
  }
  if (kind === "single_listing") {
    if (isLive(job)) {
      throw new ApiError("conflict", {
        detail: "That job is already live",
        hint: "A listing is only needed to publish a job that isn't live.",
      });
    }
    const entitlement = entitlementFor(salon, businessRow, await freeListingsOf(c));
    if (entitlement.ok) {
      throw new ApiError("conflict", {
        detail: "You can publish this job without paying",
        hint: "Publish it with POST /v1/employer/salons/{salonId}/jobs/{id}/publish.",
      });
    }
    if (entitlement.reason === "suspended") {
      throw new ApiError("salon_suspended", {
        detail: `Your salon is ${salon.status}${salon.statusReason ? `: ${salon.statusReason}` : ""}`,
        hint: "Contact support@salonstaff.com.au to sort it out.",
      });
    }
  } else {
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
  return job;
}

billingRoutes.openapi(
  createRoute({
    method: "post",
    path: "/v1/employer/salons/{salonId}/jobs/{id}/checkout",
    summary: "Pay and publish, or feature, a job",
    description: `For owners and anyone who can pay (D-76); anyone else asks an owner with POST …/payment-requests. Returns a checkout \`url\` (Stripe Checkout; locally a mock page) at the prices on GET /v1/employer/businesses/{businessId}/billing (GST included), with the business's saved card offered. \`single_listing\` publishes a draft or ended job for ${PRICING.listingDurationDays} days once the payment is confirmed (only when the business has no listing or free period to publish it with). \`featured\` shows a live job first for the rest of its listing. Either one also settles a request to pay for it.`,
    tags: TAGS,
    request: { params: JobParams, ...jsonBody(KindBody.openapi("JobCheckout")) },
    responses: {
      200: json(UrlResponse, "Where to pay"),
      400: errors[400],
      401: errors[401],
      403: problemResponse("You can't pay, the salon is suspended, or the job was taken down"),
      404: problemResponse("Not one of your jobs, or billing is off"),
      409: problemResponse("Nothing to pay for: it's live, featured or can publish free"),
    },
  }),
  async (c) => {
    const { salonId, id: jobParam } = c.req.valid("param");
    const found = await requireSalon(c, salonId);
    const { salon, business, actor, session: signedIn, businessRow, canPay } = found;
    if (!canPay) {
      throw new ApiError("forbidden", {
        detail: "You can't pay for your business",
        hint: "Ask an owner to pay with POST /v1/employer/salons/{salonId}/jobs/{id}/payment-requests.",
      });
    }
    const { kind } = c.req.valid("json");
    if (!billingOn(c.env) && !mockAllowed(c)) throw billingOff();
    const job = await payableJob(c, found, jobParam, kind);
    // Today's price (D-65): the payment keeps it, and the webhook checks Stripe took the same.
    const prices = await pricesOf(c);
    const amountCents = kind === "featured" ? prices.featuredPriceCents : prices.listingPriceCents;
    const back = appUrl(c, `/employer/${salonId}/jobs/${encodeId("job", job.id)}`);
    if (c.get("dryRun")) return c.json({ url: back }, 200);

    // One open checkout per job and kind: two finished side by side would charge twice.
    for (const open of await business.openCheckouts(job.id, kind)) {
      // Closed at Stripe first. One Stripe won't close has been paid and is waiting for its
      // webhook: voiding it here would take the money and grant nothing.
      if (
        open.checkoutRef &&
        billingOn(c.env) &&
        !(await expireCheckout(c.env, open.checkoutRef))
      ) {
        throw new ApiError("conflict", {
          detail: "A payment for this job is still being confirmed",
          hint: "Wait a minute and check the job before trying again.",
        });
      }
      await business.endCheckout(open.id, actor);
    }

    if (!billingOn(c.env)) {
      const ref = `mock_${randomBase62(12)}`;
      await business.startPayment(
        { salonId: salon.id, kind, amountCents, provider: "mock", checkoutRef: ref, jobId: job.id },
        actor,
      );
      const mock = new URL(appUrl(c, "/dev/mock-checkout"));
      mock.searchParams.set("ref", ref);
      mock.searchParams.set("back", new URL(back).pathname);
      return c.json({ url: mock.toString() }, 200);
    }

    // The business's one customer (D-76), made by whoever pays first: Checkout fills in their
    // email and the receipts go there. Owners can change it in the billing portal.
    const newCustomer = async () => {
      const id = await createCustomer(c.env, {
        name: businessRow.name,
        email: realEmail(signedIn.user.email),
        phone: salon.phone,
        address: {
          line1: salon.address,
          suburb: salon.suburb,
          state: salon.state,
          postcode: salon.postcode,
        },
        abn: salon.abn && isValidAbn(salon.abn) ? salon.abn.replace(/\s+/g, "") : null,
        businessId: encodeId("business", businessRow.id),
      });
      await business.setStripeCustomer(id, actor);
      return id;
    };
    const customerId = businessRow.stripeCustomerId ?? (await newCustomer());
    const payment = await business.startPayment(
      { salonId: salon.id, kind, amountCents, provider: "stripe", jobId: job.id },
      actor,
    );
    // Featured from today to the end of the job's listing, as days in the salon's own time. A
    // listing's days start when it publishes the job.
    const featuredFor = job.expiresAt
      ? ` (${dayIn(salon.state, new Date())} – ${dayIn(salon.state, job.expiresAt)})`
      : "";
    const checkout = (customer: string) =>
      createCheckout(c.env, {
        customerId: customer,
        amountCents,
        productName:
          kind === "featured"
            ? `${BRAND.name} featured job: ${job.title}${featuredFor}`
            : `${BRAND.name} job listing: ${job.title} (${PRICING.listingDurationDays} days)`,
        // `paymentId` is ours as stored: the webhook matches it. The others as the site shows them.
        metadata: {
          paymentId: payment.id,
          kind,
          businessId: encodeId("business", businessRow.id),
          salonId: encodeId("salon", salon.id),
          jobId: encodeId("job", job.id),
        },
        successUrl: `${back}?payment=success`,
        cancelUrl: `${back}?payment=cancelled`,
      });
    // A customer deleted in Stripe's dashboard would fail every checkout: start a new one instead.
    const session = await checkout(customerId).catch(async (error: unknown) => {
      if (!isMissingCustomer(error)) throw error;
      return checkout(await newCustomer());
    });
    await business.setCheckoutRef(payment.id, session.id);
    return c.json({ url: session.url }, 200);
  },
);

// ---------------------------------------------------------------------------
// Requests to pay
// ---------------------------------------------------------------------------

const REQUEST_HINT =
  "See requests waiting with GET /v1/employer/businesses/{businessId}/billing, or on the job.";
const requestIdFrom = (value: string) =>
  idFrom("paymentRequest", value, "request to pay", REQUEST_HINT);
const RequestParams = z.object({ id: pathParam("id", "prq_01k6q2x8h4f7tbn3m9vz5cdr0e") });

/** The business a request to pay is for, or the 404 for a request that isn't there. */
async function businessOfRequest(c: Context<AppEnv>, requestId: string): Promise<string> {
  const businessId = await businessesFor(await c.get("db")()).ofRequest(requestId);
  if (!businessId) {
    throw new ApiError("not_found", {
      detail: "No request to pay with that ID",
      hint: REQUEST_HINT,
    });
  }
  return businessId;
}

const whatFor = (kind: PaymentRequestKind) => (kind === "featured" ? "featuring" : "a listing for");

billingRoutes.openapi(
  createRoute({
    method: "post",
    path: "/v1/employer/salons/{salonId}/jobs/{id}/payment-requests",
    summary: "Ask an owner to pay",
    description:
      "For someone who can't pay (D-76): asks the business's owners to pay for a listing that publishes the job, or for featuring it. They're emailed and pushed a link to the job. One request waits per job and kind; it's settled when anyone pays for it, and who asked is told.",
    tags: TAGS,
    request: { params: JobParams, ...jsonBody(KindBody.openapi("NewPaymentRequest")) },
    responses: {
      201: json(PaymentRequestSchema, "The request"),
      400: errors[400],
      401: errors[401],
      403: problemResponse("The salon is suspended, or the job was taken down"),
      404: errors[404],
      409: problemResponse(
        "You can pay yourself, it's already asked, or there's nothing to pay for",
      ),
    },
  }),
  async (c) => {
    const { salonId, id: jobParam } = c.req.valid("param");
    const found = await requireSalon(c, salonId);
    if (found.canPay) {
      throw new ApiError("conflict", {
        detail: "You can pay for this yourself",
        hint: "Pay with POST /v1/employer/salons/{salonId}/jobs/{id}/checkout.",
      });
    }
    const { kind } = c.req.valid("json");
    const job = await payableJob(c, found, jobParam, kind);
    const { request, owners } = await found.business.ask(
      { jobId: job.id, kind, userId: found.session.user.id },
      found.actor,
      c.get("dryRun"),
    );
    if (!c.get("dryRun")) {
      const who = found.session.user.name || "Someone on your team";
      const title = plainLine(job.title);
      for (const owner of owners) {
        notify(c, owner, {
          subject: `${who} asked you to pay for ${whatFor(kind)} ${title}`,
          title: `${who} asked you to pay for ${whatFor(kind)} ${title}`,
          body: `${kind === "featured" ? "Featuring shows the job first for the rest of its listing." : `A listing publishes it for ${PRICING.listingDurationDays} days.`} Pay for it on the website, or decline. ${plainLine(found.salon.name)}.`,
          action: "See the job",
          url: appUrl(c, `/employer/${salonId}/jobs/${encodeId("job", job.id)}`),
        });
      }
    }
    return c.json(paymentRequestJson(request), 201);
  },
);

billingRoutes.openapi(
  createRoute({
    method: "delete",
    path: "/v1/employer/payment-requests/{id}",
    summary: "Withdraw your request to pay",
    description: "Only who asked, while it waits.",
    tags: TAGS,
    request: { params: RequestParams },
    responses: {
      200: json(z.object({ withdrawn: z.literal(true) }).openapi("RequestWithdrawn"), "Gone"),
      401: errors[401],
      403: problemResponse("Only who asked can withdraw it"),
      404: errors[404],
      409: problemResponse("It isn't waiting any more"),
    },
  }),
  async (c) => {
    const id = requestIdFrom(c.req.valid("param").id);
    const { business, session, actor } = await requireBusinessById(
      c,
      await businessOfRequest(c, id),
    );
    await business.withdraw(id, session.user.id, actor, c.get("dryRun"));
    return c.json({ withdrawn: true as const }, 200);
  },
);

billingRoutes.openapi(
  createRoute({
    method: "post",
    path: "/v1/employer/payment-requests/{id}/decline",
    summary: "Decline a request to pay",
    description:
      "For owners and anyone who can pay, at the salons they reach. Who asked is told, with your note if you give one.",
    tags: TAGS,
    request: {
      params: RequestParams,
      ...jsonBody(
        z
          .object({ note: z.string().trim().max(500).nullable().default(null) })
          .openapi("DeclineRequest"),
      ),
    },
    responses: {
      200: json(PaymentRequestSchema, "The request, declined"),
      400: errors[400],
      401: errors[401],
      403: problemResponse("You can't pay for your business"),
      404: errors[404],
      409: problemResponse("It isn't waiting any more"),
    },
  }),
  async (c) => {
    const id = requestIdFrom(c.req.valid("param").id);
    const found = await requireBusinessById(c, await businessOfRequest(c, id), "payer");
    const reach = await reachOf(c, found);
    const asked = await found.business.request(id);
    if (reach && !reach.includes(asked.salon.id)) {
      throw new ApiError("not_found", {
        detail: "No request to pay with that ID",
        hint: REQUEST_HINT,
      });
    }
    const { note } = c.req.valid("json");
    const declined = await found.business.decline(
      id,
      found.session.user.id,
      note,
      found.actor,
      c.get("dryRun"),
    );
    if (!c.get("dryRun")) {
      const db = await c.get("db")();
      const contact = await requesterContact(
        db,
        found.membership.businessId,
        declined.requestedBy?.userId,
      );
      const title = plainLine(declined.job.title);
      notify(c, contact, {
        subject: `Your request to pay for ${title} was declined`,
        title: `${found.session.user.name || "An owner"} declined paying for ${whatFor(declined.request.kind)} ${title}`,
        body: declined.request.note ? `They said: ${declined.request.note}` : "Ask them about it.",
        action: "See the job",
        url: appUrl(
          c,
          `/employer/${encodeId("salon", declined.salon.id)}/jobs/${encodeId("job", declined.job.id)}`,
        ),
      });
    }
    return c.json(paymentRequestJson(declined), 200);
  },
);

// ---------------------------------------------------------------------------
// After a payment
// ---------------------------------------------------------------------------

/**
 * What follows a confirmed payment (the webhook, or a mock checkout locally): a listing paid for a
 * job publishes it (D-76), with its new listing, and whoever asked for it is told. Never throws: the
 * payment is already granted, and a job that can't go live keeps the listing for the business.
 */
export async function afterPayment(
  c: Context<AppEnv>,
  done: (Payment & { requestedBy?: string | null | undefined }) | null,
): Promise<void> {
  if (done?.status !== "paid" || !done.jobId) return;
  const db = await c.get("db")();
  const system = { type: "system" as const, requestId: c.get("requestId") };
  const scope = salonScope(db, done.salonId);
  try {
    if (done.kind === "single_listing") {
      const { first } = await scope.publish(done.jobId, await freeListingsOf(c), system);
      // Job seekers nearby hear about it once, the first time it goes live (D-48).
      if (first) announceJob(c, done.jobId);
    }
    if (!done.requestedBy || !done.businessId) return;
    const contact = await requesterContact(db, done.businessId, done.requestedBy);
    const job = await scope.job(done.jobId);
    const title = plainLine(job.title);
    notify(c, contact, {
      subject: done.kind === "featured" ? `${title} is featured` : `${title} is paid for and live`,
      title:
        done.kind === "featured"
          ? `Your request was paid: ${title} is featured`
          : `Your request was paid: ${title} is live`,
      body:
        done.kind === "featured"
          ? "It shows first for the rest of its listing."
          : `It's live for ${PRICING.listingDurationDays} days.`,
      action: "See the job",
      url: appUrl(
        c,
        `/employer/${encodeId("salon", done.salonId)}/jobs/${encodeId("job", job.id)}`,
      ),
    });
  } catch (error) {
    console.error(
      JSON.stringify({
        level: "error",
        event: "after_payment_failed",
        request_id: c.get("requestId"),
        paymentId: done.id,
        message: error instanceof Error ? error.message : String(error),
      }),
    );
  }
}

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
        return;
      }
      await afterPayment(c, done);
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
