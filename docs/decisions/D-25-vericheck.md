# D-25 Vericheck for ID checks

**Status:** Accepted (2026-11-29). Replaces Stripe Identity in D-03. **Off at launch** (D-29,
2026-12-03): a switch in the admin portal's Settings turns it on once Vericheck is ready.
**Parked** (D-80, 2026-12-21): the ID check is by photos staff check until then; Settings' "How"
picks Vericheck again.

**Decision.**
- **Who and when:** job seekers, at the existing ID check: the Verification screen (website and
  app), and a passed check is still needed to apply. Nothing changes at sign-up.
- **Provider:** Vericheck, Matt's own identity service (`~/www/vericheck`), through its server SDK
  (`@vericheck/server`, a file dependency of `apps/api`). The API key stays in the API; the
  website gets Vericheck's capture page (`url`), the app a one-off `captureToken` for Vericheck's
  React Native screens. Stripe Identity is removed. Locally, without a `VERICHECK_KEY`, the mock
  page still stands in.
- **What a session asks for:** `{ name: true, age_over: 18 }`: the name (compared with the
  profile, D-16) and whether they're 18 or over. Never the document number, birth date or the
  document's details (dropped 2026-12-11: nothing read them).
- **Remembered:** `remember: true`, so a selfie-only re-check (`kind: "reverify"`) can be done
  later and Vericheck can flag the same face on two accounts. We keep its `person_id` on the
  check. Before an account is deleted, or staff reset someone's checks, the API asks Vericheck to
  forget each person ID; if Vericheck can't be reached, nothing is deleted.
- **What we keep:** on the identity check row, as before, the verification ID (`SSV-…`), outcome,
  date and `nameMatched`; and now Vericheck's signed **receipt** (a JWS) and the **person ID**.
  The session's `reference` is our user ID, never an email or name.
- **Results** arrive by webhook (`POST /v1/webhooks/vericheck`, Standard Webhooks signatures).
  Each delivery ID is handled once (`webhook_events`). An approval's receipt is checked against
  Vericheck's signing keys and our app ID before the check passes.
- **Test keys** (`vck_test_…`) work only locally: deployed, the API refuses to start a check with
  one and ignores test-mode webhooks, since a test pass proves nothing.

**Why.** Matt is building Vericheck for his projects; Salon Staff is its first user. It keeps ID
images off our servers as Stripe did, and its receipt is proof we can re-check without asking
again.

**Consequences.**
- The receipt holds what the session asked for: the name on the document and the age result, signed by Vericheck. That's more than D-03's "verification
  ID only": it's kept so a pass can be proved. It's never shown to salons or sent to the website or
  app.
- Salons still see only the badge and verification ID.
- `possible_duplicates` in the receipt isn't acted on yet.
