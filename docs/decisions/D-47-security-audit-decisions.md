# D-47 Decisions from the December security audit

_2026-12-11. Matt: "fix everything" on the audit in docs/security-audit.md._

- **Salons reach people who haven't applied only with a verified ABN.** An unverified salon sees
  and writes to its applicants as before. It can't open, message or look at the number of anyone
  else (`salonAccessTo`, `salonVerified` → `needsVerifiedAbn`; 403 with a hint). Closes S-03's
  open question: a made-up ABN no longer reaches job seekers.
- **A suspended salon can't read job seekers' data** (applicants, candidates, conversations, live
  views, catch-ups, numbers) but can still open its settings, team, billing and jobs to see why.
- **Staff money and switch actions need a passkey**: a free period, credits, an ABN decision, a
  free relist and the site settings, each bound to its value. So do changes to a listing's email
  or phone, bound to the new values.
- **A job staff take down is removed**, not just closed: off the public site, saved lists and the
  sitemap; only staff can relist it. Deleting a person or salon needs a reason.
- **Referees choose whether their salon is shown** beside an endorsement (off by default).
- **The identity check asks only for the name and the age result** (D-25 updated): nothing read
  the document's type, country or expiry.
- **Invite links stay bearer links**, but accepting with a different email is recorded and the
  owners are told.
- **Turnstile still lets the app through without a token** until app attestation exists; code
  sends without an Origin are logged so abuse shows, and the per-number limits no longer let a
  stranger lock someone out of signing in.
