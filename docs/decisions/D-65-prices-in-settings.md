# D-65 Prices are set in the admin portal

**Status:** Accepted (2026-12-13). Amends D-32's prices; the rest of D-32 stands.

**Decision.**
- **Staff set the two prices** in the admin portal: Settings → Pricing → Prices, "Job listing" and
  "Featured job", in dollars with GST included. Owners only (`settings:manage`), confirmed with a
  passkey like the switches, and audited (`settings.changed`, before and after).
- **Stored as site settings** (D-29): `listingPriceCents` and `featuredPriceCents` in
  `site_settings`, no migration. A key with no row has its default from `SITE_SETTING_DEFAULTS`
  (4900 and 2900, D-32's $49 and $29). Allowed: whole cents from $1 to $1,000 (`PRICING.minCents`,
  `PRICING.maxCents`).
- **How long a listing runs stays fixed** in code (`PRICING.listingDurationDays`, 30 days).
- **Read everywhere from the settings:** checkout charges the price at the moment it starts (the
  payment row keeps that amount, so a change never alters a payment already made or a checkout
  already open); the billing page's `prices`; and `features` on `GET /v1/me` and
  `GET /v1/site/features`, which the website's home page, For salons, onboarding and a job's
  "Feature for …" button read.
- **No price written into text that outlives a change:** Stripe's descriptions, the API's OpenAPI
  descriptions and the admin's help text leave the amounts out.

**Why.** Matt (2026-12-13): "i want the ability to change prices in the admin area", without a
deploy for each change.
