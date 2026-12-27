# Status

_Last updated: 2026-12-27_

## Where things stand

Rebuilding on Cloudflare (Workers + PlanetScale) with the foundations from kaybee (decision D-01).
The earlier Next.js version was replaced; its behaviour is being carried over.

**Deployed 2026-12-27:** everything on `main` through the App Review fixes (#148), migration 0039
included. The same day's app went to TestFlight (202612270609) and Play's Internal testing (263610610).
The website still shows its holding page (D-37); the ID check is on (below).

**App Store (2026-12-27):** Apple answered the first submission with "Information Needed" (2.1). The
reply, the Notes text, the recording's shot list and the gaps to fix first are in
[app-review.md](app-review.md). Nothing is sent yet. Four gaps are fixed and live (below); the
ID check switch is left. The welcome video stays for this release and is replaced in the next one. Both review accounts are filled in
in production: Salon Studio 372 (Moonee Ponds, four jobs) and Jess Harper. Found on the way: the ID check
is on in production, though it was meant to be off (D-29); seven old test jobs were still live there (gone the same day); and the website's
"This is how salons see you" shows the least pay you'd take, which salons aren't sent.

### Built
- For App Review (2026-12-27, Matt), deployed and uploaded that day; migration 0039. API tests cover the reports, blocks and filter. The app's part was tried in the iOS Simulator as a
  job seeker and a salon (light); not on a phone or Android.
  - Report on job ads, salons' pages and job seekers, salons can block a job seeker, and a word filter
    (D-81). The admin's Reports page shows every kind.
  - Setup offers Delete account (a job seeker's steps until the profile is saved, a salon's first two),
    and a salon can skip adding its salon.
  - The app has no buttons to the holding page. Share on a salon's own job comes back by itself once the
    website is open (`useSiteOpen`).
  - "Write with AI" names Anthropic and asks first; "Catch me up" is off in the app (D-26, D-30).
- New store screenshots (2026-12-26, Matt): a headline over the app in a plain frame, one brand
  colour a panel, after AppScreens' "Veya" template. Eight for each store in `apps/mobile/store/`
  (`ios-medium/`, `ios/`, `android/`), rendered from `screenshots.html` by
  `apps/mobile/scripts/store-screenshots.mjs`; the plain captures are in `captures/`. Not uploaded.
  Verification and a job's applicants were retaken the same day, so all eight match the app
  (docs/store-listing.md, Screenshots).
- The app's Settings → Help is two rows (2026-12-26, Matt): "Visit help docs" (the website's
  `/help`) and "Contact support" (the contact form, D-66). "Email support", "How we verify
  documents" and the caption under them are gone: the address is under the contact form, and How we
  verify is on the job seeker's Verification screen and the help page. Typecheck passes; not seen
  on a phone or simulator yet. Uploaded 2026-12-26 to TestFlight (202612260619) and Play's Internal
  testing (263600619).
