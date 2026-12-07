# Runbook: rotate a secret

| Secret | Where | How |
|---|---|---|
| `AUTH_SECRET` | API Worker | `wrangler secret put AUTH_SECRET --env production`. Signs everyone out. |
| `RESEND_API_KEY`, `TWILIO_*`, `STRIPE_*`, `GOOGLE_*`, `APPLE_*`, `ABR_GUID` | API Worker | Make a new one at the provider, `wrangler secret put …`, then revoke the old one. |
| Database `app` role password | Hyperdrive | PlanetScale → reset password → `wrangler hyperdrive update <id> --connection-string=…` |
| Database `migrator` role password | Your machine only | Reset in PlanetScale; use the new URL next time you run `bun run deploy`. |
| `HOLDING_PREVIEW_KEY` | Website Worker | `wrangler secret put HOLDING_PREVIEW_KEY --env production` from `apps/web`; open `/?preview=<new key>` again. Old preview cookies stop working. |
| Cloudflare API token (`salonstaff-deploy`) | 1Password, read by `.envrc` | Cloudflare → Manage Account → Account API Tokens → Roll; save the new value over the old one in 1Password; `direnv reload`. |
| App Store Connect API key ("Salon Staff releases") | 1Password document, read by `npm run testflight` | App Store Connect → Users and Access → Integrations → App Store Connect API: make a new Admin key, upload its `.p8` to 1Password, put its ID and the document's reference in `.envrc` (`ASC_KEY_ID`, `ASC_KEY_OP`), `direnv reload`, then revoke the old key. |

Run `wrangler` commands from `apps/api`. Type secrets into your own terminal, never into chat or files.
