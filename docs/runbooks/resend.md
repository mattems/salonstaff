# Runbook: email (Resend)

1. Resend → Domains → add `salonstaff.com.au`; add the DNS records it shows in Cloudflare; wait for "Verified".
   Its MX and SPF go on the `send` subdomain, so they don't clash with Email Routing's on the root
   (first-deploy.md §3b). Add `TXT _dmarc "v=DMARC1; p=none"` too, with DMARC Management on for the
   reports (never `rua=` to `support@`: see first-deploy.md §3b); tighten `p=` once reports show only
   Resend and Cloudflare sending.
2. API key with sending access → `bunx cf workers secrets update RESEND_API_KEY --worker salonstaff-api` (in `apps/api`).
3. Sender: `EMAIL_FROM` in `apps/api/cloudflare.config.ts` (`Salon Staff <hello@salonstaff.com.au>`).

Locally every email goes to Mailpit (http://localhost:8036); no key needed.
