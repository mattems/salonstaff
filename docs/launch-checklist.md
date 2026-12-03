# Launch checklist: job seekers first

_Written 2026-12-03._ The goal is as many job seekers as possible making a profile in the app (iOS and
Android). Salons,
billing and the salon side of the app can follow. Tick items here as they're done; move anything big into
STATUS.md.

**Owner:** **M** = Matt (accounts, keys, decisions), **C** = code.

## 1. Decisions first (they change what gets built)

- [ ] **M** Applying needs a passed ID check (`eligibilityOf`, blocker `verify`), but D-08 says the ID check
      isn't needed to apply at launch. Keep it (fewer, better applicants; costs a Vericheck check each) or
      drop it for launch (more applications). Profiles don't need it either way.
- [ ] **M** What a job seeker gets on day one when there are few jobs. Today: a profile, a share link and
      the directory. "Salons can find you" isn't true yet: salons can't search or browse profiles
      (STATUS "Not done yet"). Either build a basic salon search before launch or word the app as "be ready
      when salons near you start hiring".
- [ ] **M** Android at launch too? Roughly half of Australian phones are Android. The build is ready
      (`npm run play`, play-store.md) and pushes go through Firebase (D-15); what's left is Matt's Play
      and Firebase accounts (§4b) and a test pass on a real Android phone (§5).
- [x] **M** Short links: not for launch (2026-12-03). Most links are shared from the app and the
      website, so their length doesn't matter. See §7 if that changes.

## 2. Must build before App Review (C)

- [x] **A way for Apple's reviewer to sign in** (D-28): `APP_REVIEW_EMAIL` and `APP_REVIEW_CODE`
      secrets; see testflight.md. **M:** set them before submitting, give them in the review notes.
- [x] **Report and block in conversations** (D-28, App Review 1.2): in the app and on the website,
      with a Reports queue for staff. **M:** try it in the app before submitting.
- [x] **Terms of use page** (`/terms`, 2026-12-03): a plain-English draft, linked from the site's
      footer and sign-in, the app's sign-up line and Settings → About. It says there's no tolerance
      for objectionable content and that reports are looked at within 24 hours (1.2).
      **M:** have a lawyer review it with the privacy page; decide the minimum age (the draft says 16,
      so apprentices can join); make sure someone can act on reports within 24 hours; put the URL in
      the store listings.
- [ ] **Licensed welcome video**: `apps/mobile/assets/video/welcome.mp4` is a watermarked Envato preview.
- [ ] **Directory credits** (Overture, ABS, ABR) on directory pages, before importing salons in production.

## 3. Accounts, keys and deploy (M)

Follow docs/runbooks/first-deploy.md, then each service's runbook.

- [ ] Cloudflare account and `salonstaff.com.au` nameservers.
- [ ] PlanetScale database, roles, Hyperdrive (planetscale.md).
- [ ] R2 buckets; `cdn.salonstaff.com.au` on the media bucket. Lifecycle rule (~35 days) on the private
      bucket (security audit S-15).
- [ ] Cloudflare Access on the admin portal (cloudflare-access.md).
- [ ] Secrets: `AUTH_SECRET`, Resend (domain verified: SPF, DKIM), Twilio Verify (twilio.md), APNs key
      (push-notifications.md), Apple sign-in (set-up-sign-in.md), Vericheck production keys (vericheck.md),
      `ANTHROPIC_API_KEY`, `ABR_GUID`. Google sign-in and Stripe can wait.
- [ ] Twilio geo permissions (Australia only) and a spend cap (S-04).
- [ ] `bun run deploy`; first staff member; directory import.
- [ ] Checks in first-deploy.md pass (`/readyz`, site, sitemap, admin PIN, an email code arrives).

## 4. App Store (M)

- [ ] App ID with Sign in with Apple; app record in App Store Connect (testflight.md §1).
- [ ] `npm run testflight`; internal testers.
- [ ] Listing: name, subtitle, keywords (hairdresser jobs, beauty therapist jobs, salon jobs, barber jobs…),
      description, iPhone screenshots, support URL, privacy policy URL, age rating.
- [ ] Privacy "nutrition label": contact details (name, email, phone), photos, rough location (postcode),
      identity (ID check through Vericheck), user content (messages), all linked to the account, no tracking.
- [ ] Review notes: the review account (§2), what the app does, that salons use the website.
- [ ] External TestFlight with a few real job seekers before submitting for release.

## 4b. Google Play (M), if Android launches too

Follow docs/runbooks/play-store.md.

- [ ] Play developer account for Studio 372 (D-U-N-S verified); the app created in Play Console.
- [ ] Upload key made, its four lines in `~/.gradle/gradle.properties`, a copy in the password manager.
- [ ] Firebase project: `google-services.json` in `apps/mobile/`, the three `FCM_*` secrets set.
- [ ] Google sign-in: an Android OAuth client with the app signing key's SHA-1 (optional at launch).
- [ ] `npm run play`; internal testing with a few Android phones.
- [ ] Store listing, data safety form (as Apple's privacy label), content rating, app access (the
      review account, §2), target audience 16 and over (as the terms say).

## 5. Try for real on a phone, against production (M + C)

All listed as "not yet tried" in STATUS.md:

- [ ] Sign up by SMS code (Twilio Verify), then the whole setup (name to Face ID).
- [ ] Sign in with Apple.
- [ ] Push notifications from APNs (a message from a salon, tapped open), and on Android from Firebase.
- [ ] On Android: setup, the ID check's camera screens, photo upload, Google sign-in, the back button.
- [ ] The ID check in Vericheck's native screens, approved and declined.
- [ ] Photo and portfolio upload (including HEIC from the camera roll).
- [ ] "Write with AI" against Anthropic.
- [ ] A live conversation with a salon on the website.
- [ ] The share link's preview card in WhatsApp, Instagram DMs and Facebook.
- [ ] Deleting the account from the app.

## 6. Getting job seekers in (C, after the must-haves)

Ordered by what most likely grows sign-ups:

- [ ] **Measure the funnel** before spending on it: installs (App Store Connect), sign-ups, setup finished,
      profile strength over 70%, public profiles. Daily counts on the admin Overview are enough; no
      tracking SDK.
- [ ] **Send the website's visitors to the app**: the Smart App Banner (`apple-itunes-app` meta tag) and
      "Get the app" on job, salon and home pages. Universal links (`apple-app-site-association`) so a shared
      job or profile opens in the app.
- [ ] **Profile reminders**: a push and email a day and a week after an unfinished setup, with the next
      thing to add (`profileStrength` already knows it). STATUS lists reminders as "later".
- [ ] **The post image in the app** (Instagram and TikTok), as the website draws it. Every shared profile
      is an ad for the app.
- [ ] Endorsement emails already bring referees in: make sure the endorse page ends with "Get the app".
- [ ] Jobs to look at: the directory imported, and the first salons posting (founding launch terms, D-05).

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
