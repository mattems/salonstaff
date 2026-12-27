# Launch checklist: job seekers first

_Written 2026-12-03._ The goal is as many job seekers as possible making a profile in the app (iOS and
Android). Salons,
billing and the salon side of the app can follow. Tick items here as they're done; move anything big into
STATUS.md.

**Owner:** **M** = Matt (accounts, keys, decisions), **C** = code.

## 1. Decisions first (they change what gets built)

- [x] **M** ID check to apply: **dropped for launch** (2026-12-03), as D-08 says. Instead applying needs
      a verified **Australian or NZ** mobile on the account and a tick box, "I live in Australia and have
      the right to work here". The ID check stays optional and earns the badge. **Built** (2026-12-03).
- [x] **M** Day one: **reword, don't build search yet** (2026-12-03). Salons can't search or browse
      profiles, so the app says "be ready when salons near you start hiring", not "salons can find you".
      Salon search comes next, before the salon push. **Built** (2026-12-03): the app's welcome, the
      setup's last screen and the visibility choices.
- [x] **M** Android: **launches with iOS** (2026-12-03). The build is ready (`bun run play`,
      play-store.md); what's left is Matt's Play and Firebase accounts (§4b) and a test pass on a real
      Android phone (§5).
- [x] **M** Minimum age: **16** (2026-12-03), as the draft terms say. Store age ratings and Play's target
      audience follow it.
- [x] **M** Short links: not for launch (2026-12-03). Most links are shared from the app and the
      website, so their length doesn't matter. See §7 if that changes.

## 2. Must build before App Review (C)

- [x] **A way for Apple's reviewer to sign in** (D-28): `APP_REVIEW_EMAIL` and `APP_REVIEW_CODE`
      secrets; see testflight.md. **M:** set them before submitting, give them in the review notes.
- [x] **Report and block in conversations** (D-28, App Review 1.2): in the app and on the website,
      with a Reports queue for staff. **M:** try it in the app before submitting.
- [x] **Report job ads, salons' pages and job seekers, salons blocking, and a word filter** (D-81), in
      the app. **M:** deploy the API first, then try them in the new build.
