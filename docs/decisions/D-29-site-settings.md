# D-29 Site settings, and the ID check off at launch

**Status:** Accepted (2026-12-03). The ID check's switch got a method beside it, photos staff
check or Vericheck (`idCheckMethod`, D-80, 2026-12-21).

**Decision.**
- **Off at launch:** the optional ID check (Vericheck, D-25) isn't offered until Vericheck is ready
  (Matt: "skip it for now, I'll add it once the tool is up and running better"). Nothing needs it:
  applying needs a verified mobile (D-08).
- **A switch in the admin portal:** Settings → "ID checks (Vericheck)", owners only
  (`settings:manage`). Each change is audited (`settings.changed`, before and after).
- **Stored** in `site_settings` (key, JSON value; migration 0019). A key with no row has its
  default from `SITE_SETTING_DEFAULTS` in `packages/shared` (`idCheck: false`). Read with
  `siteSettings(db)`; changed only through `backOffice(db).settings.set`.
- **Reported** as `features` on `GET /v1/me`, and at `GET /v1/site/features` for public pages.
  Admin: `GET`/`PATCH /admin/v1/settings`.
- **While it's off:**
  - The website's Verification page and the app's Verification screen leave out the ID check,
    unless the person already has one. So do the profile's list of checks and the applicants'
    "ID verified" filter. The app's verification badge (profile and apply screens) shows only the
    right to work: "Right to work checked" once it passes, "Not verified yet" before (2026-12-07).
  - Profile strength leaves the identity part out and scales the rest up to 100
    (`profileStrength`'s `idCheckOffered`).
  - The privacy policy leaves out Vericheck and the face template; the terms leave out the
    "ID verified" badge.
  - Deployed, `POST /v1/me/checks/identity` answers 503. Locally it still runs, for tests and
    the mock page.

**Before turning it on:** Vericheck's live key (vericheck.md); the consent line on both ID check
screens (what the face template is, for whom, how long, how it's deleted); the App Store privacy
label and Google Play's data safety form to include identity. The app picks up the switch the next
time it loads the account, without a release.

**Why.** Vericheck is Matt's own service and not hosted yet. A switch lets it go live without a
deploy or an app release, and keeps the policy pages true either way.
