/**
 * Everything the API asks of Stripe: Checkout and the billing portal (when `BILLING=on`), and
 * webhook signatures. Nothing else imports the Stripe SDK.
 */
import Stripe from "stripe";
import type { Env } from "../env";
import { ConfigurationError } from "./auth-config";

export type StripeEvent = Stripe.Event;

/** Billing takes real payments only when switched on and given a key. */
export const billingOn = (env: Env) => env.BILLING === "on" && Boolean(env.STRIPE_SECRET_KEY);

function client(env: Env): Stripe {
  if (!env.STRIPE_SECRET_KEY) {
    throw new ConfigurationError("STRIPE_SECRET_KEY is not set on this Worker.");
  }
  return new Stripe(env.STRIPE_SECRET_KEY, { httpClient: Stripe.createFetchHttpClient() });
}

// ---------- Billing ----------

/** Stripe refused because the customer isn't there any more: someone deleted it in the dashboard. */
export function isMissingCustomer(error: unknown): boolean {
  return (
    error instanceof Stripe.errors.StripeInvalidRequestError &&
    error.code === "resource_missing" &&
    (error.param === "customer" || error.message.includes("No such customer"))
  );
}

/**
 * The salon's customer, with what we know of the business: its invoices and receipts show it, and
 * its owners can change it in the billing portal. With an email Checkout fills it in and sends
 * receipts there; without one Checkout asks, and keeps what's typed on the customer.
 */
export async function createCustomer(
  env: Env,
  input: {
    name: string;
    email: string | null;
    phone: string | null;
    /** The street line, if we have one; suburb, state and postcode always. */
    address: { line1: string | null; suburb: string; state: string; postcode: string };
    /** Only a valid ABN: Stripe refuses the customer over a malformed one. */
    abn: string | null;
    /** Prefixed (`biz_…`), so the business can be found from Stripe (D-76). */
    businessId: string;
  },
): Promise<string> {
  const { address } = input;
  const customer = await client(env).customers.create({
    name: input.name,
    business_name: input.name,
    ...(input.email ? { email: input.email } : {}),
    ...(input.phone ? { phone: input.phone } : {}),
    address: {
      ...(address.line1 ? { line1: address.line1 } : {}),
      city: address.suburb,
      state: address.state,
      postal_code: address.postcode,
      country: "AU",
    },
    ...(input.abn ? { tax_id_data: [{ type: "au_abn" as const, value: input.abn }] } : {}),
    metadata: { businessId: input.businessId },
  });
  return customer.id;
}

/** Checkout with the price written in (AUD, GST included): a listing, or featuring a job. */
export async function createCheckout(
  env: Env,
  input: {
    customerId: string;
    productName: string;
    amountCents: number;
    metadata: Record<string, string>;
    successUrl: string;
    cancelUrl: string;
  },
): Promise<{ id: string; url: string }> {
  const session = await client(env).checkout.sessions.create({
    customer: input.customerId,
    mode: "payment",
    currency: "aud",
    line_items: [
      {
        quantity: 1,
        price_data: {
          currency: "aud",
          unit_amount: input.amountCents,
          tax_behavior: "inclusive",
          product_data: { name: input.productName },
        },
        // GST, inside the price: the invoice and receipt show it.
        ...(env.STRIPE_GST_RATE ? { tax_rates: [env.STRIPE_GST_RATE] } : {}),
      },
    ],
    metadata: input.metadata,
    // The same on the payment itself, so a payment in the dashboard says what it was for.
    payment_intent_data: { description: input.productName, metadata: input.metadata },
    // A paid invoice for each purchase: emailed with the receipt, and listed on the Billing page.
    // Stripe charges a fee for each one. No memo: the line item already says what it was for.
    invoice_creation: { enabled: true, invoice_data: { metadata: input.metadata } },
    // The business's card (D-76): whoever pays can keep it for next time, and it's offered to
    // anyone else at the business who pays, until someone removes it.
    saved_payment_method_options: {
      payment_method_save: "enabled",
      payment_method_remove: "enabled",
    },
    success_url: input.successUrl,
    cancel_url: input.cancelUrl,
  });
  if (!session.url) throw new Error("Stripe Checkout returned no URL for the session");
  return { id: session.id, url: session.url };
}

/**
 * The invoice a checkout made: Stripe's page for it (where it and its receipt can be downloaded)
 * and its PDF. Null for a checkout from before invoices were switched on.
 */
export async function invoiceLinks(
  env: Env,
  checkoutSessionId: string,
): Promise<{ url: string; pdfUrl: string } | null> {
  const session = await client(env).checkout.sessions.retrieve(checkoutSessionId, {
    expand: ["invoice"],
  });
  const invoice = session.invoice;
  if (!invoice || typeof invoice === "string") return null;
  const { hosted_invoice_url: url, invoice_pdf: pdfUrl } = invoice;
  return url && pdfUrl ? { url, pdfUrl } : null;
}

export async function billingPortalUrl(env: Env, customerId: string, returnUrl: string) {
  const portal = await client(env).billingPortal.sessions.create({
    customer: customerId,
    return_url: returnUrl,
  });
  return portal.url;
}

/**
 * Closes a checkout nobody finished, so it can't be paid later. False when Stripe won't close it:
 * it has been paid (the webhook may not have arrived yet), or Stripe can't be reached.
 */
export async function expireCheckout(env: Env, sessionId: string): Promise<boolean> {
  try {
    await client(env).checkout.sessions.expire(sessionId);
    return true;
  } catch {
    return false;
  }
}

// ---------- Webhooks ----------

/** The event, if Stripe signed it with our webhook secret; null otherwise. */
export async function verifiedEvent(
  env: Env,
  body: string,
  signature: string,
): Promise<StripeEvent | null> {
  if (!env.STRIPE_WEBHOOK_SECRET) return null;
  try {
    return await client(env).webhooks.constructEventAsync(
      body,
      signature,
      env.STRIPE_WEBHOOK_SECRET,
      undefined,
      Stripe.createSubtleCryptoProvider(),
    );
  } catch {
    return null;
  }
}

export type { Stripe };