- [x] **Terms of use and privacy policy** (`/terms`, `/privacy`), finished 2026-12-03 without a lawyer's
      review (Matt's decision); no "Draft" notices. Linked from the site's footer and sign-in, the app's
      sign-up line and Settings → About. The terms say 16 and over, no tolerance for objectionable
      content, Report and Block, and that reports are looked at within 24 hours (1.2). The privacy
      policy covers what 5.1.1 and Play's data safety form ask: what's collected and why, who sees it,
      each service it goes to (and that most are in the US), the Vericheck face template (only while
      the ID check is on, D-29), cookies and analytics, how long things are kept, and deleting the
      account in the app, on the website or by email (`/privacy#delete-account` is the deletion URL
      for Play). **Matt** handles reports.
      Staff who can review reports are **emailed** when one comes in (built 2026-12-03).
      **M:** the URLs in both store listings (privacy policy URL, and Play's account deletion URL);
      the App Store privacy label and Play's data safety form to match `/privacy` (§4, §4b); the
      PlanetScale database in Sydney, as the policy says.
- [ ] **Licensed welcome video**: `apps/mobile/assets/video/welcome.mp4` is a watermarked Shutterstock preview (`docs/media/3893850543-preview.mp4`, its 3–18 s; tried 2026-12-09).
      **M** (2026-12-03): keep it for now, licence it before release and swap the file in.
- [x] **Directory credits** (Overture, ABS, ABR): on `/data-sources`, linked from the website's footer, with their licences (2026-12-03; own page since D-69).

## 3. Accounts, keys and deploy (M)

Follow docs/runbooks/first-deploy.md, then each service's runbook.

- [x] New Cloudflare account for Salon Staff (D-01); its ID in each `wrangler.jsonc` and `.envrc`.
- [x] The zone in the new account (nameservers `maisie`/`peter` at the `.au` registry, domain with AWS);
      the account API token in 1Password, loaded by `.envrc` (2026-12-06).
- [x] Workers Paid (first-deploy.md §1, 2026-12-06).
- [x] Email Routing (`support@`, `hello@`, `appreview@`), Resend's records and DMARC, the www redirect
      (first-deploy.md §3b). Done 2026-12-06: Email Routing on (MX, SPF) with `support@` and `hello@`;
      Resend's records; DMARC `p=none`. 2026-12-17: the reports went to `support@` too, and Gmail throttled
      the reports forwarded from the domain; since 2026-12-19 `rua=` is DMARC Management's address
      alone. Tried 2026-12-19: mail to `support@` and `hello@` and the contact form arrive in Gmail
      (Google's retries of the old reports still fail, and stop on their own). `appreview@` set up and
      Resend showing the domain Verified (2026-12-19). The www redirect (301, keeps the path and
      query) is on. 2026-12-12: DMARC Management on, and `/.well-known/security.txt` served (Contact
      `support@`; renew its Expires date in the dashboard before it passes). Bot Fight Mode stays off (D-58).
- [x] My VEVO (D-08): Email Routing's catch-all → Worker `salonstaff-api`, then a test with a real VEVO
      email from someone on a visa (runbooks/my-vevo-email.md). Worked 2026-12-18.
- [ ] DMARC to `p=quarantine` once DMARC Management shows only Resend sending as the domain
      (first-deploy.md §3b), then `p=reject`.
- [x] PlanetScale database, roles, Hyperdrive (planetscale.md, 2026-12-06): `salonstaff-production` in AWS Sydney, Postgres 18, single node PS-5 (consider high availability before launch); Hyperdrive connects as the read/write-only app role, caching off; the migrator URL loads from 1Password via `.envrc`.
- [x] R2 (2026-12-06): `salonstaff-media` and `salonstaff-private` in Oceania, no `r2.dev` access;
      `cdn.salonstaff.com.au` on the media bucket (TLS 1.2+); the private bucket expires objects after 35
      days (security audit S-15).
- [x] Cloudflare Access on the admin portal (cloudflare-access.md): team `salonstaff`, Admin application with a `Staff` email policy; team domain and AUD in `apps/api/wrangler.jsonc` (2026-12-06).
- [x] Holding page on `salonstaff.com.au` until the website is finished (D-37, built 2026-12-06).
      **M:** set `HOLDING_PREVIEW_KEY` (first-deploy.md §5).
- [x] Secrets: `AUTH_SECRET`, Resend (domain verified: SPF, DKIM), Twilio Verify (twilio.md), APNs key
      (push-notifications.md), Apple sign-in (set-up-sign-in.md), Vericheck production keys (vericheck.md;
      later: the ID check is off at launch, D-29),
      `ANTHROPIC_API_KEY`, `ABR_GUID`. Google sign-in and Stripe can wait.
      Set (2026-12-07): `AUTH_SECRET`, `RESEND_API_KEY`, `ABR_GUID`, Twilio (the "Salon Staff Production"
      subaccount; an SMS sign-in against production works), and the website's `HOLDING_PREVIEW_KEY`.
      Also set: `ANTHROPIC_API_KEY`, and the APNs and Apple keys (pushes and Apple sign-in work from TestFlight).
      Since then Google sign-in, Firebase and Stripe (live). Left: Vericheck's live key, once the ID check is
      turned on (D-29).
- [ ] Twilio geo permissions (Australia, and New Zealand for SMS) and a spend cap (S-04). Geo permissions set 2026-12-07. **M:** the spend cap.
- [x] Twilio sender ID `SalonStaff` registered for Australia (ACMA's register, up to 15 business days;
      submitted 2026-12-07). Until it's approved, codes come from Twilio's `TWVerify` without our name.
      Once approved: select it in the Verify service, and consider it as `TWILIO_FROM` (twilio.md).
      Approved and selected in the Verify service (2026-12-19).
- [ ] `bun run deploy` (first run 2026-12-06; the script now builds the website for production); first
      staff member; directory import. Deployed again 2026-12-19 with everything through D-78; the first
      staff member is in. **M:** the directory import.
- [x] Checks in first-deploy.md pass. 2026-12-06: `/readyz` ok, the holding page and the paths that stay
      open, robots, security headers, admin behind Access. 2026-12-19: the preview cookie (whole site,
      sitemap) and an email code arriving.

## 4. App Store (M)

The words and answers are drafted in [store-listing.md](store-listing.md) (2026-12-19).

- [ ] App ID with Sign in with Apple; app record in App Store Connect (testflight.md §1).
- [ ] `bun run testflight`; internal testers.
- [ ] Listing: name, subtitle, keywords (hairdresser jobs, beauty therapist jobs, salon jobs, barber jobs…),
      description, iPhone screenshots, support URL, privacy policy URL, age rating.
- [ ] Privacy "nutrition label": contact details (name, email, phone), photos, rough location (postcode),
      user content (messages, and Customer Support for the Contact us form, D-66), all linked to the
      account, no tracking. No identity data while the ID check is off (D-29); add it before turning
      the check on.
- [ ] Review notes: the review account (§2), what the app does, that salons use the website.
- [ ] External TestFlight with a few real job seekers before submitting for release.

## 4b. Google Play (M), if Android launches too

Follow docs/runbooks/play-store.md; the listing and App content answers are in
[store-listing.md](store-listing.md).

- [x] Play developer account for Studio 372 (D-U-N-S verified); the app created in Play Console.
- [x] Upload key made at `~/keys/salonstaff-upload.jks`, its password and a copy in the 1Password item "Salon Staff Upload Key (Google)" (play-store.md §1).
- [x] Firebase project: `google-services.json` in `apps/mobile/`, the three `FCM_*` secrets set.
- [x] Google sign-in: an Android OAuth client with the app signing key's SHA-1 (optional at launch).
- [ ] `bun run play`; internal testing with a few Android phones. Released to Internal testing 2026-12-07 and installed from Play on Matt's phone; connecting Google works there (it needed the consent screen published and an Android client for Play's older-Android key, play-store.md §3).
- [ ] Store listing, data safety form (as Apple's privacy label, the Contact us message included),
      content rating, app access (the review account, §2), target audience 16 and over (as the
      terms say).

## 5. Try for real on a phone, against production (M + C)

All listed as "not yet tried" in STATUS.md:

- [x] Sign up by SMS code (Twilio Verify), then the whole setup (name to Face ID). Worked 2026-12-19.
- [x] Sign in with Apple (2026-12-07, TestFlight), and Google on iPhone and Android. Registered for
      Apple's private email relay (set-up-sign-in.md, Apple step 5).
- [x] Push notifications from APNs (a message from a salon, tapped open), and on Android from Firebase. Both worked 2026-12-19.
- [x] On Android: setup, the ID check's camera screens, photo upload, Google sign-in, the back button.
      Worked 2026-12-19 (the ID check's screens wait until it's turned on).
- [ ] The ID check by photos (D-80): send them from the app (camera and photos) and the website,
      approve one and reject one in the admin's Checks. Then release the app with it, update the
      privacy label and data safety form, and turn it on.
- [ ] The ID check in Vericheck's native screens, approved and declined: once Vericheck is back (D-25).
- [ ] With the ID check off (the default): it isn't on Verification in the app or on the website.
- [x] Photo and portfolio upload (including HEIC from the camera roll). Worked 2026-12-19.
- [x] "Write with AI" against Anthropic. Worked 2026-12-19.
- [x] A live conversation with a salon on the website. Worked 2026-12-19.
- [ ] The share link's preview card in WhatsApp, Instagram DMs and Facebook.
- [ ] Deleting the account from the app.

## 6. Getting job seekers in (C, after the must-haves)

Ordered by what most likely grows sign-ups:

- [ ] **Measure the funnel** before spending on it: installs (App Store Connect), sign-ups, setup finished,
      profile strength over 70%, public profiles. Daily counts on the admin Overview are enough; no
      tracking SDK.
- [ ] **Send the website's visitors to the app**: the Smart App Banner (`apple-itunes-app` meta tag) and
      "Get the app" on job, salon and home pages. Universal links and Android app links are built
      (D-67: emails' links and shared jobs open in the app; the job seeker's sign-in offers the app);
      the Android fingerprints are in packages/shared/src/app-links.ts, deployed 2026-12-19; **M:**
      Recheck on Play Console's Deep links page, then new builds.
- [ ] **Profile reminders**: a push and email a day and a week after an unfinished setup, with the next
      thing to add (`profileStrength` already knows it). STATUS lists reminders as "later".
- [ ] **The post image in the app** (Instagram and TikTok), as the website draws it. Every shared profile
      is an ad for the app.
- [ ] Endorsement emails already bring referees in: make sure the endorse page ends with "Get the app".
- [ ] Jobs to look at: the directory imported, and the first salons posting (free while "Free job listings" is on, D-32).

## 7. Short links (not for launch)

Decided 2026-12-03: links are mostly shared from the app and the website, so a short address isn't
worth it yet. The notes below are for if salons start printing them (QR codes, window stickers).

**Salon pages:** keep `/salons/{state}/{suburb}/{salon}` as the one real address (D-07: it's what Google
ranks). A short link can redirect to it, e.g. `salonstaff.com.au/s/{code}` for printed QR codes and
Instagram bios. Not `id.salonstaff.com.au/{id}`: a second host does nothing a path can't, splits search
ranking and needs its own Worker route and cookies.

**Job seeker profiles:** `/p/{10 characters}` is already short but means nothing. An optional handle reads
better in a bio: `salonstaff.com.au/@jess.colour`. Only for public profiles, chosen by the person, the old
code still works. It does weaken D-13's "can't be guessed", so it needs a decision record. Also check
whether `salonstaff.au` is free: `salonstaff.au/@jess.colour` is shorter still.
