# D-80 The ID check by photos, checked by staff

**Status:** Accepted and built (2026-12-21). Not deployed yet; the ID check stays off (D-29) until
Matt turns it on. Amends D-03 (ID photos reach us, until staff decide), D-25 (Vericheck is parked)
and D-29 (the switch gets a method).

**Problem.** Vericheck isn't ready, so the ID check has been off since launch prep (D-29). Matt:
"park vericheck for now ... can we just have the user upload front and back of license or ID card
and then we verify and then manually approve within the salonstaff admin?"

## Decision

- **What they send:** a photo of the front of their ID (a driver licence, passport or photo card)
  and a selfie holding the same ID. Not the back: staff can check nothing on it, and in some states
  it has the card number. They may cover the licence or card number: nobody can check it without
  the DVS, and we don't want it.
- **Who decides:** staff, in the admin portal's Checks, with both photos side by side and a
  checklist: the name is theirs (a shortened first name is fine), the selfie is the same person as
  the ID's photo, they're holding the same ID, it's a current licence, passport or photo card, and
  they're 16 or older (the terms' minimum). Approve stays off until staff tick every item, so a pass
  keeps `nameMatched: true`. Reject with a listed reason (`CHECK_REJECT_REASONS.identity`) or Other: the
  person is told it, by email and push, and on Verification.
- **What's kept (D-03 bends here):** the photos sit in the private bucket, like certificates, only
  until staff decide. They're deleted on the decision, when the account is deleted or its checks
  reset, and after 30 days undecided (the check then fails). We keep what an ID check always kept:
  the verification ID, outcome, date and that the name matched. Never a document number, birth date
  or address. Opening a photo is audited (`check.document_viewed`).
- **Files:** JPG, PNG or WebP, 8MB each. Not HEIC, which staff's browser can't show (the website's
  picker turns an iPhone's photo into a JPG, and the app saves JPGs).
- **Limits:** one waiting at a time, and 3 sent a day deployed (`LIMITS.identityChecksPerDay`).
- **The switch:** `idCheckMethod` (`manual` or `vericheck`, default `manual`) beside `idCheck` in
  Settings. Deployed, `POST /v1/me/checks/identity/photos` works only while the ID check is on and
  by photos; `POST /v1/me/checks/identity` (Vericheck) only while it's on and by Vericheck. An app
  from before this asking for Vericheck is told to update.
- **The words follow the method:** the privacy policy, the terms and How we verify (website and app)
  describe whichever is on. The app's photo permission mentions sending ID.

## Why

A person checking two photos is the cheapest way to offer an "ID verified" badge now: nothing per
check, and it reuses the certificate flow. Vericheck can take over later with a switch.

## What it doesn't do

- **It can't spot a good fake.** Only a DVS check against the issuer's records can
  (`docs/idmatch-research.md`). It does stop someone sending a photo of another person's ID, unless
  that person helps them: the selfie must match.
- **It's the riskiest data we hold**, even for days. It stays in the private bucket, is seen only by
  staff behind Cloudflare Access, and goes on the decision, as the OAIC's guidance asks (collect ID
  only when needed, destroy it once the purpose is met). Not legal advice: have the privacy wording
  read before turning it on.
- No face template: staff compare by eye, so nothing is kept to match faces later, unlike Vericheck.

## Before turning it on

1. Deploy (migration 0038 adds `seeker_checks.selfie_key`).
2. Release the app with the photo step: an older app only knows Vericheck and would be told to
   update.
3. Update the App Store privacy label and Google Play's data safety form
   (`docs/store-listing.md`).
4. Settings → ID checks: How is **Photos, checked by staff**; then turn it on.
