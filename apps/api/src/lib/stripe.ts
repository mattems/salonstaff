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

export async function createCustomer(
  env: Env,
  input: { name: string; salonId: string; abn: string | null },
): Promise<string> {
  const customer = await client(env).customers.create({
    name: input.name,
    metadata: { salonId: input.salonId, ...(input.abn ? { abn: input.abn } : {}) },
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
      },
    ],
    metadata: input.metadata,
    success_url: input.successUrl,
    cancel_url: input.cancelUrl,
  });
  if (!session.url) throw new Error("Stripe Checkout returned no URL for the session");
  return { id: session.id, url: session.url };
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
