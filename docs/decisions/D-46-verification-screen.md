# D-46 The Verification screen in the style guide, and How we verify

**Status:** Accepted (2026-12-11). In the app only; not yet released.

**Decision.**
- **Verification screen** (`app/(app)/verification.tsx`). It opens with how far along they are in
  the serif ("2 of 3 verified", or "You're *verified*"), a line on what salons see, and a "How we
  verify documents" link; the shield banner is gone. Each check (`VerificationStep`) is a white card
  with a soft shadow (a hairline at night), its status pill centred with the title. Until a check
  passes its icon is ink on the rose tile; once passed, a green tick. Certificates can come from
  the camera, photos or files.
- **How we verify** (`app/(app)/how-we-verify.tsx`, a pushed screen with a serif title). One section
  per check: what you send, who checks it, and what is deleted or kept. Then two tiles: what salons
  see (sage) and the 30-day deletion and what we never judge on (rose). The identity section shows
  only while the ID check is offered (D-29), as on the Verification screen.
- **The words follow D-03, D-08 and D-25**, and the privacy policy on the face template. Change
  the app screen and the web page together when those change.

**Why.** Matt wanted the screen to look better, in the style guide, and a way for people to read how
their documents are checked and handled before they send them.

- **On the website** the same words are a public page, `/how-we-verify` (plain shadcn, like the
  privacy policy), linked from the Verification page's intro and the footer. It stays open while
  the site shows its holding page (D-37), like `/privacy` and `/terms`.
