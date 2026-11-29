# Runbook: Vericheck (ID checks)

ID checks for job seekers go through Vericheck (D-25). The endpoints the website and app use are
in [identity-check.md](../identity-check.md).

## Locally
1. Run Vericheck (`bun dev` in `~/www/vericheck`): API on http://localhost:8970, admin on
   http://localhost:5180.
2. In Vericheck's admin, under Customers, make an app for Salon Staff (or use one you have).
   Note its ID (`svc_…`).
3. On that app: make a **test** key (`vck_test_…`, shown once), and add a **test** webhook endpoint
   `http://localhost:8890/v1/webhooks/vericheck` with the events `session.approved`,
   `session.rejected`, `session.expired` and `person.forgotten`. Its secret (`whsec_…`) is shown
   once.
4. Put them in `apps/api/.dev.vars` yourself (never commit it):
   ```
   VERICHECK_KEY=vck_test_…
   VERICHECK_URL=http://localhost:8970
   VERICHECK_APP=svc_…
   VERICHECK_WEBHOOK_SECRET=whsec_…
   ```
   `bun dev` picks them up when the API restarts. Without `VERICHECK_KEY` the mock page stands in.
5. With a test key, `POST /v1/me/checks/identity` takes `testOutcome`: `approved` (default),
   `rejected`, or `retry` (one more attempt, then approved). No real checks run.

## Deployed
Not hosted yet (Vericheck is local only). When it is:
1. A **live** key (`vck_live_…`) and a live webhook endpoint
   `https://api.salonstaff.com.au/v1/webhooks/vericheck`.
2. `wrangler secret put VERICHECK_KEY --env production` and the same for
   `VERICHECK_WEBHOOK_SECRET`; `VERICHECK_URL` and `VERICHECK_APP` as vars in `wrangler.jsonc`
   (`env.production.vars`). A test key deployed is refused.

## When something's wrong
- Starting a check answers 502: Vericheck didn't answer. The log has `vericheck_failed`.
- Webhooks answer 400: the secret doesn't match the endpoint's, or the receipt wasn't issued to
  `VERICHECK_APP`. Vericheck's admin shows each delivery and its answer, and can retry one.
- Deleting an account answers 502: Vericheck couldn't forget the person, so nothing was deleted.
  Try again once Vericheck is up.
