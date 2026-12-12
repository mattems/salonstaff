# D-58 Bot Fight Mode stays off

**Status:** Accepted (2026-12-12).

**Problem.** Cloudflare's Security Insights suggests turning on Bot Fight Mode for `salonstaff.com.au`
("Moderate").

## Decision

- **Leave Bot Fight Mode off.** Bots are handled in the product: the API's rate limits
  (`RATE_LIMITER`, `AUTH_RATE_LIMITER`, `UPLOAD_RATE_LIMITER`), Turnstile when a code is asked for
  (D-41, D-56), and Cloudflare Access on the admin portal.
- If bot traffic on the website becomes a problem, use a WAF rule (rate limiting or a custom rule)
  on the `salonstaff.com.au` hostname only, so `api.` is left alone.

## Why

Bot Fight Mode covers the whole zone, `api.salonstaff.com.au` included. It can't be limited to some
hostnames or paths, and WAF rules can't skip it. Most of the API's callers aren't browsers: the app
(which can't answer a challenge), Stripe's and Vericheck's webhooks, and the stores' review robots
(Google Play's pre-launch report, App Review). A challenge there would fail without telling anyone.
