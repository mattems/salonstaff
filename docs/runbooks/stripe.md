# Runbook: Stripe (billing)

## Billing
1. Stripe → Developers → API keys: secret key → `STRIPE_SECRET_KEY` (API Worker secret).
2. Webhooks → add endpoint `https://api.salonstaff.com.au/v1/webhooks/stripe` with events
   `checkout.session.completed`, `customer.subscription.updated`, `customer.subscription.deleted`
   → signing secret → `STRIPE_WEBHOOK_SECRET`.
3. Set `BILLING: bindings.text("on")` in `apps/api/cloudflare.config.ts` (`productionVars`) and deploy.
4. Billing portal: Stripe → Settings → Billing → Customer portal → activate.
Prices are inline (from the admin portal's Settings, D-65), GST-inclusive, AUD; no products to create.

## Identity checks
ID checks moved to Vericheck (D-25): see [vericheck.md](vericheck.md).
