# Runbook: Cloudflare Turnstile

Turnstile proves a person is on the website before a code is sent (to a mobile or an email) or an
account is made with Google or Apple (D-41). The website's widget gets a token; the API checks it
(`apps/api/src/lib/turnstile.ts`). The widget stays out of sight unless Turnstile wants the person to
tick a box. The app isn't checked (it sends no `Origin`): App Attest and Play Integrity will do that
job for it.

It's **off** until both keys are set. Set them together: a site key with no secret does nothing,
but a secret with no site key refuses every code request on the website.

## Set up (once)

1. Cloudflare dashboard (Salon Staff's account) → **Turnstile** → **Add widget**: name "Salon Staff
   website", hostname `salonstaff.com.au`, mode **Managed**, pre-clearance off.
2. The **site key** isn't a secret (it's in every page). Put it in `apps/web/cloudflare.config.ts`, in the
   production settings, as `TURNSTILE_SITE_KEY`.
3. The **secret key** is: `cd apps/api && bunx cf workers secrets update TURNSTILE_SECRET_KEY --worker salonstaff-api`.
4. Deploy both (`bun run deploy`).

## Locally

The website uses Cloudflare's test site key (the local settings in `apps/web/cloudflare.config.ts`), and
`apps/api/.dev.vars.example` has the matching test secret; both always pass. `bun scripts/dev-vars.ts`
adds the secret to an existing `.dev.vars`. To see a refusal, set the API's secret to
`2x0000000000000000000000000000000AA` (always fails) and restart `bun dev`.

## Checking

A refusal answers 403 "We couldn't check you're a person" and logs `turnstile_refused` with
Turnstile's error codes. If Turnstile can't be reached, the request goes ahead
(`turnstile_unreachable`): the rate limits still stand.
