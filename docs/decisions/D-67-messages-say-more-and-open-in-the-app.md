# D-67 Message emails say more, links open the app, and sign-in asks who you are

**Status:** Accepted (2026-12-13). Built; deployed 2026-12-19. App links need new builds of the app;
the two values only Matt has (below) are in.

**Problem.** The email a job seeker got when a salon wrote to them said "Someone from Salon Studio
372", the message and a Reply button: not which job, where the salon is, or where their
application stands. Its link opened the website even with the app on the phone (and while the
holding page is on, the website isn't there for them, D-37). The website's sign-in went straight
to the job seeker's mobile form, while the app asks first whether you're looking for work or
hiring; and job seekers are better off in the app.

## Decision

- **A salon's message email says what it's about** (`salonMessageNotice`, apps/api): "Matt from
  Salon Studio 372 sent you a message", a line saying which application it's about, the message set
  apart as a quote, then Salon (name, suburb), Job (linked to the ad while it has a page), Where
  (when it isn't the salon's suburb), You applied, and Your application (its status). The job is
  the one the message names; else, with one application to the salon, that one; else every job
  they applied for, with each status; with none, "found your profile". With no sender name it's
  the salon's name alone, never "Someone from". The push stays short: who, and the message.
- The salon's "X replied" email gets the same quote, and says which salon and job.
- **Notices can say more by email than by push:** `Notice.email` (title, body, quote, details);
  `noticeEmail` renders the quote and labelled rows, plain, as the contact email (D-66).
- **Website links open the app when it's on the phone:** iOS universal links and Android app links
  for the pages the app has a screen for (`APP_LINK_PATHS` in packages/shared): `/inbox`,
  `/applications…`, `/account/endorsements`, a salon's conversation (`/employer/messages?salon=…&with=…`)
  and job (`/employer/sln_…/jobs/job_…`), and job ads (`/jobs/<state>/<suburb>/<slug>`). Not
  sign-in, claims, invites, billing, listings or the ID check's return page. The website serves
  `/.well-known/apple-app-site-association` and `/.well-known/assetlinks.json` from that list
  (open while holding, D-37). The app claims `salonstaff.com.au` (`associatedDomains`, Android
  `intentFilters` with the same paths, in app.json); `+native-intent` sends such a link to a new
  `/open` screen, which goes on to its screen as a tapped push does (`destinationOfUrl`, shared
  with pushes), home for the other kind of account, or the in-app browser for a page the app
  hasn't got. Signed out, the app opens at its welcome screen.
- **Sign-in asks first, in the style guide** (Matt, 2026-12-13: it joins `publicFrame`, D-63):
  "Welcome to Salon Staff" in the serif, then the home page's two tiles, Looking for work (rose)
  and Hiring for a salon (sage), as the app's front door asks. `?as=seeker` is the job seeker's:
  "Get the Salon Staff app" with the official App Store and Google Play badges (Matt, 2026-12-13:
  Apple's black SVG from developer.apple.com and Google's PNG from play.google.com, unchanged, in
  `apps/web/src/assets/badges/` so browsers never contact Apple or Google; `StoreBadges` shows both
  48px high, cropping the clear space Google's PNG has round its badge), then a white sheet, "Or sign in on the website", with their mobile and Lost your number?
  `?as=employer` is "Salon sign in": Google and Apple as soft pills, then a code by email. Fields
  are the contact form's (`BrandField`, `BRAND_INPUT` in `components/brand/field.tsx`, now shared).
  Links that are only for job seekers (Sign in to apply, Make your profile, their pages' sign-in
  redirect, the security email) go straight to `?as=seeker`; the header's Sign in asks.

## Matt

- App Store ID 6843852861 (`APP_STORE_ID` in packages/shared/src/app-links.ts), from Matt.
- **Android signing keys' SHA-256 fingerprints** (Play Console → App integrity → App signing: the
  app signing key's, and the upload key's to try `--apk` builds) into
  `APP.androidCertFingerprints`: added 2026-12-19, after Play Console warned that 14 deep links
  weren't verified. Until a website with them is deployed, Android opens these links in the browser.
- New builds of the app (`bun run testflight`, `bun run play`): the links are native config. Xcode
  adds Associated Domains to the App ID itself (automatic signing).
- Resend's click tracking must stay off: a link rewritten to Resend's domain doesn't open the app.

## Not done

- Remembering the link while signed out, to open it after signing in.
- The Smart App Banner and "Get the app" on the public pages (launch-checklist §6).
