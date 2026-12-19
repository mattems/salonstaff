# D-08 Applicant trust at launch

**Status:** Accepted in principle (2026-11-25). **Partly built for launch (2026-12-03):** applying needs a
profile, a verified **Australian or New Zealand** mobile on the account (NZ citizens may work in Australia) and a
required tick box, "I live in Australia and have the right to work here", kept in the application's audit entry.
The ID check is optional and earns the badge. The rest (Turnstile, the line-type lookup, work rights matched per job,
My VEVO emails) is deferred until after the initial phase; it needs more thought before building (Matt). **Turnstile and the line-type lookup move to D-41** (2026-12-08), built with mobile-only sign-in for job seekers.
**My VEVO emails built (2026-12-17):** Matt chose them over checking visas ourselves with an organisation
VEVO account, which would mean asking for passport numbers and dates of birth. Addresses are
`vevo-<token>@salonstaff.com.au`, sent to the API by Email Routing's catch-all; only mail Cloudflare found
came from a Home Affairs domain is kept (docs/runbooks/my-vevo-email.md). **The first real VEVO email
(2026-12-18)** was filed and worked: From `VEVO-noreply@homeaffairs.gov.au`, DMARC passed, the visa's
details as a PDF (about 45 KB). Its subject names the visa holder and the time of the check, and is marked
`[SEC=OFFICIAL:Sensitive, ACCESS=Personal-Privacy]`. So only `homeaffairs.gov.au` is taken now. A genuine
VEVO email can still be someone else's (a friend sends theirs to your address), so the review shows the
name from the subject beside the person's profile name and warns when they differ (`vevoNameMatches`):
a hint for staff, who decide. **The PDF is read too (2026-12-18):** the Worker takes its text out
(`apps/api/src/lib/pdf-text.ts`) and `vevoDetailsOf` reads the name, when it was checked, the visa's
status, expiry and period of stay, and its work entitlements and conditions; never its document or grant
number. They're kept with the check until staff decide, and the review ticks or crosses each
(`vevoVerdicts`): a check more than 7 days older than the email is crossed, in case it's someone's old one.
**An email where everything passes approves itself (D-78, 2026-12-18)**, and staff double-check it
afterwards; anything else waits for staff.

**Decision.** At launch we keep bots, spam and ineligible applicants away from salons with basic, cheap layers. The full plan is in `docs/applicant-trust.md`.
- **Bot protection:** Cloudflare Turnstile on sign-up, profile and apply, plus caps on applications per account.
- **Australian mobile:** a verified Australian mobile is needed to apply. Twilio's line-type lookup rejects virtual and VoIP numbers, and each number can be on one account only.
- **Work rights:**
  - Seekers declare their right to work and confirm they live in Australia.
  - Each salon has a default work-rights requirement, and each job can override it.
  - `eligibilityOf` blocks the apply button when the declared work rights don't meet the job.
- **Application caps:** 10 a day and 4 an hour per job seeker to start. The numbers live in one place (`APPLY_LIMITS` in `packages/shared`) so they're easy to tune.
- **Visa holders:**
  - Work rights are checked with **My VEVO**. The visa holder emails their entitlement from Home Affairs to a unique Salon Staff address.
  - Staff confirm the conditions and give the "work rights checked" badge.
  - The email is deleted on decision, keeping only the basis and date. This replaces D-03's staff VEVO lookup by visa grant number and passport.
- **ID check:** **not required to apply at launch**. Stripe Identity stays available for an optional "ID checked" badge. Whether to require it, ask for it only when the risk score flags someone, or let salons ask for it per job is decided later, once we have real data.

**Why.** The old site was flooded by applicants who were overseas or had no work rights. An ID check doesn't stop that, because a genuine foreign passport passes. An Australian mobile plus declared work rights checked against the job does, at almost no cost or friction. Matt: "just have good basic verification for now and bot protection, mobile phone verification and work rights checking."

**Never.** No filtering or scoring on nationality, ethnicity, name, language or country of birth. Only on being in Australia and work rights.
