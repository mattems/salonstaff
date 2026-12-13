# Runbook: Stripe (billing)

Pay per job (D-32): a job listing credit, and featuring a live job. Each is a one-off Stripe
Checkout payment in AUD, GST included. Prices are set in the admin portal (Settings → Pricing,
D-65) and sent inline, so there are no products or prices to create in Stripe. Posting stays free
while the admin's "Free job listings" switch is on; featuring is paid either way.

## Set up (live account; repeat in the sandbox for local testing)
1. **Branding** (in Stripe's settings): the icon and logo, brand and accent colour
   `#1F4E57`.
2. **Key:** Developers → API keys → create a restricted key with:
   - Write: Customers, Checkout Sessions, Customer portal
   - Read: Invoices (the Billing page's View and Download links)

   On the API Worker, from `apps/api`:
   `bunx cf workers secrets update STRIPE_SECRET_KEY --type secret_text`.
3. **Webhook:** Developers → Webhooks → add a destination at
   `https://api.salonstaff.com.au/v1/webhooks/stripe` with the events
   `checkout.session.completed`, `checkout.session.async_payment_succeeded`,
   `checkout.session.async_payment_failed`, `checkout.session.expired`.
   Its signing secret → `STRIPE_WEBHOOK_SECRET` (same command).
4. **GST:** a tax rate of 10%, inclusive, Australia. Its `txr_…` ID is
   `STRIPE_GST_RATE` in `productionVars` (`apps/api/cloudflare.config.ts`); not a secret. Without
   it, invoices show no GST line.
5. **Switch on:** `BILLING: bindings.text("on")` in `productionVars`, then deploy.

## What happens on a payment
- The first checkout makes the salon's Stripe customer: the buying owner's email (Checkout
  prefills it), the salon's business name, phone, address and ABN. A customer deleted in Stripe
  is made again on the next checkout.
- Each payment gets an invoice with the GST rate. The payment, its PaymentIntent and invoice carry
  `paymentId`, `kind`, `salonId` and, for featuring, `jobId` in their metadata.
- The webhook adds the listing credit or features the job once the payment succeeds, and closes
  the payment if it fails or the checkout expires.
- Owners see their payments and invoices (View, Download) on the website's Billing page.

## Testing locally
- In `apps/api/.dev.vars`: `BILLING=on`, and the sandbox's `STRIPE_SECRET_KEY` and
  `STRIPE_GST_RATE`.
- Forward the webhook alongside `bun dev`: `bun run stripe:listen` (scripts/stripe-listen.ts).
  It needs the Stripe CLI (`brew install stripe/stripe-cli/stripe`, then
  `stripe login --project-name salonstaff` once). Put the `whsec_…` it prints in
  `STRIPE_WEBHOOK_SECRET` (it stays the same; the script warns if `.dev.vars` has another, or if
  `BILLING` is off). It forwards the four checkout events to `localhost:8890/v1/webhooks/stripe`.
- With `BILLING` off locally, a mock checkout page stands in.

## Identity checks
ID checks moved to Vericheck (D-25): see [vericheck.md](vericheck.md).
