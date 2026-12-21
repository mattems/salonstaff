# D-03 Verification: keep the verification ID, not the documents

**Status:** Accepted (2026-11-25). Identity provider replaced by Vericheck (D-25, 2026-11-29): a pass
also keeps Vericheck's signed receipt and person ID. While Vericheck is parked, the ID check is by
photos staff check (D-80, 2026-12-21): those photos sit in the private bucket until staff decide,
like certificates, then they're deleted.

**Decision.**
- **Identity:** Stripe Identity (government ID + live selfie). ID images never reach our servers. On a pass we
  keep a verification ID (`SSV-XXXX-XXXX`), the date and whether the name matched the profile, then ask Stripe
  to redact the session (deleting the images there too).
- **Right to work:** the seeker declares a basis (citizen / PR / visa), and staff check it; we keep the basis and
  how it was checked. Visa holders email their visa details from VEVO to an address of their own (My VEVO, D-08,
  built 2026-12-17); the email sits in the private bucket only until staff decide, then it's deleted, and we never
  ask for visa grant or passport numbers. (Until then visa holders gave their grant number and passport country,
  erased on decision; older checks may still show them.)
- **Qualification:** the certificate sits in a private R2 bucket only until staff decide, then it's deleted; we
  keep the qualification's title.
- Evidence for checks nobody reviews within 30 days is deleted by the daily cron.
- One exception (D-78, 2026-12-18): a VEVO email that passes everything approves itself, and is kept
  until staff double-check it, 14 days at most.
- Salons see the verification IDs and badges, never documents.

**Why.** Matt: "once verified we should not store the users verification documents, only a verification id."
It also keeps us out of holding identity documents under the Privacy Act.

**Open.** Stripe Identity checks document authenticity and the selfie; it doesn't query the Australian DVS. If
DVS matching is wanted later, swap the provider (the checks scope is provider-agnostic).
