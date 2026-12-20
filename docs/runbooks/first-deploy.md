# Runbook: first deploy to Cloudflare

One environment (production). Do these once, in order. Labels in dashboards change; names may differ slightly.
Matt sets every secret himself; nothing here should be pasted into chat or committed.

## 1. Cloudflare
Salon Staff has its own Cloudflare account, not One Future Sports' (D-01). Its ID,
`0bd70cec1a14dbc54429ab7f1efbb41a`, is the `accountId` in each `cloudflare.config.ts` and in `.envrc`, so
nothing lands in another account. It isn't a secret.

1. **Workers Paid** (Workers & Pages → Plans, US$5 a month). The free plan's CPU limit is too tight for the
   website's server rendering.
2. **The domain.** `salonstaff.com.au` is registered with **AWS** (Route 53 → Registered domains): Cloudflare's
   registrar doesn't take `.au` names. Registrant: Studio 372 Pty Ltd (its ABN or ACN), auDA policy reason 2
   (the name is closely and substantially connected to the company: it's the service it runs). AWS is only the
   registrar: don't create a Route 53 hosted zone; DNS is Cloudflare's.
   Its nameservers are already Cloudflare's, but in whichever account holds the zone now: note that zone's
   records (a TXT record is there), delete the zone, add `salonstaff.com.au` to the new account, and if
   Cloudflare gives different nameservers set them in Route 53 (Registered domains → salonstaff.com.au →
   Edit name servers). Nothing is live yet, so nothing breaks while it moves.
3. **API token**, owned by the account rather than your profile (Manage Account → Account API Tokens → Create
   Token → Custom token), so it reaches nothing else and doesn't depend on one person's login.
   - Name `salonstaff-deploy`. Permissions:
     - Account: **Workers Scripts** Edit, **Workers R2 Storage** Edit, **Hyperdrive** Edit,
       **Account Settings** Read, **Workers Tail** Read.
     - Zone, `salonstaff.com.au` only: **Workers Routes** Edit, **DNS** Edit (the Workers' and the CDN's
       custom domains add their own records), **Zone** Read.
   - Save it in 1Password as an **API Credential** named `Salon Staff Cloudflare API Token`, in the
     `Salon Staff` vault: `.envrc` reads `op://Salon Staff/Salon Staff Cloudflare API Token/credential`.
4. **direnv.** `direnv allow` in the repo once. Each time you `cd` in, `.envrc` sets `CLOUDFLARE_ACCOUNT_ID` and
   reads `CLOUDFLARE_API_TOKEN` from 1Password (`op`), and `cf` uses them instead of `cf auth login`.
   `bunx cf auth whoami` (in `apps/api`) should then show the token and the Salon Staff account. If 1Password was locked,
   direnv says so and leaves the token unset: unlock it and `direnv reload`.

Run the one-off `cf` commands below from `apps/api`, with `bunx` (cf runs on Node, not Bun; D-42).

## 2. Database: PlanetScale Postgres → [planetscale.md](planetscale.md)
Create the database (pick an AWS region and put the same region in each `cloudflare.config.ts` `placement`), the
`migrator` and `app` roles, and a Hyperdrive config. Put the Hyperdrive ID in `apps/api/cloudflare.config.ts`
(the production `HYPERDRIVE` binding).

## 3. R2
Turn R2 on first (dashboard → R2 Object Storage; it asks for a payment method even within the free
allowance): until then the CLI answers "Please enable R2 through the Cloudflare Dashboard".
```bash
bunx cf r2 buckets create --name salonstaff-media --location-hint oc     # Oceania, near the Workers
bunx cf r2 buckets create --name salonstaff-private --location-hint oc
```
Connect `cdn.salonstaff.com.au` to `salonstaff-media` (R2 → bucket → Settings → Custom domains).
`salonstaff-private` gets no public access, and a lifecycle rule that deletes objects after 35 days
(security audit S-15): R2 → `salonstaff-private` → Settings → Object lifecycle rules → add
`expire-pending`, delete objects 35 days after upload.

## 3b. Email and www
1. **Sending:** Resend's domain records ([resend.md](resend.md)).
2. **Receiving:** Email → Email Routing → enable it (it adds the MX and SPF records on `salonstaff.com.au`),
   verify your inbox as a destination, and route `support@`, `hello@` and `appreview@salonstaff.com.au` to it.
   `support@` is in the terms and the privacy policy (account deletion by email), so it must work at launch.
3. **www:** DNS → add `AAAA www 100::`, proxied. Rules → Templates → "Redirect from WWW to root" (301,
   keeping the path and query).
4. **DMARC:** start at `v=DMARC1; p=none` and turn on Email → DMARC Management, which adds its own
   `rua=` address (on `cloudflare.net`) and reads the reports. Never send the reports to `support@`:
   forwarded to Gmail, the daily reports from every mail provider made Gmail throttle all mail
   forwarded from the domain (421 "unusual rate of unsolicited mail", 2026-12-17). Once DMARC
   Management shows only Resend sending as the domain, change it to `p=quarantine`, later
   `p=reject`. Mail sent as `support@` from Gmail ("Send mail as") would fail it.
5. **security.txt:** Security → Settings → Security.txt: Contact `mailto:support@salonstaff.com.au`,
   Expires under a year away, Preferred-Languages `en`, the rest blank (Canonical too: the file is
   served on every hostname). Push Expires forward before it passes.
6. **Leave Bot Fight Mode off** (D-58): it would challenge the app and the webhooks on `api.`.

## 4. Admin protection → [cloudflare-access.md](cloudflare-access.md)
Set up Access for `admin.salonstaff.com.au` **before** deploying the admin portal. Put `ACCESS_TEAM_DOMAIN` and
`ACCESS_AUD` in `apps/api/cloudflare.config.ts` (`productionVars`).

## 5. Secrets (API Worker)
```bash
cd apps/api
bunx cf workers secrets update AUTH_SECRET --worker salonstaff-api       # openssl rand -base64 48
bunx cf workers secrets update RESEND_API_KEY --worker salonstaff-api    # resend.md
bunx cf workers secrets update ABR_GUID --worker salonstaff-api          # abn-lookup.md
```
Later, as each is set up: Google/Apple ([set-up-sign-in.md](set-up-sign-in.md)), push notifications
([push-notifications.md](push-notifications.md); Android's Firebase secrets in [play-store.md](play-store.md)), Twilio ([twilio.md](twilio.md)),
Stripe ([stripe.md](stripe.md)), and `ANTHROPIC_API_KEY` for "Write with AI" on profiles (D-26; an
API key from platform.claude.com).

Website Worker: the key that shows you the whole site past the holding page (D-37):
```bash
bunx cf workers secrets update HOLDING_PREVIEW_KEY --worker salonstaff-web   # openssl rand -hex 24
```
Then open `https://salonstaff.com.au/?preview=<that key>` once in each browser you test in. "Exit" on
the Preview badge (or `?preview=off`) leaves the preview.

## 6. Deploy
`.envrc` loads `PRODUCTION_DATABASE_URL` (the `migrator` role's direct URL, port 5432) from 1Password:
the "Planetscale Migrator Role" item in the Salon Staff vault, its "connection string" field. Then:
```bash
bun run deploy
```
`bun run deploy` deploys only a clean `main` that matches `origin/main`, after lint, typecheck and the tests
(which need the local Postgres running). `bun run deploy -- --any-tree` deploys what's in the folder anyway and
`--skip-tests` leaves the tests out. It migrates the database with the migrator role, then deploys the API, the website and the admin portal.
The custom domains in each `cloudflare.config.ts` are created on first deploy, and so is the API's Durable Object for
live conversations (`ConversationRoom`, D-18: its entry in `exports` creates it).

## 7. First staff member and data
```bash
ALLOW_REMOTE_DATABASE=1 DATABASE_URL="$PRODUCTION_DATABASE_URL" bun --cwd packages/db scripts/staff.ts --email you@salonstaff.com.au --name "Matt" --role owner
```
Add the same address to the Access policy. Import directory listings from the admin portal (Directory import).

## Check
- https://api.salonstaff.com.au/readyz → `{"status":"ok"}`
- https://salonstaff.com.au shows the holding page (D-37); `/privacy` and `/terms` open; with your preview
  cookie the whole site loads and `/sitemap.xml` lists jobs and salons.
- https://admin.salonstaff.com.au goes to Google sign-in first (Cloudflare Access).
- Sign up with an email code; the code arrives from Resend.