- The app's Visibility and sharing: the page styles' section is now "Your resume", and each
  style has a Preview link that opens the share page in that style over the app without choosing
  it (`?style=`, as the website's Preview does) (2026-12-21, Matt). It replaces the one "See your
  page" button. `RadioList` takes an `action` for this; screen readers get it as an action of the
  row. The website's section is renamed to match. Seen in the iOS Simulator, light and dark.
- The app's verification score bar runs red to green (2026-12-21, Matt): the fill is the app's
  danger, warning and success colours spread over the whole bar, so a low score shows only red
  and a full one reaches green (`ProgressBar`'s `gradient`, React Native's own `linear-gradient`;
  6pt tall so the colour reads). Everywhere `VerificationScore` is: the job seeker's Verification,
  and a salon's view of an application and a profile. Seen in the iOS Simulator, light and dark.
- The app's Applicants tab tidied (2026-12-21, Matt). A row's photo is smaller (32pt) and starts
  at the row's edge: unread replies are a dot on the photo, not a gap kept beside it. The
  verification score is left off the rows for now (Matt: too much); the application still shows
  it. A score ring was tried and kept, unused, for later (`components/score-ring.tsx`: the number
  in a ring filled as far as the score, drawn with views as there's no SVG in the app). The job's
  own applicants use the same row. The filters are one row of two dropdowns, the stage with its
  count (counts for every stage in the sheet) and, on several salons, which one (`SelectSheet`, as
  on Jobs). Seen in the iOS Simulator in light and dark; not yet tried on Android.
- The app's pull to refresh is a small round badge with the spinner in it (2026-12-21, Matt), as
  Android draws it. On iOS the native spinner is hidden and a `RefreshBadge` just above the content
  is uncovered by the pull and stays while refreshing (`components/pull-to-refresh.tsx`). Android's
  circle is the surface colour, so it's dark at night. Every screen with pull to refresh uses it.
  Typecheck and lint pass; seen in the iOS Simulator in light and dark (Jobs, Applications,
  Profile). Not yet tried on Android.
- Admin: approving a check needs every item on its checklist ticked (2026-12-21, Matt). In the Checks
  review panel, everything without a green tick is a box staff tick once they've checked it,
  red crosses included (a VEVO name that's only shortened, say); Approve stays off until they're
  all ticked. Ticks are only in the panel, not stored. Reject and the double-check panel are
  unchanged. Tests in `review-checklist.test.tsx`; Matt tried it locally.
- The ID check by photos (D-80, 2026-12-21; not deployed, and off until Matt turns it on). Vericheck
  is parked. Job seekers send a photo of the front of their ID and a selfie holding it (website and
  app: `POST /v1/me/checks/identity/photos`); staff check them side by side in the admin's Checks,
  with a checklist (name, face, holding it, current, 16 or older) and listed reasons to reject. The
  photos sit in the private bucket only until the decision (or 30 days); a pass keeps the
  verification ID and that the name matched. Settings has "How" beside the ID check's switch
  (`idCheckMethod`: photos or Vericheck). Privacy policy, terms and How we verify (website and app)
  follow the method that's on. Migration 0038 (`seeker_checks.selfie_key`). Tests in
  `checks.test.ts` and `settings.test.ts`. Tried locally on the website and in the admin (send, reject,
  send again, approve, both emails), and in the app on the iOS Simulator (photos from the library;
  the camera needs a real phone).
- Three fixes from the 2026-12-20 pentest (2026-12-21, `docs/security-audit.md`). CORS sends
  `Access-Control-Allow-Credentials` only alongside an allowed origin (Hono's `cors` sent it to
  any). Deployed, `/v1` gives only its name and version, not `environment` or the docs links. A
  401 carries `WWW-Authenticate: Bearer`. Tests in `pentest.test.ts`; lint, typecheck and the
  API's tests pass. Deployed 2026-12-21 and checked against the live API.
- Cloudflare Access on the admin portal signs in with Google (2026-12-20, from a pentest). Was
  an emailed one-time PIN, so the portal was only as safe as the inbox. Now Google only, a
  policy that also requires the Google login method, and 12-hour sessions (were 24). Set in the
  dashboard, no code change: `docs/runbooks/cloudflare-access.md` describes it.
- The API reference is local only (D-79, 2026-12-20). `/docs` and `/v1/openapi.json` are 404s
  wherever `isLocal` isn't true, and `/v1` doesn't link to them there. Locally nothing changes
  (http://localhost:8890/docs). Pentest tests cover both.
- Packages updated (2026-12-20): every workspace to the newest release in its range (cf 1.2.0,
  Hono 5.0.3, Stripe 23.4, Biome 2.6.11, TypeScript 7.1, Vite 8.4.4, the Cloudflare plugins),
  better-auth 1.7.31, and the app to Expo SDK 58's expected versions (`npx expo install --fix`:
  expo 58.1.4, expo-router 58.1.1, expo-notifications 58.1.12, @expo/ui 58.2, worklets 0.13.3).
  Biome 2.6.11 rewraps some union types (8 files). Left: Vitest 5 (a major). `bun run ci` passes.
  Already there, not from this: `expo lint`'s set-state-in-effect in `src/lib/salons.tsx`, and
  expo-doctor's missing `expo-asset` peer (for expo-audio) and duplicates via the linked Vericheck SDK.
  The app's native packages changed, so a new dev build is needed locally.
- A referee who's happy to be contacted must give a phone (2026-12-20, a referee's feedback). On
  `/endorse/…`, ticking "Salons they apply to may contact me" makes "Your phone" required;
  `endorsementSchema` refuses the box without one ("Add your phone so salons can contact you"),
  so the API does too. Table tests in `schemas.test.ts`, and the API's endorsement test. The app's
  salon side now shows them too, as the website does: "Happy to be contacted: email · phone" under
  the endorsement (tappable), only for a salon with an application from them that isn't withdrawn,
  and only if the referee agreed (the API's `candidate`). Not tried on a phone yet.
- A malformed App Review secret no longer takes the API down (2026-12-20). On 2026-12-20 an
  `APP_REVIEW_MOBILE` not in `+614…` form made `reviewAccount` throw from the auth config, which
  every request that reads the session builds, so production answered 500 everywhere but routes
  like `/v1/site/features` until it was set again. Now a malformed setting turns both review
  accounts off and logs `app_review_misconfigured` (the setting's name, never its value); tests
  cover a bad code and a bad mobile (D-28, testflight.md).
- My VEVO: an email that passes everything approves itself (D-78, 2026-12-18). Read from its PDF,
  checked in VEVO within 7 days, their name, a visa in effect and unlimited work: verified at once,
  and they're emailed as when staff approve. Staff double-check it in Checks → Double-check (Looks
  right, or Unverify…), and its email is kept until then, 14 days at most (the daily clean-up then
  deletes it and the approval stands). Anything else waits for staff as before.
- My VEVO: the PDF is read (2026-12-18). The Worker takes the text out of a VEVO email's PDF
  (`apps/api/src/lib/pdf-text.ts`; it's Apache FOP, plain Helvetica, so no PDF library) and
  `vevoDetailsOf` reads the name, when it was checked, visa status, expiry, period of stay, work
  entitlements and conditions, never the document or grant number. Kept in the check's `vevo` until
  staff decide. The review checklist ticks or crosses each (`vevoVerdicts`): checked within 7 days
  of the email, visa in effect, unlimited work (limited is left to staff with its conditions), the
  name from the PDF. A PDF that can't be read logs `my_vevo_unread` and is left to staff, as before.
- Admin: the Checks review panel is wider and says less (2026-12-18). Instead of paragraphs, a
  checklist: a green tick for what's passed (sent by Home Affairs, the VEVO name matches), a red
  cross for what hasn't (the name is someone else's), an empty circle for what staff look at in the
  email (visa current, lets them work). Empty fields, the VEVO sender and (once its name is read)
  the subject are no longer listed. The Checks, Reports and Claims panels were stuck at 384px: the
  sheet's own width rule outranked theirs; they're now up to 672px. Their padding is even too: the
  body has 16px all round, and their detail rows line up with the headings and the header
  (`DetailList flush`) instead of sitting 16px further in.
- My VEVO: the first real VEVO email worked (2026-12-18). It came from
  `VEVO-noreply@homeaffairs.gov.au`, passed DMARC and had a PDF, so only `homeaffairs.gov.au` is
  taken now (`HOME_AFFAIRS_DOMAINS`), not Home Affairs' older domains. Recorded in D-08 and the runbook.
  - **Name check:** the Checks review shows the name from the VEVO email's subject ("VEVO Visa
    Details Check for <NAME> as of …") beside the person's profile name, and warns when they
    differ; the queue says "Name differs". `vevoNameOf`/`vevoNameMatches` in
    `packages/shared/src/my-vevo.ts`: a middle name missing on either side still matches.
  - **Visa holders are told first:** beside their VEVO address and its Copy button (website and
    app), "We'll match the name in VEVO with the name on your profile, <name>", with a link to
    change it to the name on their visa before they send; copying it says so too (website).
- Admin: a person's page tidied, and unverifying one check (2026-12-18).
  - **Tabs:** Details (account, flags, salons, checks, sign-in), Applications (job seekers only)
    and Audit log, in the address (`?tab=`). Actions stay on the right.
  - **Contact details hidden:** email and mobile (or a salon account's phone) are in Account,
    blurred until clicked, with copy buttons; no longer in the heading or the sign-in list.
  - **Checks:** the score in its own band, results in words (not `key: value`), statuses as badges,
    and **Reset all** in the section (out of Actions).
  - **Unverify** a passed check (ID, right to work, a qualification): `POST /admin/v1/checks/{id}/unverify`
    with a reason (`checks:review`). It fails, its verification ID goes, and the person is told the
    reason and asked to verify again by a notice that always goes (email, or a text with only a
    mobile; push). An ID check also loses its receipt, and Vericheck forgets the person. Audited
    `check.unverified`, with the old verification ID.
  - "ID checked" is a solid badge with a shield everywhere. Payments moved to Administration.
  - **Job seekers' score** shows as a bar, red at 0 to green at 100, with its number; the list filters by it (100,
    75 to 99, 50 to 74, under 50): `score_min`/`score_max` on `GET /admin/v1/users`, job seekers
    only. The database works the score out with `verificationScoreSql` (packages/db/checks.ts),
    the same rule as `verificationScore`; a test checks they agree.
- Admin: Job seekers, and Checks brought up to date (2026-12-18).
  - **Job seekers** (Marketplace, `/job-seekers`): only job seekers, newest first, with each one's
    verification score out of 100 and where their right to work, qualification and ID checks are
    up to; search and the banned/flagged filter as on People, which still lists everyone. A job
    seeker's page and the review panels show the score and its parts. `GET /admin/v1/users` and a
    person's page carry `verification` (null for a salon account), from `summariesFor`.
  - **Checks:** a visa holder's waiting check reads "Waiting for VEVO email" (not "Requires input")
    and is dated from when they got their address, then from when the email arrived; the ID column
    is gone (an "ID checked" tag by the name instead, as the ID check is off at launch); the
    review hints no longer describe the old visa flow, and a qualification's name is matched
    against the profile.
- My VEVO refusals say only "No such address." (2026-12-17), whatever the reason, so a bounce
  doesn't tell anyone probing which addresses are real or that only Home Affairs gets in; the reason
  stays in the Worker's logs (`inbound_email_refused`). Deployed 2026-12-17.
- Visa holders' work rights by My VEVO email (D-08, 2026-12-17): on Verification, "A visa holder"
  gets an address of their own (`vevo-k7x2m9qd4h@salonstaff.com.au`) with a Copy button and the
  steps; they send their visa details to it from the myVEVO app or VEVO. Email Routing hands it to
  the API's new `email` handler, which takes only mail Cloudflare found really came from a Home
  Affairs domain (DMARC, or DKIM by that domain), keeps the email's PDF (else the email) in the
  private bucket, and puts the check in the staff queue; staff open it, sandboxed, and decide, which
  deletes it. We no longer ask for a visa grant number or passport country (D-03): the website,
  app, admin portal, How we verify and the privacy policy say so. Citizens and residents are
  unchanged. API: `POST /v1/me/checks/right-to-work/my-vevo`, `myVevoAddress` on `Checks`; the
  old endpoint answers a visa with a 400 pointing there (older app builds). No migration (the
  address's token is the check's `provider_ref`). 6 new API tests and the rule's table tests.
  The catch-all goes to the Worker and the first real VEVO email worked (2026-12-18,
  docs/runbooks/my-vevo-email.md). The app needs a new build.
- Every page of the salon area reviewed for hairdressers (D-77, 2026-12-16): plain words ("Hi" and
  your first name, "Messages to answer", "Job type", "5 years' experience", the verification score with a
  bar and the checks in words), no keyboard hints or IP addresses on screen. Applicants has its
  stages as tabs and never scrolls sideways; Post a job is in sections with the rarer settings under
  "More options"; Close job asks first; Billing lists only what was paid, with one Invoice link.
  Page titles are in the brand's serif and no page sits centred. Your account, Salon details, Team
  and Billing are split into tabs, one part at a time (`?tab=`); Team's invite is a dialog. An applicant opens beside the list (not over it), and
  their whole profile is the same everywhere a salon sees it (beside the list, an application's
  page, beside a conversation, their profile's page): who they are and how to reach them, then
  the application and next step, always in view; then sections that fold (about them,
  verification, portfolio, skills, where they've worked, qualifications, endorsements). In
  Messages, closing a conversation is beside their name and the composer has only Quick replies,
  Catch me up and Send. Stages have colours: New teal, Viewed plain, Shortlisted and Interview
  amber, Hired green, Not progressing red. An AI catch-up has a purple to green border and folds
  at once, saved in the background rather than reloading the conversation. Live jobs list ending soonest first. Tried in a browser
  (wide and phone).
- The salon area in the brand's colours, starting with its frame (D-77, 2026-12-16): still shadcn,
  but teal where it had blue, warm ink and hairlines where it had cool greys, across every page of
  `/employer` (set in `styles.css` while the frame is on the page, so menus and dialogs follow). The
  sidebar sits on the bone ground beside the page's white sheet: the teal S, Post a job as a teal
  pill, overline group labels, the page you're on in teal on `teal-soft`, teal counts, each salon by
  its logo or initials, the business switcher with the business's initials, and Help and Contact us
  in the account menu. The teal S beside the menu button on a phone. The pages' own layouts are
  unchanged. Tried in a browser (wide, collapsed, phone, the switcher, Messages, the contact form).
- The salon area tidied after D-76 (2026-12-16): the sidebar's Team and Billing are under
  "Business" (a one-salon owner saw their salon's name three times); a salon's page drops the
  Listings and Applicants cards (listings are the business's, on Billing and Post a job; the jobs
  table counts applicants) and shows the ABN on its own line, wrapping rather than cut off; Salon
  details shows only a suspended or removed notice, "We're checking your salon" staying on the
  salon's page and Post a job. The app's salon screen drops its Listings line. Tried in a browser
  and the iOS simulator.
- Several businesses per account, with a switcher (D-76 revised, 2026-12-16): joining a team never
  means leaving one, a manager of one business can own another, and adding or claiming a salon says
  which business it joins (one you own, or a new one; up to 3 started per account). The switcher
  shows only with two or more: on the website a menu at the top of the sidebar, in the app a Switch
  business row on the Salon tab (Your businesses), each with the others' unread. The salon area and
  the app's Salon, Hiring and Messages tabs show the business you're in; opening a salon's job,
  applicant or conversation (as a notification does) moves you into its business. Notifications
  and the app's icon count every business. API: business routes by ID
  (`/v1/employer/businesses/{businessId}…`), `businessId` on the lists across salons, on adding a
  salon and on claims, `business` on `MySalon`. Admin: Move by a business's ID or an account's
  email; a salon shows its business's ID. Migration 0037. The seed makes owner1 a manager of
  owner3's business too, to see the switcher. 4 new API tests, others updated. Tried in a browser
  as owner1 (switching, links into the other business, Team, Billing, Add a salon's choice), and
  in the iOS simulator (the same, and the Jobs tab following). The app needs a new build (with
  D-76).
- The phone menu on the brand pages (2026-12-16, D-63): the S and "Salon Staff" at the top beside
  the close button; signed in, who you are (photo, name, email) over your account's links in a
  hairline box (with the unread count on Inbox), then the site's under Browse; signed out, the
  site's links. Sign out, or Post a job and Sign in, as pills at the bottom. The page you're on is
  the teal-tinted row. In the header, the name and the links are trimmed to their capitals
  (`text-box`), so each sits on the S's and the pills' centre line; they sat up to 1.5px high.
- One business, one team, one bill (D-76, 2026-12-15): every salon on Salon Staff belongs to one
  business, made with its first salon. The business holds the team (owners reach every salon;
  managers reach all salons or the ones ticked, and pay only with Can pay), the listings, a free
  period and one Stripe customer, so one saved card for every salon. Several businesses per
  account since (above).
  Paying is on the job: "Pay $49 and publish" (the listing is bought and used once Stripe confirms)
  and "Feature for $29"; someone who can't pay saves the job and asks an owner, who pays or
  declines from the job (both emailed and pushed). Website: Team and Billing under the business's
  name in the sidebar (`/employer/team`, `/employer/billing`; the per-salon pages redirect), a
  Waiting for payment card on the Overview. App: the team and invites are the business's; asking,
  withdrawing and declining are on the job, paying stays on the website (D-55). Admin: a salon
  shows its business and team; credits and free periods go to the business; Move to another
  business (passkey). Migration 0036 groups today's salons into businesses by who shares them,
  sums their listings and copies open invites. The seed adds `manager1@salonstaff.test`, a
  manager of one of Willow & Ash's two salons. 15 new API tests. The app
  needs a new build for the business team and requests (older builds keep
  working through the per-salon team routes). Not yet tried in a browser or the simulator.
- Addresses name the state (D-74, 2026-12-15): `/jobs/victoria`, `/salons/new-south-wales/…`,
  where they had the code (`/jobs/vic`). The old ones 301 to the new, keeping the rest (a claim
  page its `/claim`); a role's slug can't be a state's name or code. Migration 0035 copies the
  rename redirects to the new form. The app's universal links and Android filters list the names;
  a build from before opens a job ad link in its in-app browser. Android
  follows with the next app build.
- One palette (D-75, 2026-12-15): sage is gone, its places (the salon tile, featured jobs, empty
  covers, the dark share page's tile) take the brand's pale teal; the stray hex teals are
  `teal-dark`; rows and soft pills light with `teal-tint` on hover instead of beige. The palette is
  written at the top of `styles.css`. The app call to action's title is in the serif: "Find your
  / *perfect role*" and "Hire / *between clients*", with a shorter line, and the tiles' lines are
  shorter too. The app's sage is pale teal too (`tileTeal`), with the next app build.
- The app's call to action (D-73, 2026-12-15): a teal panel on the home page (after Latest jobs)
  and For salons (after How it works) with the store badges and a phone playing a 16 second story
  of the app: for job seekers, finding a job, applying and the salon writing back; for salons, a
  new applicant, their profile and a message. A salon's account sees the salon side on the home
  page. Plays only while on screen, never with reduced motion (`components/brand/app-promo.tsx`,
  `.app-demo` in styles.css).
- Terms and privacy checked against SEEK's (terms of 20 Jul 2026, privacy of 30 Nov 2026), both
  now dated 15 December 2026. Terms add: keeping details current, no sharing accounts, suspension
  of a misused account, scraping and AI training, harmful code and getting round limits, AI-made
  or someone else's work, applying for someone else, fake jobs and paying to get a job, salons'
  limits, feedback, an AI section (Catch me up too), featured jobs come first, outside links,
  indirect losses, a narrow indemnity, our name and content, keeping using after a change, and
  "The legal bits" (transfer, severability, waiver, events beyond our control). Privacy adds:
  "Decisions made by software" (`#automated-decisions`, for APP 1.7–1.9, in force since
  10 Dec 2026), profile views and share-link visitors, team invites, sensitive and unasked-for
  information, no AI training or marketing, what a salon keeps, Twilio's number check, advisers
  and a sale of the business, Stripe's payment records, the limits of security, browsing without
  an account, and how access, correction and complaints are handled. Both open by naming Studio 372
  Pty Ltd with its ABN and ACN, Salon Staff being its registered business name (`BRAND.company`,
  `abn`, `acn`). Victoria's law governs the terms (Matt, 2026-12-19).
- No small capitals label over a page's title (2026-12-15): gone from the pages of writing
  (`DocPage`), the email-link pages (`FormPage`), sign-in, For salons and the share page's two
  cards at the bottom. The labels that are a section's own heading (a job ad's About the role,
  the jobs filters) stay.
- Job roles managed in the admin portal (D-72, 2026-12-14): the roles moved from the code
  (`JOB_ROLES`) into `job_roles` (migration 0034 adds the 16 built-in ones, with their slugs).
  Admin → Job roles: owners add, rename, regroup, reorder, mark popular, change a slug (the old
  `/jobs/{slug}…` addresses 301 to the new one) and retire or restore; every staff role sees
  each one's live jobs, jobs and profiles. A retired role isn't offered for new jobs or profiles
  (the API refuses it); those that have it keep it. Read from `GET /v1/site/job-roles` (website)
  and `jobRoles` on `GET /v1/me` (app). The website's home page chips and listing filters follow
  the popular ticks. 8 API tests. The app needs a new build to follow
  changes (older builds keep the built-in list).
- The endorsement form, team invites and claiming a salon in the style guide (D-71, 2026-12-14):
  `/endorse/…`, `/invite`, `/claim/verify` and `/salons/…/claim` have the brand's frame and a
  sign-in-like layout (`FormPage`, `Sheet` in `components/brand/form-page.tsx`), with new brand
  form pieces (`BrandTextArea`, `BrandSelectField`, `BrandCheckbox`, `BrandNotice`) and one
  brand dialog (`BrandDialogContent`). The claim form takes the look of its page, so the salon
  area's add-a-salon wizard stays shadcn. Words and behaviour unchanged. Still plain: the
  signed-in areas. No API change.
- Help, Terms, Privacy, How we verify, Why Salon Staff and Data sources in the style guide (D-70,
  2026-12-14): the brand's header, footer and bone ground, the title in the serif, sans section
  headings, teal links, pills (`DocPage` in `components/brand/doc-page.tsx`). Words unchanged.
  The same look in the app's in-app view and on the holding page. The 404 and error pages take
  their frame's look. Frame rules now in `lib/frames.ts`. No API change.
- A new footer, and the data credits on their own page (D-69, 2026-12-14). The redesigned pages'
  footer is now four columns of links (Salon Staff, The app with the store links, Hiring by who's
  signed in, Help), a rule with the S and "© year Salon Staff. All rights reserved.", and "Salon
  Staff" in the serif across the frame, cut off by the page's edge, coming into focus, rising and
  shrinking from twice its size with the scroll, behind the links, sharp and its own size only at
  the very bottom (not with reduced motion). The Overture, ABS and ABR
  credits left both footers for `/data-sources` (a plain page; their licences still need credit),
  linked from both. No API change.
- Photos on the home page (D-68, 2026-12-14): on a wide screen (`xl`) a teal panel beside the
  headline and search, with three photos fading from one to the next (stylist, barber, facial)
  and a random featured job (linked), Verified salons and an example profile floating over it,
  all drifting a few pixels with the mouse (`components/brand/hero-panel.tsx`, photos from
  Unsplash in `apps/web/src/assets/home/`). The search runs onto the panel's edge; "Australia" in teal italic;
  the search button's corners follow the box's. Smaller screens unchanged. No API change.
- `bun run stripe:listen` (scripts/stripe-listen.ts, 2026-12-13): forwards the Stripe sandbox's
  checkout events to the local API alongside `bun dev`, and warns if `STRIPE_WEBHOOK_SECRET` in
  apps/api/.dev.vars isn't the CLI's or `BILLING` is off (runbooks/stripe.md).
- Message emails say more, website links open the app, and sign-in asks who you are (D-67,
  2026-12-13). A salon's message email: "Matt from Salon Studio 372 sent you a message", which
  application it's about, the message as a quote, then the salon and its suburb, the job (linked),
  when they applied and the application's status (several applications: each with its status;
  none: "found your profile"); no more "Someone from" (`salonMessageNotice`, `Notice.email`). The
  salon's "replied" email quotes the message and names the salon and job. Universal links and
  Android app links for the pages the app has a screen for (`APP_LINK_PATHS`): the website serves
  `/.well-known/apple-app-site-association` and `assetlinks.json`; the app claims
  salonstaff.com.au (app.json) and sends each link through a new `/open` screen to its screen, as a
  push. `/sign-in` is in the style guide now (joins `publicFrame`): it asks with the home page's
  rose and sage tiles; `?as=seeker` leads with the official App Store and Google Play badges
  (`StoreBadges`, files in `apps/web/src/assets/badges/`) and a sheet to sign in here with a mobile; `?as=employer` is Salon sign in in the same look; brand fields shared
  with the contact form (`components/brand/field.tsx`); job seekers' own links go straight there. Tests: API (email content), shared (which paths open the app), email template.
  Not tried on a phone. No migration; no API change to routes. The Android signing keys'
  SHA-256 fingerprints are in packages/shared/src/app-links.ts and deployed (2026-12-19, #131);
  new app builds for the links.
- A contact form, For salons in the style guide, and salon buttons by account (D-66, 2026-12-13):
  `POST /v1/contact` (website and app) emails support@ with reply-to the sender: what
  it's about (`CONTACT_SUBJECTS`), name, email and/or phone, how to reply, the message, the page,
  and the account when signed in. Nothing stored; Turnstile for a browser signed out (D-56); 10 an
  hour per IP, 3 an hour per sender. On the website it's a dialog any page opens
  (`<ContactLink>`, `useContact()`, `?contact=billing`), prefilled when signed in, in the brand's
  look on the redesigned pages and plain elsewhere: a Contact link in both footers, Help, For
  salons' "Hiring a lot?" (volume pricing chosen), Billing, How we verify, Why Salon Staff. Privacy
  policy has a "Writing to us" section and names Turnstile. For salons (`/for-salons`) joins
  `publicFrame` (D-63's look); prices still from the site settings. "Post a job" and "Add your
  salon" (For salons, the home and salon tiles, Why Salon Staff) go by who is signed in
  (`lib/salon-cta.ts`): a salon's account straight to `/employer/jobs/new` (or onboarding with no
  salon), signed out to the salon sign-in, a job seeker's gets none (For salons says it needs a
  salon account). 9 API tests. No migration. In the app, Settings → Help →
  Contact us (job seekers and salons) opens a sheet (`app/(app)/contact.tsx`, `?subject=` chooses
  one, `page` is `app:<from>`): the same fields and rules (`contactMessageSchema`), prefilled from
  the account (Phone chosen when there's no email), the API's hint on a 429 or 502, and "Message
  sent" with how we'll reply, as the Apply sheet. Tried in the iOS Simulator as a job seeker (both
  ways to reply, field errors; both arrived in Mailpit); not yet as a salon, on Android or on a 429.
  Needs no new build (no native change). **M:** the App Store privacy label gains User Content →
  Customer Support, and Play's data safety form the message (launch-checklist §4, §4b).
- Why we built Salon Staff (2026-12-13): `/why-we-built-salon-staff`, plain shadcn like How we
  verify, linked as "Why Salon Staff" from both footers. In Matt's words: made for a creative
  industry, better than SEEK at a price salons can pay (no prices, ours or SEEK's), resumes against
  a Salon Staff profile, easier hiring, Salon Staff is back (started in 2011, rebuilt), Australian
  owned and built in Melbourne. Ends with Make your profile and Post a job.
- Payments on in production (D-32, 2026-12-13): `BILLING` is `on` in `productionVars`, with the live
  Stripe key, webhook secret and GST rate set (runbooks/stripe.md, rewritten for pay per job).
  Listings stay free while "Free job listings" is on; featuring a job is paid. With it (#105):
  Checkout prefills the owner's email; the Stripe customer gets the salon's business name, phone,
  address and ABN, and is made again if deleted in Stripe; every payment gets an invoice with the
  10% GST rate (`STRIPE_GST_RATE`); the payment and invoice carry `salonId` and `jobId`; a featured
  job's description gives the dates the ad runs; the Billing page lists invoices (View, Download)
  in place of the customer portal link. Tried against Stripe's sandbox locally; not yet a live
  payment.
- Prices set in the admin portal (D-65, 2026-12-13): Settings → Pricing → Prices, "Job listing" and
  "Featured job" in dollars (GST included, $1 to $1,000), saved together with a passkey and audited.
  Stored as site settings (`listingPriceCents`, `featuredPriceCents`; defaults $49 and $29, no
  migration). Checkout charges the price when it starts; the billing page, the home page, For
  salons, onboarding and "Feature for …" read it (`features` now carries both prices). Prices are
  gone from the OpenAPI and admin help text. 1 new API test (dry runs only: other files check what a
  checkout charges).
- The salon pages in the style guide (D-64, 2026-12-13): every `/salons…` listing and search, and a
  salon's page, now in the D-63 look and frame. Salon cards with a strip of the cover, the logo over
  it, two lines of About and "N jobs open"; state pills, Hiring now (now keeps the state or suburb:
  the website sends them to `/v1/salons`) and Salons near me as links; every state and the tiles
  under them. A salon's page has the job ad's cover and logo, the name in the serif, Website,
  Instagram and TikTok, About, its jobs as job cards, and a contact card in the app's rows with the
  verified note. The claim pages keep the plain frame. Loaders, titles and JSON-LD unchanged; no API
  change.
- The public site in the style guide (D-63, 2026-12-13): the home page, every `/jobs…` listing and
  search, and the job ad now look like the app (artifact "Public site mockups"): bone, ink pills,
  the serif for each page's headline, the app's job card (Featured on sage, Applied and Saved), a
  filter column of links with chips to take each off (a sheet on a phone), the facts box, and an
  apply card and dialog by `viewer` with Save and Apply now along the bottom on a phone. Only these
  pages have the new header, footer and bone ground (`publicFrame` in `__root.tsx`); every other
  page keeps today's until it's redesigned. Pieces in `apps/web/src/components/brand/`. Loaders,
  titles, canonical tags and JSON-LD unchanged; no API change.
- Dependencies updated 2026-12-12. Monorepo: everything to its latest, including **Hono 5** (no code
  changes: we used none of what it removed, and its type changes didn't touch us), better-auth
  1.7.30 (still pinned exactly; bug fixes only), TanStack Router 1.171, Vite 8.4.2, the Cloudflare
  plugins and `cf` 1.1. Vitest stays on 4.1: tried 5.1.2 again with `@cloudflare/vitest-plugin`
  1.11.3 and 24 of the API's 44 test files still crash ("Worker exited unexpectedly"). App: Expo
  58.1.3 and the versions SDK 58 asks for (React Native 0.88.2, expo-router 58.1, react-native-screens
  4.31, @expo/ui 58.1.2…); needs a new development build. @expo/ui 58.1 opens Android's bottom
  sheet (`SelectSheet`) at its content height rather than part way: check it on the emulator.
- Checking a salon, and a private directory (D-62, 2026-12-12): a salon is **checked** once whoever
  runs it proves it (a first claim by a code to the listing's own email, mobile or landline, or
  staff). An unchecked salon posts at once and reads and messages its applicants, but sees no
  numbers (`contact.phoneAfterCheck`, "Numbers show once we've checked your salon") and can't reach
  people who haven't applied (`needsCheck`). Checked, not "ABN verified", decides that and the
  Verified business badge. Admin: "Salons to check" (claimed, unchecked, with a published job;
  `to_check` on the salons list) and a passkey-confirmed Checked / Take away on the salon page
  (`POST /admin/v1/salons/{id}/check`, `salon.check`). A claim on a salon that already has owners
  waits for one of them (`pending_owners`): they approve or decline on the team page (website and
  app, `POST …/team/claims/{id}/approve|decline`); after 7 days with no answer, housekeeping hands
  it to staff. Suspending or removing a salon tells whoever applied to its live jobs. Unclaimed
  listings have no page, search or sitemap entry (`listedSalon()` needs a claimed salon); they're
  found only when adding a salon (`claimableSalon()`, `/v1/salons/matches`), and the 409 for a
  listed ABN names the listing's ID (website and app read it). Migration 0033 (listings claimed
  earlier count as checked). Closes S-13. Not built yet: D-62's warnings about a close name or a
  shared ABN, and linking a salon added as new to its listing. Not tried on a device.
- Two kinds of account (D-61, 2026-12-12): every account is a job seeker's or a salon's, fixed when
  it's made, replacing D-41's two sides on one account. A mobile code makes or signs in to a job
  seeker's account; an email code, Google or Apple a salon's. Email and mobile are unique per kind,
  so the same person may have one of each. The API checks the kind on every route; a salon account
  never applies or saves, a job seeker never joins a team or claims. Gone: `sides`, the "own salon"
  apply blocker, hiding your profile from a salon whose team you join. A salon account has an
  optional `contactPhone` (told to a business when claiming, D-36). Website: the salon sign-in has
  no mobile code; landing, header, footer, home and share page go by kind; invite and claim pages
  opened as the wrong kind explain and offer to sign out. App: no side switch; the front door asks
  "Looking for work" (mobile sign-up) or "Hiring for a salon" (email, Google or Apple), and salons
  sign up and find and claim, or add, their salon in the app (`salon-setup/`), with no prices. A
  job seeker whose mobile came off adds one first (`add-mobile`). `GET /v1/me` has `pendingClaims`,
  so a claim with staff shows as waiting (app's Hiring tab, website's Add your salon) instead of
  setup starting again. Not tried on a device yet. Admin lists and filters people by kind;
  Play test accounts look for salon accounts with no salon (no profile column). App Review has a
  second account, `APP_REVIEW_MOBILE` (a job seeker's). Migration 0032. **Before deploying:**
  delete production's accounts in the admin portal, then `bun run deploy` (runs the migration),
  then make the reviewer accounts again and set `APP_REVIEW_MOBILE`. Locally: `bun db:seed` again.
- Share pages have a design (D-60, 2026-12-12): `/p/<code>` is now a landing page in its own frame
  (no site header or footer; a Dashboard link for anyone signed in; a footer inviting people to make
  their own profile or list a job), in one of three styles the job seeker picks in Visibility and
  sharing on the web and in the app: Editorial (the default), Profile card or Lookbook. `?style=`
  previews one without saving. Contact moved into a dialog; on a phone Contact and Share stay at the
  bottom. New column `seeker_profiles.share_style` (migration 0031) and the Instrument Serif font
  on the web. In the app, the job seeker's own profile header is centred.
- Play test accounts know Google's fetchers (D-59, 2026-12-12): once deployed, the screen missed
  ten robot accounts from 9–12 Dec, all from addresses in Google's published list of its fetchers
  for its own products (74.125.209–214.x, 192.178.15.x), not Test Lab's. Those blocks are now part
  of the rule (exactly as published, merged where they touch).
- Play test accounts (D-59, 2026-12-12): a new admin screen lists the accounts Google Play's
  pre-launch report leaves behind when it tests an Android upload, and deletes the ones staff tick in
  one go (owners only; the dialog lists every account that will go, then asks for a passkey bound
  to exactly those IDs; each deleted as a person is and audited with the reason).
  An account is listed only when every sign agrees: Gmail with Google sign-in alone, Not set up with
  nothing applied for or checked, every session from the Android app, and every address on record
  (sessions and the audit log) from Firebase Test Lab's published blocks or Google's crawlers. Delete
  checks each one again and deletes nothing if any doesn't fit. Deployed 2026-12-12.
- Website pages change in one step (D-57, 2026-12-12): deployed, moving between pages (most of all
  the salon area's Jobs, Applicants and Messages) came in stages, because the frame followed the
  address while the old page waited for the new one's data, layouts read their data before the
  page's own, and pages you'd been to showed old data then changed. Now the frame (the salon
  sidebar, breadcrumbs, width; the account menu; the Your jobs tabs) follows the page on screen
  (`useShownPathname`), a thin bar shows while the next page loads (`NavigationProgress`), the salon
  area reads your salons and the salon in loaders alongside the page (`useSalons`, `useSalon`,
  `layoutData`), a page you go back to waits for current data (`defaultStaleReloadMode:
  "blocking"`), and the first click no longer asks who is signed in (`rememberMe`). Locally with
  250 ms added per API call, a salon page opens in about half the time, in one step. No API change.
  Checked again after merging (2026-12-12): every page renders for a visitor, the demo job seeker and
  the demo salon owner, and changes in one step. A salon's job page read the job and then its
  applicants; it now reads both together (0.69 s to 0.37 s with the added 250 ms).
- Turnstile only when a code is asked for (D-56, 2026-12-12): the website's check runs when the
  button is pressed, not when the page loads, and is taken down once it answers
  (`useHumanCheck()`), so there's no box on the code screen and none on the account page. If
  Turnstile wants a tick, the box shows just above the button with "Tick the box to show you're a
  person.", and the form waits for it instead of failing after 20 seconds. Adding or changing an
  email or mobile no longer needs a token; one account may ask for 5 of those codes an hour and 10
  a day (`LIMITS.accountCodesPerHour`, `accountCodesPerDay`), the app included. A failed "Send a new
  code" now says why. No migration.
- The app's salon side runs the salon (D-55, 2026-12-12): post a job and edit one (the website's
  fields, About the role and What you need with bold, italic and lists, a salon picker past three
  salons), and a screen for each salon from Account: its jobs and applicants, logo and cover photo,
  details, ABN check, directory listing and team (roles, take off, leave, invite, withdraw an
  invite). Owners change them, managers see them. Applicants opens on Needs action with counts and a
  search; Messages has All, Unread and Closed and a search; the Jobs tab has numbers at the top and
  each job its new applicants. Billing stays on the website, with no link to buy from the app. No
  API change or migration. Tried on the iPhone simulator (light) and the Android emulator (dark).
- Salon Messages as a support desk (2026-12-11): fills the screen in three panes, the
  conversations beside the sidebar (search by name; All, Unread, Closed), the conversation in the
  middle with a slim header, and the person on the right (photo, headline, place and years, View
  profile, Show number, checks, roles and work rights, each application with its status and
  cover note of the application the conversation is about, others as one line). Quick replies (a
  wide menu), Catch me up, Stage (opens the move dialog) and Close conversation sit with Send (⌘↵
  or Ctrl↵ sends). Catch me up only shows, and the API only writes one, once 8 messages are
  written with both sides writing, and 6 more since the last (`catchUpBlocker`, also in the app); closed and withdrew show as a bar above the composer, and closing can be undone
  from its toast. Narrower than 1280px the details open in a sheet; on a phone one pane at a time.
  `CandidateConversation` gained `candidate` and `verification` (not a profile view, D-43) and
  `ConversationApplication.coverNote`. The job seeker's Inbox keeps its card layout.
- Status changes in the conversation (D-51, 2026-12-11): every status change asks first ("Move
  Jess from Viewed to Shortlisted?") with Tell them, a message while telling them, and Close the
  conversation, on the website (Applicants list, board, panel and keys, an application's page,
  Messages) and in the app (a sheet from the status pill). Status changes, withdrawals, closing
  and reopening are notes in the thread; a change they weren't told about only the team sees. A
  closed conversation takes nothing from the job seeker until the salon reopens it, writes, or
  they apply again; Messages has Close/Reopen and, after a withdrawal, offers to close. Migration
  `0030_conversation-notes`; `POST …/candidates/{userId}/conversation/close` and `/reopen`.
- Job ad formatting and no contact details (D-54, 2026-12-11): the website's job form uses a
  Tiptap editor (bold, italic, bullets, numbered lists) for About the role and What you need,
  saved as a small Markdown (`rich-text.ts` in `packages/shared`) and shown by one parser on the
  job page, Google's JobPosting and the app's job screen. `contactDetailIn` refuses phone numbers,
  emails, links and handles in the title, description and requirements, on the website and the API.
  New dependency: Tiptap (`@tiptap/*` 3.35, website only).
- Profile strength reweighted (D-53, 2026-12-11): experience 15; specialties, availability, pay,
  a qualification (new), an endorsement, headline and about, and 3 portfolio photos 10 each; basics
  10; profile photo 5. The ID check is out of it (it's in the verification score). Photos alone now
  read "Just started", not "Good".
- Verification score as a list (D-52, 2026-12-11): one card, the score and a bar, then each check
  with its points (`verificationScoreParts`), on the app's Verification screen and, for salons, on
  a candidate's profile and an application. Verification lost its badge, heading and paragraphs;
  "How we verify" and the failure messages are short now. ID shows "Soon" while it's off. The
  website's verification panel shows each check's points.
- Salon owner wording pass (2026-12-11, `docs/salon-owner-review.md`): every salon page on the
  website and the app's salon side read for wording and cut to a line or less: page intros dropped,
  empty states per tab, one name for each thing ("listings", not credits; "Cover note"; "Hide the
  pay on the ad"; "ABN verified"; Overview, not dashboard), a job's "Live until" no longer shows the
  raw payment code, the Overview's fourth number is always Drafts, the new applicant email names
  them in its text. No API shape changes or migrations. Not done: Needs action in the app's Applicants tab.
- Profile tab numbers (D-50, 2026-12-11): Active (`applicationIsActive`), To reply
  (`awaitingReply`: the salon wrote last; those conversations are tagged "To reply" in the Inbox,
  `MyConversation.awaitingReply`), Salon views, and Link visits once above 0. One-line labels, no
  text under them; View profile lost its intro paragraph too. New
  `activeApplications` and `awaitingReply` in `GET /v1/me/activity`; `applications` and
  `seenBySalons` kept there for older app versions.
- Share link visitors (D-49, 2026-12-11): different people who opened a job seeker's share link
  in the last 30 days, `linkVisitors` in `GET /v1/me/activity`. On the app's Profile tab once
  above 0 (taps to Visibility and sharing) and a line under the link on the website's sharing
  page. One row per visitor a day in `share_link_visits` (migration `0029_share-link-visits`),
  the visitor a keyed hash of the account, or of IP and browser when signed out
  (`shareLinkVisitor` in `rules.ts`, `hmacSha256Hex`). Not the job seeker, link previews or
  crawlers. Housekeeping drops rows past 30 days.
- App UX pass (2026-12-11, D-48): the job seeker side of the app walked through as a user and
  every finding fixed. Shared pieces: `ErrorView` says it once and its Try again spins, `StaleBanner`
  when a refresh fails over old data, a screen left on an error retries on focus, "5 min ago".
  Sign-up: one code box for SMS and email codes (`components/code-input.tsx`), a way out of setup,
  setup answers kept across a restart (`lib/setup-draft.ts`), Terms line on every sign-in mode.
  Jobs: the feed opens on the person's state, failed filters never show old jobs, Applied/Saved
  marks from the API (`JobSummary.applied`/`saved`, `viewer.applicationId`), Apply warns on
  "Need sponsorship" and keeps the Send button in place, applications ordered by
  `statusChangedAt` with a status note, Apply again after withdrawing. Profile: row values on the
  Profile tab, postcode lookup in Basics, qualifications editable (`PUT /v1/me/education/{id}`),
  endorsement requests re-sent (`POST /v1/me/endorsements/{id}/resend`), a visible menu beside
  every swipe. Account: Help in Settings (`HELP_PATH`, the website's new `/help`), change email
  and mobile behind buttons, devices sign out by button, a failed check says why
  (`Check.message`), delete account names what happens to each salon
  (`salons[].onAccountDeletion`). Inbox: real message times, hide/block undo in the
  conversation. New: "New jobs near you" pushes (D-48, topic `new_jobs`, push only, first publish
  only) and searching a capital city by name (`CAPITAL_CITIES`). No migrations.
  Not done: near-me/radius search in the app, city search beyond the eight capitals, a job's
  status on its "Applied" button. Checked on the iOS simulator only: Android and dark mode not run.
- Security audit, pen test and fixes (2026-12-11, `docs/security-audit.md` top section, D-47):
  no critical or high findings; every medium and low one fixed with a test, plus the design items.
  Salons need a verified ABN to reach people who haven't applied; suspended salons can't read
  job seekers' data; taken-down jobs are removed (migration `0028_job-removed`); staff money
  actions and listing contact changes need a passkey bound to the value; the admin API refuses
  non-staff before reading the body; one `isLocal` for every stand-in; cookie requests with a
  foreign Origin are refused even with a bearer header; signed bearer tokens only (the app now
  uses `set-auth-token` only); per-number code limits no longer lock people out; JPEG trailers
  (Motion Photos) are cut and unreadable photos refused. Live attacks in
  `apps/api/test/pentest.test.ts`.
- Portfolio screen reworked (2026-12-11): in the app, + (top right) adds photos, which go up at once,
  each a faded tile filling in with its own bar (expo-file-system's native upload, `onProgress`);
  "x of 24 photos"; tap a photo to change its caption or delete it (`profile/portfolio-photo`);
  hold and drag to reorder (`SortableGrid`, screen readers get Move earlier/later); Select to delete
  several. New API routes: `PATCH /v1/me/portfolio/{id}` (caption) and `PUT /v1/me/portfolio/order`
  (every ID once each, else 409). New photos now go after the last, not at the count.
- Verification screen restyled, and How we verify (D-46, 2026-12-11): the app's Verification
  screen opens with the count in the serif and a "How we verify documents" link to a new screen
  that explains each check and what's deleted or kept; the checks are style-guide cards. The same
  explanation is on the website at `/how-we-verify`, linked from its Verification page and footer.
- Qualification certificates from photos (2026-12-11): in the app, Send certificate asks Take a
  photo, Choose from photos or Choose a file (it was files only). The API already took JPG, PNG,
  WebP and HEIC as well as PDF. Also on Android: the Profile tab's logo and name are centred, and
  the name shows in full (Android's shrink-to-fit hid the last name).
- Deep teal brand and the Jobs tab (D-45, 2026-12-10): teal `#1f4e57` replaces berry everywhere in
  the app (theme, icon, splash, Android accent and shortcuts, Write with AI). Job cards are white
  with a soft shadow and featured jobs sit on the sage tile; the Jobs list starts with the count in
  the serif. The salon's name beside its logo on a job, applying and the salon has more room.
  The icon needs a new build to show.
- App style guide and onboarding (D-44, 2026-12-10): the Profile tab's look written up as a style
  guide (artifact), and the welcome, Who, sign-in, code, setup steps and Done screens restyled in it:
  Instrument Serif questions (`Text variant="hero"`) and names (`variant="name"`). Then the rest of
  the app brought into line: the main `Button` is ink everywhere, selected chips and weekdays are
  ink, 24px side margins, calmer list rows, the S in the auth header, soft rose and sage tiles on
  Who (no heading) and Done.
- Profile tab redesign (D-43, 2026-12-10): mockup A in the app. Photo in a strength-coloured ring,
  name in Instrument Serif, headline and chips fixed at the top, the rest a sheet that scrolls over
  it; Settings is a row under Account, Delete account at the end of Settings. Numbers (now D-50): Applications, Seen by salons, Profile views
  (`GET /v1/me/activity`; views recorded from now on, once a day per salon, in `profile_views`,
  when a salon loads the full profile: `GET …/candidates/{userId}`, on the website's candidate page
  and the app's candidate and application screens. The salon inbox doesn't count: its contact
  options come with the conversation, `CandidateConversation.contact`). The
  Applications tab has a badge for salons' status changes since it was last opened
  (`applicationUpdates`, `POST /v1/me/applications/seen`). Migration `0027_profile-activity`.
- Profile strength in the app (D-24, 2026-12-10): a word (`strengthLevel` in `rules.ts`: Just
  started, Getting there, Good, Strong, All-star) over a red-to-green bar that grows in, instead of
  a percentage and "Updated …". "Photo" is "Profile photo" on the Profile tab and its screen.
- Write with AI (D-26, 2026-12-10): the button is disabled, website and app, while a job seeker
  waits out the 24 hours since their last draft, with when they can use it again under it.
- Write with AI (D-26, 2026-12-09): the button always shows under About, on the website and in the
  app; until the profile is complete its sheet lists what's still to add (in the app, each opens its
  screen) instead of the paragraph under the field. Basics in the app fits under the header again.
  In the app it's its own button (`components/ai-button.tsx`): teal-to-sea-green (berry-to-fuchsia until D-45), glow, a sheen and a
  twinkling sparkle, still with Reduce Motion.
  It no longer waits for a profile photo or portfolio photos: only specialties, experience,
  availability and pay.
- Local secrets under `cf dev` (D-42, 2026-12-09): the API said AUTH_SECRET wasn't set, and
  ENVIRONMENT=local was lost too (so no dev login or other stand-ins): the Vite plugin 2 only passes
  on `.dev.vars` values the config declares. `cloudflare.config.ts` now declares every name in
  `.dev.vars` as a secret in development mode. Checked against the running API.
- Welcome screen (2026-12-09): the logo is now a window onto the video, in the middle: the video shows
  through the S, darkened around it, with the S faintly glazed white (`welcome-window.png`,
  `welcome-glaze.png`; how they're made is in `welcome.tsx`). Opening, only the S shows the video,
  then the rest comes up around it. The "S · Salon Staff" in the top left is gone. Slides: "Love
  what you do, where you do it" (hair, barbering, beauty and nail jobs across Australia), "Apply in
  a tap", "Share your profile". Seen on the iPhone simulator; the opening reveal not yet watched.
- Write with AI once a day, in a chosen style (D-26, 2026-12-09): the button opens a sheet (website:
  shadcn Sheet; app: the native bottom sheet, `ai-write-sheet.tsx`) saying what's read from the
  profile and what never is, that it replaces the headline and about and saves nothing, and that
  it's once every 24 hours; then a choice of Relaxed, Professional, Concise, Fun or Neutral (the
  default). `POST /v1/me/profile/about-draft` takes `{ style }` (no body: neutral, for older apps)
  and answers `availableAt`; `GET` on the same path says when the next one is, shown under the
  button. Typechecked and linted; the API tests (`about-draft.test.ts`) not yet run (local
  Postgres was down), and not yet tried in a browser or the app.
- `cf` CLI instead of Wrangler (D-42, 2026-12-09): each app has a `cloudflare.config.ts` (deployed
  settings in Vite's `production` mode, local ones otherwise) in place of `wrangler.jsonc`; all three
  build with the Cloudflare Vite plugin 2.0 (the API has a `vite.config.ts` now); `bun run deploy` runs
  `bunx cf deploy`; the API's tests read the new config. Runbooks use `cf workers secrets update`. All
  tests pass and each app's `cf deploy --dry-run` lists the right bindings; deploys and `bun dev`
  use it.
- App Review's account in admin (2026-12-09): the admin counts it as a job seeker, as the API
  does (D-28): `backOffice` takes `reviewEmail` (from `APP_REVIEW_EMAIL`) for its sides, the Side
  filter and the overview's job seeker count, and the list and person page badge it "App Review".
  Before, it showed "Not set up" since D-41 (no verified mobile). Tested in `admin-users.test.ts`.
- Whole profile in admin (2026-12-09): "View full profile" on a person's page opens their whole job
  seeker profile in a side sheet
  (photo, about, roles, specialties, brands, availability, pay, experience, qualifications with
  their checks, portfolio, the share link while public) and every endorsement, shown, hidden or
  only asked for. A Sign-in section lists how they can sign in (mobile code, email code, Google
  or Apple) and their last 10 sessions' IP and device, for spotting made-up accounts. Tested in
  `admin-users.test.ts`; checked in the local admin.
- App icon and splash (2026-12-09): the Salon Staff logo, an S of three concentric rings whose top
  rings carry on round the top-right corner and fade out, replaces Expo's placeholders. App icon:
  white on teal `#1f4e57` (berry `#9d174d` until D-45), for iOS (`assets/expo.icon`, Icon Composer: solid teal fill, one PNG
  layer with translucency and specular off, since the glass draws a line where the fade starts), Android (adaptive icon on teal, plus a monochrome layer) and the web favicon. Splash: the
  same mark, teal in light and white in dark (`splash-icon-dark.png`). Masters (SVG and the 1024px
  PNG) and the usage rules are in the Salon Staff brand kit, a design-system artifact; the solid
  marks there are for one-colour print only. Needs a prebuild and a new dev build before a phone
  shows it (`bun run app:prebuild`).
  The website's salon area and the admin portal show the same mark in the sidebar
  (`packages/ui/src/logomark.tsx`, 2026-12-11), drawn from the app icon's PNG in the text's colour,
  in place of the rounded-square placeholder.
- Keeping bots out (D-41 step 7, 2026-12-08): Cloudflare Turnstile on the website's sign-in codes
  and Google or Apple sign-in (D-56), checked by the API; **off until Matt sets `TURNSTILE_SITE_KEY` and
  `TURNSTILE_SECRET_KEY`** (docs/runbooks/turnstile.md; locally, Cloudflare's test keys). Twilio
  Lookup's line type refuses landlines and VoIP for a new mobile (docs/runbooks/twilio.md). Tighter
  `LIMITS`: 3 codes an hour and 5 a day to one mobile; per IP, 30 codes an hour (100 a day) and 10
  new accounts an hour (30 a day). Tested in `bots.test.ts`. The app isn't covered by Turnstile:
  App Attest and Play Integrity are next.
- Verification score (D-41 step 5, 2026-12-08): `verificationScore` in `rules.ts`, out of 100
  (mobile 20, email 15, ID 30, right to work 25, a qualification 10; weights in
  `VERIFICATION_SCORE_WEIGHTS`). Every `verification` in the API now has `mobile`, `email` and
  `score` (not the share page). Salons see it on the website's applicant lists, applicant panel
  and candidate profile, and in the app's applicant rows, application and profile; job seekers see
  their own on their profile. `isStandInEmail` moved to `packages/shared` (re-exported by auth).
- Email in setting up (D-41 step 4, 2026-12-08): a job seeker with no email is asked for one, and a
  code to it, before their profile: the app's setting up has an email step after the name
  (`/setup/email`), and the website's Basics shows "What's your email?" before the profile form.
  Required by those screens, not by the API (the released app has no such step yet). An address
  already on another account gets no code: `POST /v1/me/email` emails that address how to sign in
  there and add the mobile instead, with the same answer. Basics nudges a job seeker with a profile
  and no email to add one. Tried against the dev server (website); not tried: the app.
- "Lost your number?" (D-41 step 3, 2026-12-08): `POST /v1/auth/recover` signs a job seeker in by a
  code to their email; their mobile comes off the account, every session ends, it's audited
  (`user.mobile_removed`) and the email is told. The job seeker side now needs a verified mobile only
  (no allowance for a profile from before), so they add one before anything else. Unknown addresses
  make no account. On the website's job seeker sign-in and the app's sign-in (`/lost-number`), then
  to Sign-in and security (website) or the Profile tab's "Add your mobile" (app). Tested in
  `auth.test.ts`; the website route tried against the dev server. Not tried: the app.
- Job seekers sign in by mobile only (D-41 step 2, 2026-12-08): `signInAllowed` refuses Google,
  Apple and email codes (`MOBILE_ONLY`) for a job seeker with a verified mobile who isn't on a salon's
  team, when the session starts and when connecting Google or Apple. Website `/sign-in` is the mobile
  alone with a "Salon sign in" link (`?as=employer`, every way); the app's sign-in is the mobile alone,
  with "Salon sign in" on the welcome screen. Sign-in and security (website and app) leaves out Google and Apple when `mobileOnly`, except a connection made before D-41, to disconnect it. Tested in
  `rules.test.ts` and `auth.test.ts`; the website's sign-in page checked locally. Not tried: the app,
  and a refused Google or Apple sign-in (needs keys; the error is mapped on both).
- Two sides on one account (D-41 step 1, 2026-12-08; replaced by D-61): the seeker/employer role is gone. The job
  seeker side needs a verified mobile, the salon side a place on a team,
  and one account can have both, so a job seeker who joins a team keeps their profile, hidden from
  that salon, and can still apply elsewhere (not to their own salon). `GET /v1/me` has `sides`;
  `role` stays, deprecated, for older apps. Admin shows and filters by sides; its role switch is gone.
  `users.role` is no longer read or written; a later migration drops it. Tested in `rules.test.ts`,
  `team.test.ts`, `seeker.test.ts`, `applying.test.ts`. Not yet tried in a browser or the app.
- Applicants page reworked (D-40, 2026-12-08): opens on Needs action (undecided, or unread replies), full
  width beside the sidebar (not centred), a stage menu that stays put, kaybee's filter chips, applicants as rows with a next-step button, a side
  panel to move them along (J/K, S, X), bulk moves, and a Board view to drag them between stages
  (`?view=board`; the list is the default). API: `needsAction` filter and count, several `jobId`s and
  desk `salonId`s, `appliedWithin`. Tested in `conversations.test.ts`, `desk.test.ts`, `rules.test.ts`.
- Android on Google Play (2026-12-07): Studio 372's Play account, Play App Signing, released to
  Internal testing. The upload key's password comes from 1Password at build time (`play.sh`).
  `bun run play --upload` uploads and releases on Internal testing through the Play Developer API
  (`scripts/play-upload.mjs`, a service account; play-store.md §6). Its key is read from
  `PLAY_KEY_OP` (`.envrc`). First real upload worked (2026-12-07).
  Firebase project `salon-staff-3ecd7` sends Android pushes (`FCM_*` set in production); Google
  sign-in has a web client (`GOOGLE_CLIENT_ID`/`SECRET` in production) and Android clients for the
  Play signing key and the upload key, their IDs in `apps/mobile/.env.production.local`. Installed from
  Play on an Android 14 phone, where connecting Google works (2026-12-07). It first gave
  `DEVELOPER_ERROR`: the consent screen was in Testing (now published), and the Android client had only
  the SHA-1 Play Console shows, which is Play's key for Android 17 and newer; older phones see another,
  which now has its own client (play-store.md §3). The consent screen's support email is Matt's own for now: support@ is a group in an
  old Google Workspace on the domain, still to be recovered. iOS Google sign-in: an iOS client, its ID in
  the app's config, and the API accepts it as an ID-token audience (`GOOGLE_IOS_CLIENT_ID`, deployed).
  The first build crashed on tapping Google: Expo doesn't load `.env.production.local` for
  `app.config.js`, so prebuild left out Google's URL scheme. `testflight.sh` and `play.sh` now load the
  file themselves. Google and Apple both work on an iPhone from TestFlight (2026-12-07). Registered
  for Apple's private email relay (set-up-sign-in.md, Apple step 5).
- App icon number: written again each time the app comes back, so a push's number no longer sticks
  after the message is read from the push (`use-app-icon-badge.ts`).
- Optional status notices (D-39): changing an application's status asks whether to tell them (app:
  a "Tell {name}?" alert; website: a "Tell them" checkbox), and salons can change it from the
  conversation too (app header, website messages page). Tested in `salon.test.ts` (not yet run).
- Unlisted salons (D-38, migration 0026): owners can take their salon out of the directory under
  "Directory listing" on its details page. Its page, directory and search entries, sitemap entry and
  matches are gone; its jobs still show, with its name and no link. Admin shows "Unlisted by its
  owners". Table-tested in `public.test.ts` (not yet run: local Postgres was down).
- Holding page (D-37): deployed, `salonstaff.com.au` shows a plain holding page (the name and a line about it) and redirects
  everything else to it, except `/privacy`, `/terms`, `/api/*`, `/p/…` and `/endorse/…` (`openWhileHolding`,
  table-tested). `?preview=<HOLDING_PREVIEW_KEY>` shows one browser the whole site. Tried on a local
  production build. While previewing, a "Preview · Exit" badge sits in the bottom-left corner;
  Exit (`?preview=off`) takes the cookie away (2026-12-08). The API, admin portal and apps run as usual; salons can't post until the site opens.
- Claiming a salon (D-36): the business is told who asked by your account's name (the form asks only
  for a name or phone your account lacks); a code needs the listing's email or number typed in full
  (they're shown only as `e•••@t•••.com.au` and `04•• ••• 678`, and wrong guesses count towards the
  day's claims); the "I run this business" checkbox is one line and opens a dialog explaining it,
  with a link to the terms.
- Hover preloading is off except for browsing public jobs and salons (the header's Find jobs and
  Salons, job and salon cards, landing-page links). Before, every `<Link>` re-fetched its page on each
  hover (39 API calls for one sweep of the salon sidebar), and hovering an applicant marked it viewed.
- Monorepo: Bun, Turbo, Biome, TypeScript 7; Docker Postgres + Mailpit; springboard (:4100); `bun run setup`/`dev`/`ci`/`deploy`.
- `packages/shared`: constants, zod schemas, IDs, errors, staff roles, business rules and URL rules (with tests).
- `packages/db`: schema + first migration; scopes `publicSite`, `seeker`, `salonsFor`/`salonScope`, `claims`, `checks`,
  `billing`, `backOffice`, `staffOffice`, `housekeeping`; idempotent demo seed (`bun db:seed`).
- `packages/auth`: Better Auth with Google, Apple, email code, SMS code, bearer. Banned people can't sign in.
- `packages/email`: Resend/Mailpit sender, sign-in code and notice templates.
- `apps/api`: `/v1` (account and profile, checks, jobs + apply/save, salon onboarding, jobs, applicants, candidates,
  directory + claims, salon teams and invites, billing + Stripe webhook, sitemap data, local mock identity/checkout) and `/admin/v1` (overview,
  checks and claims queues, people, salons, jobs, payments, directory import, staff, passkeys, audit log). 135 tests.
- `apps/admin`: the admin portal from kaybee, trimmed, with all Salon Staff pages (basic shadcn).
- `apps/web`: the website (TanStack Start on a Worker, basic shadcn, no design yet): SEO job/salon/landing pages with
  canonical tags, JSON-LD, 301s and `/sitemap.xml`; sign-in (Google, Apple, email code, mobile code, local dev login);
  job seeker account, profile, verification, applications; salon onboarding, jobs, applicants, candidates, billing;
  directory and claims. `/api/*` forwards to the API (service binding deployed, localhost in dev).
- `tools/directory` (D-09): a standalone script that builds the directory import CSVs from Overture Maps places,
  ABS suburbs and the ABN Bulk Extract. First run (Overture 2026-11-18.0): 44,283 salons ready (24,037 with an
  email, 11,497 with an ABN), 1,626 to review by hand. `salons-01.csv` imported locally only. Imported ABNs
  aren't queued for staff checks; a claim checks them.

- Near-me search (D-10): jobs and the salon directory within 5–100km of the browser's location or a postcode,
  nearest first, with distances; "Hiring now" on the directory. Places are at their suburb's centre (ABS),
  set by a database trigger; `localities`/`postcodes` loaded by migration 0002.

- Several salons per account, and salon teams (D-11): owners and managers (`salon_members`), emailed invites
  (7 days), promote/remove/leave (a salon keeps an owner), claims of more listings and of owned listings (the
  owners are emailed), and per-job choice of who hears about applications. API under
  `/v1/employer/salons/{salonId}/…` (the singular `/v1/salon/*` is gone); website `/employer/{salonId}/…`
  with a salon switcher, a Team page and `/invite`; admin shows each salon's team. Migration 0004 copied
  owners into `salon_members`.
- Employers' own account page (`/employer/account`, linked from the header and the salon switcher): change
  their name (`PATCH /v1/me`; a job seeker's name follows their profile), see how they sign in, their salons,
  and delete the account.

- Account security (D-12), on both account pages (`/employer/account`, `/account`): change or add the
  account's email with a code to the new address (the old address is told; `POST /v1/me/email` and
  `/v1/me/email/confirm`), connect and disconnect Google and Apple (`/v1/me/sign-in-methods`), and see
  where you're signed in and sign devices out (`/v1/me/sessions`). All audited. Better Auth's own
  `update-user` (which let anyone set their own role), session and unlink endpoints now 404.

- Job seeker profiles (D-13):
  - `/account` is a list of sections on the left with the chosen one on the right: basics, photo,
    skills, availability and pay, portfolio, experience and education, endorsements, visibility and
    sharing, how salons contact you, verification, sign-in and security. The inbox (`/inbox`) and
    their jobs (`/applications`, applied and saved) are full-width pages of their own.
  - Visibility is public, salons only (the default) or hidden. Seekers can hide from chosen salons.
  - Public profiles get an unguessable share link (`/p/{code}`, noindex, first name and last
    initial, no contact details, work rights or pay). The seeker can get a new code, and there's a
    downloadable post image for Instagram and TikTok, drawn in the browser.
  - Salons contact seekers by message (emailed, reply-to the sender) or by revealing their
    verified mobile, as the seeker chooses. Both are recorded, capped per day, and listed for the
    seeker, who can hide the salon from there.
  - Endorsements: asked for by email, written once through a link, then shown or hidden by the
    seeker. Marked "On Salon Staff" when the referee is on a salon's team.
  - Change or add the mobile with an SMS code (`/v1/me/mobile`, both account pages). Better Auth's
    own `updatePhoneNumber` is refused.
  - Pay is a number and period (`payMin`/`payPeriod`), backfilled from the old text. TikTok handle
    added.
  - Salons can now open any profile that's open to salons (`/v1/employer/salons/{salonId}/candidates/{userId}`),
    not only applicants'.
  - Roles in Experience can be changed as well as added and removed (`PUT /v1/me/experience/{id}`,
    the whole role; audited as `profile.experience_updated`): Edit on the website, tap the role in
    the app.
  - Qualifications are one list (education entries); the Basics box is gone. Each entry is
    verified with its certificate from the Qualifications section or the Verification page, and
    shows a "Verified" tick on the profile once staff pass it. They're added and removed only in
    Experience and qualifications; the Verification page (website and app) lists them to send each
    certificate, with a link back there to add one. Unlike roles, they can't be changed, because
    a verification belongs to what was checked: to fix one, remove it and add it again (and send
    its certificate again).
  - Profiles show a tick by the name once ID and right to work are verified, and a side panel of
    what was checked (right to work's basis and how, each qualification). Portfolio photos open
    in a lightbox.
  - An inbox of salons' messages and number views, with an unread count on a bell in the header.
  - Migrations 0005, 0006 and 0007.
- Mobile app (`apps/mobile`, still not a workspace) moved onto the current API: types generated from the
  OpenAPI description (`bun run api:types` writes `apps/mobile/src/lib/api/schema.d.ts`), Better Auth
  sign-in by email or SMS code with the session as a bearer token, Google/Apple only when the build is
  configured, and a local "Demo job seeker" button (`/v1/auth/dev-login` now also returns the token).
  Jobs, job ads by path with the API's `blocker`, apply, saved, applications and checks, where each
  qualification is an education entry with its own certificate. The Profile tab has the website's
  account sections: basics (TikTok added; the old mobile and free-text qualifications fields gone),
  photo, skills, availability and pay, portfolio, experience and qualifications, endorsements,
  visibility and sharing (the share link through the phone's share sheet; no post image), how salons
  contact you, verification, and sign-in and security (email and mobile by code, Google/Apple, devices).
  An inbox of salons' messages and number views, with the unread count on the Profile tab.
- Mobile app ready for TestFlight, built and uploaded on Matt's Mac (no EAS):
  `apps/mobile/scripts/testflight.sh` (`bun run testflight`) prebuilds, archives with Xcode, refuses a
  bundle that doesn't point at the production API, and uploads; the build number is the UTC time.
  docs/runbooks/testflight.md. Production now sets `APPLE_BUNDLE_ID` for the app's Apple tokens. Not signed
  or uploaded yet: it needs Matt's Apple account in Xcode and the first deploy.
- Android build ready for Google Play (D-14), the same way: `apps/mobile/scripts/play.sh` (`bun run play`)
  prebuilds, builds an app bundle with Gradle signed with the upload key (`~/keys/salonstaff-upload.jks`,
  its password read from 1Password with `op`, never on disk; `plugins/android-release-signing.js`), and refuses a bundle that doesn't
  point at production; `--apk` builds an installable APK. The version code is the UTC time.
  `app.json` blocks the overlay, storage-write and microphone permissions. docs/runbooks/play-store.md.
  On Google Play's Internal testing since 2026-12-07 (see the Built line above). A release APK built with it
  runs on the Android 17 emulator: the welcome video, "What brings you", the mobile number screen and the
  back button work. A development build against the local API (2026-12-03), as the demo job seeker:
  Jobs (filters, search, the Saved jobs button), a job (save and unsave), Apply (Cancel), the Inbox and a
  conversation's menu (View salon, Hide, Block, Report), Report (Cancel, Send enabled by a reason, the
  discard prompt), Profile, View profile (Share), Basics (Save enabled by a change) and Settings all
  work. Not yet on Android: sending a report or an application, photo upload, the ID check's camera
  screens, Google sign-in, and real pushes (no Firebase project yet). All four bottom tabs are
  labelled on Android (it labelled only the selected one). Switches were near invisible on Android in
  dark mode (a thumb in the card's colour); `components/switch.tsx` gives them a brand thumb when on and a
  grey one when off, checked in light and dark.
- Header buttons on Android: `Stack.Toolbar` there draws only image icons, so Save/Cancel/Send, the
  bookmark and share buttons and the conversation's menu (Report, Block) showed nothing.
  `components/header-items.tsx` fixes it: `HeaderTextButton` (the toolbar on iOS, a plain header button
  on Android; `FormToolbar` uses it) and `useToolbarIcon` (the SF Symbol on iOS, the Material Symbol as
  an image on Android). Use them for any new header button.
- Android pushes (D-15) through Firebase Cloud Messaging's HTTP v1 API, sent by the API itself with a
  service account (`FCM_PROJECT_ID`, `FCM_CLIENT_EMAIL`, `FCM_PRIVATE_KEY`). `PUT /v1/me/push-device`
  takes `{ platform: "android", token }`; each phone gets pushes from its own service, and locally a
  service without its key goes to Mailpit. The app offers notifications on Android only when the build
  has `google-services.json` (git ignores it), and makes the `default` channel first. Not tried against
  Firebase yet: needs Matt's Firebase project.
- Push notifications (D-15): the API sends the notices it emails as pushes too, straight to Apple (APNs key
  and JWT, no Expo push service); locally to Mailpit as `push+<userId>@local.test`. `push_devices` (migration
  0008) has one row per signed-in app session (`PUT`/`DELETE /v1/me/push-device`), deleted with the session.
  `Contact` now carries `userId`. Background notices finish before the request's database connection
  closes. The app asks once there's a profile and opens the matching screen when a push is tapped.
  docs/runbooks/push-notifications.md. First TestFlight build registered its phone as sandbox (a store
  build has no provisioning profile, so the app couldn't tell), so Apple refused its pushes and the API
  quietly forgot the phone: fixed 2026-12-07 (the app counts that as production; the API now logs the
  refusal). Then the API still sent nothing until `APNS_KEY_ID`, `APNS_PRIVATE_KEY` and `APPLE_TEAM_ID`
  were set again: pushes now reach the TestFlight build (an endorsement, 2026-12-07). Every push logs a
  `push` line with each phone's outcome, or why it was skipped.
- App fixes from the first TestFlight build (2026-12-07): the status bar follows the app's own
  Light/Dark (every stack sets `statusBarStyle`; "auto" used the phone's, so white text on light
  screens); the profile badge ticks ID and right to work each on its own; profile strength says
  "Show an endorsement" when one is written but not on the profile (only shown ones count).
- The app on your own iPhone against the local API: `bun run ios:device` (a development build, as in the
  other apps, with `expo-dev-client`; signed with Studio 372 Pty Ltd's team, N2TR84P2TD, in app.json) or `bun run phone`
  (Expo Go). Both open the API and site to the Wi-Fi on :8891/:8892 while they run and point the app at
  them (apps/mobile/README.md). Running on Matt's iPhone (the App ID and its profile were made in Xcode
  once; see the README if a new phone hits the provisioning error).
- The app's tab bar is iOS's own (`NativeTabs`): Jobs, Saved, Applications, Inbox (now a tab, with the unread
  count as its badge, refreshed on return to the app and when a push arrives) and Profile. Each tab has its
  own stack for its title bar. A new Settings screen (Profile → Settings): notification preferences per topic,
  push and email (D-15, migration 0009), light/dark/system (kept on the phone), the version, and in
  development builds the API, website, build kind and device, shareable.
- A new name after the ID check expires it (D-16): verification status `expired`; the website and app warn
  before saving and the verification pages explain it.
- Conversations (D-17, D-19; migrations 0010, 0011): one conversation per salon and job seeker
  (`conversations`, `conversation_messages`), however it started. The salon's team writes from an application
  (with quick replies), from the person's profile ("Message {name}", when they take messages) or from its new
  Messages page (`/employer/{salon}/messages?with={usr}`, unread count on its tab); each message can say
  which application it's about. "Show number" also puts a line in the conversation. The job seeker replies
  once the salon has written, in one Inbox (`/inbox?c={cnv}`, and the app's Inbox tab; each row shows the
  salon's logo, or its initials when it has none). Conversations are
  read and written only there and on the salon's Messages page; applications link to them.
  Push and email under "Messages from salons"; nobody's email is shown, and emailed profile messages with
  reply-to are gone. Limits only while cold (not applied, not replied): 25 new people a day per salon, one
  message a day to each. A salon-wide Applicants page,
  and the same on each job's page: statuses with their counts down the left (a row on a phone), job, unread replies, verified checks, open to work,
  experience, name search, sort (`GET /v1/employer/salons/{salonId}/applicants`, up to 200).
- Live conversations (D-18): while a conversation is open on the website or in the app, new messages and
  "Jess is typing…" arrive at once over a WebSocket held by a Durable Object per salon and job seeker
  (`ConversationRoom`, `/v1/me/conversations/{id}/live`, `/v1/employer/salons/{salonId}/candidates/{userId}/live`). Whoever has it open isn't also pushed or emailed.
  A message from the other side plays a soft tone instead (both sides, website and app; the same file in
  `apps/web/src/assets/message.wav` and `apps/mobile/assets/sounds/message.wav`). The app's tone uses `expo-audio` (a new native module: needs a new dev build) and is quiet on silent.
  A message while the app is open on another screen shows a quiet card at the top (`MessageNotice`, a light
  tap and the message tone, with the salon's logo and the sender's photo overlapping) instead of the
  phone's banner (D-15). Without message pushes (off, not allowed, or locally) the 15-second inbox check
  brings the same card when the unread count goes up.
  `bun run phone` / `ios:device` forward the socket too (restart them to pick that up). On the website the
  conversation is shadcn's chat parts (`message`, `bubble`, `message-scroller` in packages/ui): a fixed-height
  window that keeps to the newest message, with a jump-down button when reading further up. The
  website's router restores scroll positions only when you change page, not when a page reloads its
  data (`src/router.tsx`), which used to pull the conversation back up after each new message. In the
  app, reading further up keeps your place when a message arrives, and a button over the reply box says
  "2 new messages" (or just points down) and takes you to the newest.
- The app's Inbox badge stays current without a socket: a push re-checks it, as do coming back to the
  app and switching tabs; when message pushes don't reach the phone (turned off, not allowed, or the API
  can't send them, as locally without an APNs key: `PUT /v1/me/push-device` says `delivered`), it also
  re-checks every 15 seconds while the app is open (`hooks/use-fresh-inbox.ts`). Locally there is no APNs
  key, so that is how the badge updates on a phone or the simulator; with pushes it updates at once.
- Admin: staff can edit a salon's details (name, place, contact details) from its page (`PATCH /admin/v1/salons/{id}`,
  `salons:moderate`); a new place redirects, as when an owner changes it.
- One salon area for all your salons (D-20):
  - **API:** `GET /v1/employer/jobs`, `/v1/employer/applicants` and `/v1/employer/conversations` across
    every salon you're on (optional `salonId`), from the new `employerDesk` scope. Applicants and
    conversations carry `salon {id, name}`. `GET /v1/employer/salons` has each salon's `unreadMessages`.
  - **Website:** the `/employer` area is a shadcn sidebar layout (`components/salon-shell.tsx`), without the
    site's header and footer. Hiring: Overview, Jobs, Applicants, Messages. Your salons: each with Overview,
    Team, Billing and Salon details. Your account at the bottom. Messages has a filled badge with the
    unread count across your salons, read again on each page and every 30 seconds while the tab shows.
    With the sidebar collapsed to icons, a dot on the Messages icon instead (the tooltip gives the count).
  - **Posting a job:** "Post a job" (`/employer/jobs/new`) starts by choosing the salon.
  - **Old links:** `/employer/{salon}/applicants`, `/messages` and `/jobs/new` redirect to the new pages.
    The reply email now links to `/employer/messages?salon=…&with=…`.
- The app's salon side (D-20): a salon's account sees only these tabs; there's no switching since D-61.
  - **Tabs:** Jobs (live, drafts, ended), Applicants (by status, and by salon when there are several),
    Messages (unread badge) and Account.
  - **Screens:** a job (close or relist, its applicants), an application (status, message, show number), a
    full profile, and the conversation (live, with quick replies).
  - **Website only:** billing (D-55 moved posting and editing jobs, details, photos and the team into the app).
  - **Notices:** a salon's notices open the job or conversation (one for the other kind of account does nothing).
  - **Fixes:** salon owners are no longer sent to set up a job seeker profile when they sign in to the app.
  - **Local:** a "Demo salon owner" sign-in, and the demo seed now makes owner1 an owner of owner2's salon
    too (two salons to try).
- The app's portfolio photo viewer (a profile's photos, on both sides) works like a phone's own: swipe
  sideways between photos, swipe down to close (the photo follows the finger as the background fades),
  pinch or double tap to zoom (double tap zooms in around the spot tapped, and out again; then drag
  around the photo), and tap to show or hide the counter and caption
  (`components/image-viewer.tsx`, with Gesture Handler 3 and Reanimated, already in the build).
- Adding portfolio photos in the app: choose several from the library at once (up to the slots left
  of 24, in the order tapped; `pickImages`), each with its own caption, uploaded one by one. The
  camera still takes one. Photos over 8MB are left out with a note; if an upload fails, the ones not
  yet added stay picked.
- The app's "How salons contact you" is two switches, "In-app messages" and "Phone" ("Salons will
  see your mobile number"), saved as you flip them; at least one stays on, and they map to
  `contactBy`. The website keeps its three options for now. Fixed: it turned Messages off for accounts without an email (a rule from before
  D-19); like the API and the website, only showing the mobile needs one.
- The app's "Visibility and sharing": the choices have icons (globe, shop, eye crossed out) and
  shorter wording (`PROFILE_VISIBILITY`, so the website's Sharing page has the new wording too).
  `RadioList` keeps the tick's space, so choosing doesn't move the text, on every screen that uses it.
- Notification settings for salon teams (D-20): two topics, "New applicants" and "Replies from job
  seekers" (`applicants`, `replies` in `NOTIFICATION_TOPICS`, each with a `side`). The new-applicant and
  reply notices now go under them. The app's Settings shows the topics of the side it's on. Older apps
  that send only the job seeker's topics leave the salon ones as they were. No website settings page yet,
  on either side.
- Face ID to open the app (D-21): with it on, the app asks for Face ID, Touch ID or a fingerprint (or the
  phone's passcode) when it opens with a saved session and after five minutes away
  (`lib/biometric-lock.tsx`, `expo-local-authentication`). It's offered once after a code sign-in and is
  a switch in Settings. "Sign in another way" signs out. Signing out forgets it. A new native module:
  rebuild the app (`bun run ios:device` on a phone, `npx expo run:ios` for the simulator).
- The app's first launch (D-24, in steps): signed out, it opens on a welcome screen. A muted looping
  video plays behind three swipeable lines, with "Get started" and "Sign in". "Get started" asks who you
  are. Looking for work goes to sign-up; hiring for a salon points to the website, or to sign-in for
  people already on a salon's team. Signing up and signing in are one screen led by the mobile number
  (+61 already there); email, Apple and Google are under "Other ways to sign in". The video
  (`apps/mobile/assets/video/welcome.mp4`) is for now Matt's watermarked Shutterstock preview (`docs/media/3893850543-preview.mp4`,
  a comb through dark hair; 3–18 s, CRF 30, 1.7 MB; 2026-12-09): swap in the licensed file before release. `expo-video` is a new native module: rebuild the
  app.
- Setting up a new job seeker in the app (D-24): after their first code, one question per screen with
  progress bars, in `app/(app)/setup/`:
  1. name;
  2. roles and years;
  3. postcode only: the suburb and state come from it (`GET /v1/places/{postcode}`, which asks
     which suburb when there are several), then travel distance;
  4. work rights, which saves the profile;
  5. photo;
  6. notifications;
  7. Face ID.

  Then "You're in", which points them at finishing their profile. It replaces the Edit profile
  form's onboarding mode. The notification prompt and the Face ID pop-up wait for their own steps.
  Tried in the simulator with a new local account (`setup-test@salonstaff.test`).
- Profile strength and keeping it current (D-24). The score (`profileStrength` in `rules.ts`) is now
  shared by the website's meter and the app.
  - **App:** Profile opens with the score, the next thing to add and what's missing. Jobs shows a bar
    while the score is under 70%, and applying says what the salon will see missing.
  - **Last updated:** profiles have `updatedAt`, which moves with any change, portfolio and
    experience included.
  - **90-day check:** after 90 days, Profile asks "Still looking?". "Yes, it's current" calls
    `POST /v1/me/profile/current`.
  - **Not tried:** the apply screen's note.
    Reminders by push or email: later.
- Profile editing in the app (D-24):
  - **Dates:** "Can start from" (default today) and experience dates (Started, and Finished unless "I
    still work here") use the phone's own date picker (`DateField`, on `@expo/ui`).
  - **Years:** set with − and + on Edit profile too.
  - **Theme:** the app's colours follow the appearance setting at once, so they change together with
    iOS's.
  - **No email, no email notices:** on an account with no email the app's email switches are off
    and can't be turned on, with "Add an email". A topic's notices (messages, applications…) no
    longer come by text instead; only notices that always go do (`notify`).
  - **Push switch (2026-12-07):** Settings starts with "Push notifications", on or off for this
    phone, above the topics (whose push switches go dim while it's off). Off has the API forget the
    phone (`DELETE /v1/me/push-device`) and stays off on this phone across launches. On asks iOS if
    it never has; once someone has said no there, iOS won't ask again, so it opens iPhone Settings,
    and the app sends its token when they come back. While pushes are off, Profile shows "Turn on
    notifications"; closing it hides it for 30 days (`components/push-prompt.tsx`). Replaces the
    "Notifications are off" warning.
  - **Verification badge:** "Level n of 2" is gone. It shows the two checks it counts (your ID, then
    right to work) as ticks, and what to do next. While the ID check is off (D-29) it leaves the ID
    out: "Right to work checked" once that passes (2026-12-07; it used to stay "Not verified yet").
  - **Pay:** the least someone would take is no longer shown to salons. The candidate view leaves it
    out (`candidateJson`); it's kept for matching. There's no salon search for people yet to match
    it in.
- Locally with `TWILIO_VERIFY_SERVICE_SID` set, the app can't text a code to a number outside
  `TWILIO_LOCAL_ALLOW` (it says so); use your own number, an email code under "Other ways to sign in",
  or the demo buttons.
- Adding a salon (D-22, proposed; migrations 0014, 0015):
  - **Wizard:** "Add a salon" (`/employer/onboarding`) asks for the name and postcode, offers listed salons
    with a name like it nearby (`GET /v1/salons/matches`, `nameMatchScore`), then claims the one picked or
    takes a new salon's details (an ABN that's already listed offers that listing's claim), then a cover
    photo and logo. The listing's own claim page uses the same claim steps.
  - **Claims by code:** the ABN is optional when a code proves it (checked if given; still needed
    for a staff check; migration 0015). A six-digit code to the listing's own email (the link still works) or by SMS to
    its own mobile (`GET /v1/salons/{id}/claim-options`, `POST /v1/claims/{id}/code`); 5 wrong codes, a
    new one every 5 minutes at most, each start counts towards the day's 5; the claimant ticks that they
    run it. A landline, or a mobile if asked, gets a call that reads out the code (Twilio Voice, 8am to 8pm the salon's time;
    `TWILIO_VOICE_FROM`); locally the call's words go to Mailpit as `call+<number>@local.test`. The
    admin claims queue shows the proof used.
  - **Photos:** a cover photo (`salons.hero_key`) and logo (`/v1/employer/salons/{id}/hero`, `/logo`,
    owners), on the wizard's last step and the Salon details page.
  - **Salon page:** cover photo with the logo over its edge, place and badges, website and Instagram
    buttons, about, jobs, and a contact card with icons. Directory cards show the logo.
  - Tried locally in the browser: finding 101 Barbers, claiming it by SMS code (a wrong code, then the
    right one), uploading both photos, the public page on desktop and phone widths, and starting a
    claim by call on a landline listing (106 Hair Design). Calls not yet tried through Twilio.
- Twilio Verify (D-23; migration 0016): when `TWILIO_VERIFY_SERVICE_SID` is set, sign-in and
  mobile-change SMS codes and claim codes (SMS to a mobile, a call to a landline) are sent and checked
  by Verify; codes last 10 minutes. Locally, real texts and calls only go to `TWILIO_LOCAL_ALLOW`
  (yours); everything else still goes to Mailpit. Staff changing a listing's phone now confirm with a
  passkey (`salon.change_phone`), as for its email. Setup in docs/runbooks/twilio.md. Not yet tried
  against Twilio (needs Matt's subaccount and service).
- Secret scanning: `.gitleaks.toml` allows the made-up test secret in `apps/api/test/hardening.test.ts`
  (gitleaks flagged the committed line, so `bun run ci` stopped at its first step).
- Admin: a person's page has "Reset verifications" (`checks:review`, so support and owners). It clears
  all their checks (identity, work rights, qualifications) and their verification IDs, deletes any
  certificate still waiting, and is audited (`user.verifications_reset`, with the reason). Route:
  `POST /admin/v1/users/{id}/reset-verifications`.
- No Dependabot and no GitHub secret scanning: `.github/dependabot.yml` is gone (it only sent weekly
  bumps for the Actions and the app's npm packages; its alerts and security updates were already off),
  and GitHub's secret scanning and push protection are off in the repo's settings (2026-11-28). Secrets
  are checked only by gitleaks in `bun run ci`, so run it before pushing; dependencies are updated by hand.
- App tabs (2026-12-01): Saved is no longer a tab; a bookmark button on Jobs opens it. The Profile
  tab shows the person's photo (drawn round with `react-native-view-shot`, a native module: rebuild)
  (the dot it had while the profile listed something to do was dropped on 2026-12-10, D-44). The
  Profile tab's details card is now a "View profile" button: the whole profile as salons see it
  (one `ProfileView`, also the salon side's candidate screen), with Share when it's public.
  Experience, qualifications and endorsements are edited as full-width rows with swipe actions
  (Delete; Show/Hide, Cancel). Not yet tried on a phone.
- Job seeker app review (2026-12-01): shorter wording everywhere; full-width list rows; one status
  colour per application status (`lib/status.ts`); no letter avatar for salons without a logo. Native
  controls: header search on Jobs, header buttons (Saved, Save/Unsave a job, Save on Basics, Skills
  and Availability with a discard prompt, Share, Cancel on Apply), a header menu in a conversation,
  segmented controls (`@expo/ui`) for appearance, pay period and work-rights basis, camera or library
  when picking a photo. A closed job shows similar jobs. Not yet tried on a phone.
- App forms (2026-12-01), one pattern (`FormToolbar`): editing saves with a header Save that stays
  greyed out until something changes (Basics, Skills, Availability); adding opens a sheet with Cancel
  and Add/Send (a role, a qualification, asking for an endorsement), replacing the inline forms;
  pick-one and switch screens (contact, settings, visibility) still save on tap, as iOS Settings does.
- App pick-one sheets (2026-12-05): `SelectSheet` (Jobs' Role, State and Job type filters; an
  application's status on the salon side) is the platform's own bottom sheet
  (`@expo/ui/community/bottom-sheet`: SwiftUI on iOS, Material 3 on Android) in place of a slide-up
  `Modal`. It fits its list, swipes down or taps outside to close, and long lists scroll inside it.
  Tried on the iOS 26 simulator and the Android emulator (dark mode; Android's back button closes it too).
- App "Your profile" (as salons see it, 2026-12-06): a pencil in the top corner of each section
  opens where it's edited (`EditButton`; `ProfileView editable`, so never on a salon's candidate
  screen). The header card and About open Basics; Portfolio, Experience, Qualifications and
  Endorsements their own screens; Work, edited on three screens, opens a native menu (Roles,
  Specialties and brands, Job types and days). Empty sections show there too (never to salons),
  with a line on what goes in them and Add: About to Basics, Portfolio to its screen, and
  Experience, Qualifications and Endorsements straight to their add sheets. Pencils tried on the
  iOS simulator and the Android emulator; empty sections on iOS only.
- App switches (2026-12-06): the shared `Switch` sits in a plain View, because on iOS 26 a bare
  switch in a row taller than itself (New role's "I still work here") was drawn at the row's top.
- App role dates (2026-12-06): a role's Started and Finished are a month and a year, no day
  (`MonthField`: two capsules, each a native menu; months after today, or before Started, are
  greyed out). Neither platform's date picker picks a month alone. Availability keeps its full date.
  Tried on the iOS simulator and the Android emulator.
- App share link (Visibility and sharing, 2026-12-06): a QR code of the link, to show someone so
  they open the profile on their own phone (`QrCode`: `toqr` encodes, plain views draw it, always
  black on white), and the link is a row that copies it ("Copy", then "Copied" with a tick for two
  seconds and a haptic). Copying uses `expo-clipboard`, a new native module: needs a new dev build.
- App icon badge (2026-12-06): the app's icon shows their unread messages, what the Inbox and
  Messages tab badges add up to, so one icon covers both sides (D-20). Every push carries the count
  (`unreadOnAppIcon` in `packages/db`; APNs `aps.badge`, FCM data `badge`), so it's right while the
  app is closed; the app keeps it right while open (`useAppIconBadge`) and clears it on sign-out.
  Someone on a salon's team now has their salons' unread loaded on either side. iOS shows the
  number once notifications are allowed; on Android, launchers that show counts do, the rest a dot.
  Reading messages on the website leaves the icon as it was until the app opens or the next push.
- App icon shortcuts (2026-12-06): a long press on the app's icon offers "Your profile" and "Share
  profile" (Visibility and sharing) to anyone with a job seeker profile; cleared on sign-out
  (`useHomeShortcuts`, with `expo-quick-actions`, a community module whose version table stops at
  SDK 54: needs a new dev build). Patched (`apps/mobile/patches/`, applied by `patch-package` on
  install): under iOS's scene life cycle a shortcut that launches the app was lost; it is now held
  until JS listens. On Android each has an icon (Material Symbols `person` and `share`, teal on
  white) written as drawables by `plugins/android-shortcut-icons.js`. In an Android dev build a
  cold start goes through the dev client's server picker, which drops the shortcut: test that in a
  preview build.
- App header icons on Android (2026-12-05): the Material Symbols for header buttons (`TOOLBAR_ICONS`
  in `header-items.tsx`) are drawn once behind the splash screen, so each button has its image on
  its first render: no "Stack.Toolbar.Button on Android requires an ImageSourcePropType icon"
  warning. A saved job's bookmark is drawn from the filled font (`@expo-google-fonts/material-symbols`,
  now a direct dependency): the regular font's `bookmark` is the same outline as `bookmark_border`.
- Dependencies updated 2026-12-01 (Expo SDK 58.1 in the app). The API's tests now use
  `@cloudflare/vitest-plugin`, the renamed `@cloudflare/vitest-pool-workers`. Vitest stays on 4.1:
  with vitest 5.1 the plugin's test Workers die after a few files (9 of 29 crash, each passing alone),
  so try 5 again with the plugin's next release.
- ID checks with Vericheck (D-25; migration 0017), replacing Stripe Identity. `POST /v1/me/checks/identity`
  starts a Vericheck session (`reference` our user ID; asks for name, age over 18 and the document's
  type, country and expiry; remembered) and returns `url` for the website plus `sessionId` and
  `captureToken` for the app's `@vericheck/react-native` screens. Results arrive at
  `POST /v1/webhooks/vericheck`: each delivery once (`webhook_events`, kept 30 days), the receipt checked
  against Vericheck's keys and our app ID, then the check keeps its receipt and `person_id`. Deleting an
  account, or staff resetting checks, first has Vericheck forget the person. Test keys only locally;
  without a key the mock page still stands in. Contract for the app: docs/identity-check.md; setup:
  docs/runbooks/vericheck.md. Tried by Matt against the local Vericheck on the website (2026-11-29):
  approved, with the receipt and person ID kept.
- The app's ID check uses Vericheck's native screens (`@vericheck/react-native`, a file dependency on
  ~/www/vericheck, on expo-camera): Verification → Verify my identity opens them full screen with the
  check's `captureToken`, then re-reads `GET /v1/me/checks` for the result. Without a Vericheck key
  locally, the mock page in the browser as before. `metro.config.js` resolves the SDK's imports from
  the app's own node_modules (one React). Needs a development build. Development builds ask for the
  test outcome. Not yet tried on a phone.
  - 2026-12-02: the capture screens' requests have a time limit (20s, 90s for photos), so an
    unreachable Vericheck shows its error page (Try again, close) instead of a spinner forever. A
    pending check offers "Start again". `bun run phone` / `ios:device` set the capture address from
    the Mac's current one (a fixed one in `.env.local` went stale and caused the hang). Their
    forwarder now passes a WebSocket's subprotocol on, so the site over the network (:8892) no
    longer reloads itself endlessly (Vite's `vite-hmr` socket kept failing).
- The website no longer asks the API who's signed in when a page request has no session cookie
  (`apps/web/src/lib/session.ts`), so signed-out page views don't log a `GET /v1/me` 401 each.
- Admin Checks queue is a table (person, check, what they sent, ID check, sent, status). A row opens
  a review panel: what they sent and the document, the person (contact, suburb, declared work rights,
  work, bans and open flags) and all their checks with status and verification ID, then Approve (one
  click, optional note) or Reject with a reason from `CHECK_REJECT_REASONS` (packages/shared, per
  kind) or Other in staff's words, previewing what the person is told. After a decision it moves to
  the next one waiting. The decision route takes `reason` (no reason counts as `other`, so a `note`
  is needed); `rejectionMessage` builds the stored note and the email. Queue rows carry
  `person.id_verified`.
- Admin Listing claims work the same way: a table (salon, claimed by, ABN and whether it matches,
  proof, sent, status), and a review panel with the claim, the listing and the claimant (as above,
  plus the salons they already manage). Approve still asks for a passkey; Reject takes a reason
  from `CLAIM_REJECT_REASONS` or Other (`claimRejectionMessage`); `POST /admin/v1/claims/{id}/reject`
  takes `reason`, and no reason needs a `note` as before. The person block is
  `apps/admin/src/components/person-review.tsx`, shared by both panels. Both tables and decided
  panels checked in the browser (2026-11-29); nothing was waiting locally, so the Approve and
  Reject forms haven't been clicked through there (the API tests cover the decisions).
- Headline and about written with AI (D-26): "Write with AI" under the About field on the website's
  Basics form and the app's Edit profile, once a profile is complete (everything a job seeker fills
  in themselves; `aboutDraftReadiness`). It fills both fields to edit and save; before then it
  says what's still to add. `POST /v1/me/profile/about-draft` calls Claude Opus 5.5 with only the
  work facts (never last name, contact details, pay or work rights), saves nothing, and allows 10
  a day (audit entries `profile.about_drafted`). Needs `ANTHROPIC_API_KEY` (set in production 2026-12-07); locally without
  it a template stands in. Not yet tried against Anthropic or in the app.
- Withdrawing an application (D-27): the applicant can withdraw an undecided application from its page
  on the website or in the app (`POST /v1/me/applications/{id}/withdraw`). It becomes `withdrawn`
  in their list; salons stop seeing it anywhere and lose the access applying gave, and the job's
  applicant contacts are told. Applying again while the job is open brings the same application back as new (dated then, counted in the day's applications, and the salon is told as for any application). Salons can't set `withdrawn`.
  Not yet tried in a browser or the app (API tests cover it).
- The privacy page says what "Write with AI" sends to Anthropic (D-26), and what "Catch me up" sends (D-30).
- AI catch-up of a conversation (D-30): "Catch me up" at the top of a salon's conversation on the
  website, and the sparkles button in the app's header, once there are 2 written messages. Claude
  Opus 5.5 sums up where things stand in a sentence and up to 5 points. It's kept in the thread as
  a note from the AI assistant, after the last message it covers, for the salon's whole team; the
  job seeker never sees it. Each person can fold one away (stays folded for them), and anyone on
  the team can delete one for everyone (migration 0022, `catchUps` on the conversation,
  `PATCH`/`DELETE …/catch-ups/{id}`). `POST /v1/employer/salons/{salonId}/candidates/{userId}/summary`,
  20 a day per person (audit `conversation.summarised`), 9 API tests. Kept catch-ups not yet tried
  in a browser or the app (the app needs the dev build with `expo-audio`).
- Locally, `TWILIO_LOCAL_REDIRECT` (one number, yours) sends every real text, call and Twilio Verify
  code to that number instead of the one asked for, so claims on real listings and sign-ups with
  made-up numbers can be tried on a phone. Texts start "[Local test, for +61…]" and calls say who
  they were for. Ignored deployed. Not yet tried against Twilio (tests fake it).
- App Review and safety (D-28; migration 0018):
  - **App Review's account:** with `APP_REVIEW_EMAIL` and `APP_REVIEW_CODE` set, that address signs in
    with that six-digit code and nothing is emailed. It counts as having a verified mobile, so the
    reviewer can apply for a job (2026-12-07). Unset, no such account. docs/runbooks/testflight.md.
  - **Blocking a salon:** from a conversation's menu (app and website). It's hidden from too, and
    can't message the job seeker or see their number even after an application. The hidden-salons
    lists say which are blocked.
  - **Reporting a salon's messages:** from the same menu, with a reason; blocks it unless unticked.
    Keeps a copy of the last 20 messages. 10 a day.
  - **Admin:** a Reports queue (`reports:review`), counted in the menu and on the Overview. Staff
    record "acted on" or "no action" with a note; acting on the salon is from its own page.
  - **Not tried:** in a browser or the app (API tests cover it). The privacy page mentions reports.
- **Log in as** (local development only): a button on a person's page in the admin portal (`users:ban`)
  opens the website (in the same tab) signed in as them, and gives a `salonstaff://dev-sign-in?token=…` link
  (and the bearer token) that signs a development build of the app in as them. `POST
  /admin/v1/users/{id}/sign-in-as` makes the session (audited `user.signed_in_as`; refused for a banned
  person); `POST /v1/dev/session` sets the website's cookie. Both 404 unless `ENVIRONMENT` is local, and
  the admin route also needs no Cloudflare Access in front; the button shows only where the staff picker does.
- Pictures for everyone (D-31): a salon's team can add, replace and remove a photo (website: Your
  account; app: the salon side's account tab, tap the photo or "Photo"). It's stored on the account
  (`users.photo_key`, migration 0020); a job seeker's stays their profile's photo. Same routes for both
  (`POST`/`DELETE /v1/me/photo`), `photoUrl` on `GET /v1/me` and on team members. The salon side now
  shows pictures where it showed names: the website's account menu, Team page, Messages (list and
  thread) and Applicants; the app's Messages, Applicants and conversation header. Each message carries
  its writer's picture (`senderPhotoUrl`), shown in both sides' conversations (by every message on the
  website, by the first of a run in the app), so job seekers see the team member who wrote. A job seeker's photo shows in a
  salon's conversations only while the salon may see their profile. 5 API tests. Tried on the
  website locally; not yet in the app.
- Pay per job (D-32, replaces D-05's Salon Plan and founding terms): posting is free while the admin
  Settings switch "Free job listings" is on (`site_settings.freeListings`, on by default; Matt turns it
  off). Then a job needs a $49 listing credit (30 days), or a free period staff give. A live job can be
  featured for $29 from its page (owners), for the rest of that listing; relisting clears it. Volume
  pricing by email, with staff giving credits. `payments.job_id` (migration 0021) ties a featured
  payment to its job. Subscriptions and plan cancelling are gone from the API, website and admin.
  Locally `FREE_LISTINGS=on|off` overrides the switch (tests use it). Tried locally: pricing page,
  billing page, featuring a job through the mock checkout. Fixed on the way: the website never
  forwarded `/api/v1` itself, so the mock checkout, mock ID check and dev login thought the API
  wasn't local.
- Hidden pay (D-33): a salon can hide a job's pay from job seekers (a checkbox on the website's
  job form, a switch on the job's page in the app; `jobs.hide_pay`, migration 0023). Only the salon's team sees it; the ad, lists, app and JSON-LD
  show no pay. The demo skin clinic's Dermal Therapist job hides its pay. Fixed on the way: a
  partial job `PATCH` reset `payPeriod` and `requireQualification` to their defaults. 2 API tests.
- Job ads and their salon (D-34): per job, the salon chooses whether the ad links to the salon's
  page and lists its other live jobs (checkboxes on the job form, both on; `otherJobs` on the ad).
  The app shows the salon's cover across the top of a job and the Apply screen, and has a salon
  page (cover, links, about, jobs). Salons have a TikTok handle beside Instagram (details form,
  salon page, JSON-LD, admin). Migration 0024. 2 API tests.
- Minimum experience (D-35): a job can ask for 1 to 40 years (website job form), shown on the ad,
  the app's job screen and the JSON-LD. The salon can hide it (a checkbox on the form, a switch on
  the job's page in the app); then only the salon's team sees it. Nothing is enforced. Migration
  0025. The demo Senior Colourist asks for 3 years; the Experienced Barber hides its 2 (new
  databases only). Fixed on the way: a job `PATCH` couldn't clear the pay or requirements (blank
  read as "not sent"); `null` now clears them. 2 API tests, shared table tests.
- App audit (2026-12-05): every screen checked on an iPhone simulator and a Pixel emulator, light
  and dark, both sides, and polished to one look. The salon side's lists (Jobs, Applicants, Messages,
  a job's applicants) are cards with row dividers like the job seeker's; job cards show the salon's
  logo or its initials, and leave the salon line off on the salon's own page; the Jobs tab's filter
  chips scroll with the list, which stays mounted while it loads; Applications has a Withdrawn
  filter and "Active" leaves withdrawn out; an application with no messages says so. Android: the
  keyboard no longer covers forms or the chat composer (React Native 0.88 draws edge to edge, so
  `adjustResize` does nothing; `KeyboardAvoidingView` now pads on both platforms, offset by the
  header's height under a stack header: `hooks/use-keyboard-offset.ts`); the date picker's dialog
  mounts only while open (it used to stick); alert buttons are brand pink (`plugins/android-theme.js`,
  needs a native rebuild); the tab bar's photo no longer fades in dim. Locally a third sign-in
  button, "New job seeker (setup)", starts a fresh account at the setup flow. A quick API efficiency
  pass: a salon's conversation thread loads its messages and catch-ups together; a job seeker's
  thread derives "the salon has written" from the messages it loaded (one query fewer); the
  applicants route no longer reads the job twice; `notify` reads a person's notification settings
  once per message instead of once for push and once for email; the check purge is one UPDATE; the
  app de-duplicates concurrent `/v1/me` refreshes. Looked at and left (not done): caching site
  settings, `count(*) over()` for `/v1/jobs`, the shared-profile route's per-row reads, the app's
  15 s `/v1/me` poll.

### Launch
- Terms of use (`/terms`) and privacy policy (`/privacy`), finished 2026-12-03 without a lawyer's
  review (Matt's decision); the "Draft" notices are off, each says when it was last updated.
  - **Terms:** accounts (16 and over), no tolerance for objectionable content, Report and Block
    (reports looked at within 24 hours), job seekers' and salons' duties (applying needs a verified
    AU/NZ mobile and confirming work rights), what badges mean (the ID check is optional), what people
    post, that Salon Staff isn't the employer, the Australian Consumer Law, and Apple's EULA terms.
  - **Privacy:** what's collected and why (accounts, profiles, applications and messages, endorsements
    about referees, devices and the audit log, salons, the directory's public data), the checks
    (Vericheck's result and receipt, its face template for up to 2 years, visa details and
    certificates deleted on decision), Write with AI, reports and blocks, who sees what, each service
    and that most are in the US (database in Sydney), cookies and Cloudflare Web Analytics, deleting
    the account and what stays (the audit log, a salon's own messages), security, rights and the
    OAIC, 16 and over. `/privacy#delete-account` is the deletion URL for Google Play.
  - Linked from the site's footer and sign-in, the app's sign-up line and Settings → About. The app
    opens them with `openSitePage`: on iOS a sheet that a pull down closes (Android's in-app browser
    has no sheet), at `?view=app`, which leaves out the site's header and footer (the root layout);
    the terms↔privacy links keep it.
  - When the product starts collecting, sharing or keeping something new, change `/privacy` (and
    the store privacy label and data safety form) in the same change.
- Site settings and the ID check switch (D-29; migration 0019): the ID check is **off at launch**.
  The admin portal's Settings page (owners, `settings:manage`) turns "ID checks (Vericheck)" on or
  off, audited. `GET /v1/me` carries `features.idCheck`, `GET /v1/site/features` the same for public
  pages. While it's off: no ID check on Verification (website and app) unless the person already has
  one, nor on the profile's list of checks or the applicants' filter; profile strength leaves it out
  and scales to 100; the privacy policy and terms leave out Vericheck, the face template and the "ID
  verified" badge; deployed, starting one answers 503. Before turning it on: Vericheck's live key,
  the consent line on the ID check screens, and the store privacy forms (D-29).
  - **Tried locally:** the admin Settings page, switching it on and off, and the privacy policy and
    terms following it. **Not tried:** the app's Verification screen, and the website's Verification
    page signed in (API tests cover the switch).
- Launch decisions built (2026-12-03, docs/launch-checklist.md §1):
  - **Applying needs a verified mobile, not the ID check** (D-08): `eligibilityOf`'s `verify` blocker
    is now `mobile` (the account has an Australian or NZ mobile). The apply form's tick box, "I live
    in Australia and have the right to work here", is required (`confirmsWorkRights: true`) and kept
    in the application's audit entry. The ID check stays optional and earns the badge. Salons'
    notices say "New applicant".
  - **NZ mobiles** for accounts: `normaliseMobile` takes `+64 2…` (international form only, as a
    leading 0 is Australian), on sign-in, adding a mobile and Better Auth's validator. The app's
    phone field switches 🇦🇺 +61 / 🇳🇿 +64 from the flag. Listing and claim numbers stay Australian.
    Twilio's geo permissions need New Zealand too (twilio.md).
  - **Day one wording:** salons can't search profiles yet, so the app's welcome, the setup's last
    screen and the visibility choices say salons "will be able to find you", not that they can.
  - **Reports email staff:** a new report emails every active staff member who can review reports
    (owner, support), with a link to the admin Reports queue.
  - **Data credits** in the website's footer: Overture Maps Foundation, the Australian Bureau of
    Statistics and the Australian Business Register, with their licences (D-09).
  - **Not tried:** in a browser or the app (API and shared tests cover the rules); a NZ number
    through Twilio.
- Cloudflare's security suggestions (2026-12-12): `/.well-known/security.txt` served from the
  dashboard (Contact `support@`), DMARC Management on (DMARC still `p=none`; to `p=quarantine` once
  the reports show only Resend), Bot Fight Mode left off on purpose (D-58). First-deploy.md §3b.
- Store graphics: the screenshots (above), Play's icon and its feature graphic, in
  `apps/mobile/store/`, from local demo data with Unsplash photos: docs/store-listing.md.
Job seekers first, in the app (iOS and Android): docs/launch-checklist.md (decisions, what App Review needs, keys and
deploy, testing on a phone, growth).

### Known issues
- Security audit (2026-11-27): 34 findings in docs/security-audit.md. Most are fixed (its "Where it stands" lists them; migrations 0012 and 0013); what's left needs Matt's decision, a setting in Stripe, Twilio or R2, or is listed there as not done.
- Not yet tried for real: SMS to the old number after a mobile change (Twilio), and the share
  page's preview card on Facebook, LinkedIn or WhatsApp (share pages stay open behind the holding
  page, so it can be tried now).
- Not yet heard: the message tone, in a browser or on a phone (the website build emits it; the app
  needs a dev build with `expo-audio`). Not yet seen: the app's in-app message notice (needs a real push).
- Not yet tried: a live conversation on a real iPhone through `bun run ios:device`'s forwarder (locally).
  A deployed one, a salon on the website with a job seeker, worked on 2026-12-19.
- Not yet tried in a browser: the Team page, invite page and employer account page (API tests cover the
  flows). The salon area's Overview, Jobs, Post a job, Applicants and Messages were tried locally with two
  salons, on desktop and phone widths.
- The app's salon side was tried on the iPhone simulator and the Android emulator (lists, a job, an
  application, the conversation with the keyboard up, switching sides, signing out and in, and for
  D-55 posting, editing, publishing and closing a job, changing a status, salon details, the listing
  switch, inviting and withdrawing an invite). Not yet tried there: sending a message, showing a
  number, changing a logo or cover photo, a manager's read-only
  view, or opening one from a push.
- The app's list continuation (Return after "- item") can drop a character typed in the same instant
  as Return, as the simulator types; at a person's speed it keeps up.
- Not yet tried for real: connecting Google/Apple from the account page (needs keys; the API side is
  Better Auth's `link-social`).
- Not yet tried for real: a live Stripe payment, Vericheck (off at launch, D-29) and the ABR lookup.
  Tried against production (2026-12-19): SMS sign-up and the whole setup, Google/Apple sign-in,
  pushes on iPhone and Android, photo and portfolio upload (HEIC too), Write with AI, a live conversation.
- Not yet tried on PlanetScale: migration 0003 creates a PL/pgSQL trigger function (plain Postgres; should work).

### Decided, deferred (not built)
- The rest of D-41 (2026-12-08): App Attest and Play Integrity for the app's code requests, and the
  migration that drops `users.role`. Everything else in D-41 is built. Job seekers who signed up by mobile
  before step 4 have no email until they add one, so can't use "Lost your number?". Once the app
  with the email step is what everyone has, the API could require an email for a new profile.
- Passkeys (D-21): signing in with Face ID on a new phone or on the website. Needs Better Auth's passkey
  plugin, the domain linked to the app and a native module. Best done once the site is deployed.
- The rest of applicant trust (D-08, docs/applicant-trust.md): work rights matched per job, held applications (My VEVO emails are built). Deferred until after the initial phase;
  needs more thought (Matt). Built for launch: a verified AU/NZ mobile and the work-rights tick box to
  apply, the ID check optional, and the daily application cap.
- Identity provider for a later DVS check: research and shortlist in docs/idmatch-research.md.

### Proposed (not decided)
- Revenue plan (docs/revenue-plan.md, 2026-12-04, redone for D-32): Matt's target is $10k a month, about
  200 paid jobs a month, or fewer with volume deals. That's a big share of the ~980 hair and beauty ads posted
  a month, so the plan is cheap enough to win SEEK's posters and bring in salons that only post on Facebook,
  and volume deals with chains. Free listings stay on until salons get applicants.
- Marketing plan (docs/marketing-plan.md, 2026-12-04): A$500 a month to start (Meta, one creator, Apple
  Search Ads), Facebook groups joined openly as Matt, 3–5 short videos a week, the AHC and colleges. To build
  first: record where each sign-up came from. Decision for Matt: Meta's pixel or Conversions API (the launch
  checklist says no tracking SDK).
- Importing jobs from elsewhere (docs/job-sourcing-research.md, research 2026-12-04): SEEK's jobs can't be had
  (SEEK owns Jora; robots.txt and terms block everyone else). Legitimate sources are a few hundred link-out jobs:
  chains' own careers systems, Careerjet/Talent.com/Jooble publisher feeds, JobAdder's job board partner
  program. Suggested order: `JobPosting` markup for our own jobs first, then imports kept separate and labelled.
- Listing checks (docs/listing-checks.md): a script run on demand that finds closed listings and fills in missing
  phones and emails from salons' own websites, reviewed before anything changes.

### Not done yet
- Drop the Salon Plan's leftovers in a later migration (D-32): `salons.founding`,
  `stripe_subscription_id`, `subscription_status`, `subscription_current_period_end` and the
  `launch_terms` table.
- Drop the salon billing columns (`salons.listing_credits`, `free_until`, `stripe_customer_id`) and
  the `salon_invites` table in a later migration, now that D-76 is deployed (2026-12-19).
- Drop `salons.owner_id` in a later migration, once deployed code no longer reads it (D-11). Likewise
  `seeker_profiles.phone`, `pay_expectation` and `qualifications` (D-13), and `application_messages`,
  `applications.last_message_at`/`salon_read_at`/`seeker_read_at` and `profile_contacts.message`/`read_at`
  (copied into conversations by migration 0011, D-19).
- Salons searching and browsing job seeker profiles (by role, place, pay, availability): next (D-13); whether
  it's paid is open since D-32. Salons reporting job seekers (job seekers can report salons, D-28).
- Nothing runs on GitHub while developing locally: CI only runs when a deploy calls it (none yet). Run
  `bun run ci` before merging. To check pull requests on GitHub again, add `pull_request:` to `.github/workflows/ci.yml`.
- First deployed 2026-12-06: the API, the admin portal behind Cloudflare Access, and the website showing
  its holding page (D-37). No staff member or directory data yet. Set up (2026-12-06): the Cloudflare account, the zone,
  R2 (both buckets, the CDN domain, the private bucket's 35-day rule), Cloudflare Access on the admin portal,
  and the PlanetScale database `salonstaff-production` in Sydney with Hyperdrive on its read/write-only role. Decided
  2026-12-06: a new Cloudflare account of its own (D-01), whose ID is now the `account_id` in each
  `wrangler.jsonc`; wrangler gets an account-owned API token from 1Password through `.envrc` (direnv); the
  domain is registered with AWS, DNS on Cloudflare. The runbook now covers moving the zone into it, Workers Paid, Hyperdrive with caching off, the private bucket's
  35-day rule, Email Routing for `support@`/`hello@`/`appreview@`, DMARC and the www redirect.
- Keys: all set (2026-12-19) except Vericheck's live key, needed once the ID check is turned on (D-29).
- Mobile app: tried on a real iPhone and Android phone against production (2026-12-19); still in TestFlight
  and Play internal testing, not released. No post image for Instagram/TikTok (the website draws it).
