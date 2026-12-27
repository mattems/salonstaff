# App Review: replying to "Information Needed" (Guideline 2.1)

_Written 2026-12-27, for version 1.0's first submission._ Checked against the code, the last archive
on this Mac (build 202612260619) and the live API and website that day. Nobody has checked App Store
Connect: which build was submitted, or what's in its fields. Never put the real mobile or code in this file.

1. [Gaps that could get it rejected again](#1-gaps-that-could-get-it-rejected-again)
2. [The reviewer's sign-in](#2-the-reviewers-sign-in)
3. [The screen recording](#3-the-screen-recording)
4. [The reply to paste](#4-the-reply-to-paste)
5. [The Notes field to paste](#5-the-notes-field-to-paste)

## 1. Gaps that could get it rejected again

**Gaps 3 to 6 are fixed (2026-12-27).** The API and website are deployed, and the fixes are in build
202612270609 on TestFlight, the build to submit. All four were tried in the iOS Simulator against the
local API (2026-12-27), not on a phone. Gap 2 is done. Gap 1's video stays for this release and is
replaced in the next one (Matt, 2026-12-27). Gap 7 is still open and is Matt's to do.

### Fix before replying

| # | Gap | Where | Fix |
|---|---|---|---|
| 1 | **Left for the next release (Matt, 2026-12-27). The welcome video is an unlicensed Shutterstock preview.** The file in the build has "shutterstock" across it. The app darkens the video so much that it's hardly visible on screen, but Apple asks about rights to third-party material and we have none for this (5.2.1). | `apps/mobile/assets/video/welcome.mp4` and `welcome-poster.jpg`, used in `apps/mobile/src/app/(auth)/welcome.tsx:26` | License the clip or swap it. Build |
| 2 | **Done 2026-12-27: only the review salon's four jobs are live.** Seven old test jobs were live beside the review salon's four (section 2): "Testing Job" at Salon Studio 372, five at "Bella Rosa Hair" and one at "Hair", both in Fitzroy. Guideline 2.1 says to remove placeholder content. The six Fitzroy ones look like Google Play's test robot: name and postcode are the setup form's own placeholders, and one appeared 40 minutes after the 26 December build. D-59's screen misses them, as those accounts now have a salon. | Live `GET /v1/jobs`; placeholders in `apps/mobile/src/app/(app)/salon-setup/find.tsx:77` | Delete them in the admin portal, and check again after each Play upload. No build |
| 3 | **Fixed: a new account couldn't be deleted until setup was finished** (5.1.1(v)). A job seeker's setup steps (until the profile is saved) and a salon's first two now offer Delete account beside "Not you? Sign out", and a salon can **Skip for now** instead of giving an ABN. | `apps/mobile/src/components/setup-screen.tsx`, `lib/delete-account.ts`, `salon-setup/find.tsx` | Done. Build |
| 4 | **Fixed: reporting and blocking only covered a salon's messages** (1.2). Job ads and salon pages have Report, salons can report and block a job seeker, and a basic word filter covers ads, pages, profiles and messages (D-81). Photos aren't filtered: people report them. | `apps/mobile/src/app/(app)/inbox/report.tsx`, `apps/api/src/routes/reports.ts`, `packages/shared/src/objectionable.ts` | Done. Build and API |
| 5 | **Fixed: buttons led to the holding page.** "Your salon area on the website" is gone, "View salon" opens the app's own page, and Share on a salon's job shows only once the website is open. | `(tabs)/(salon)/salon.tsx`, `inbox/[id].tsx`, `hire/job/[salonId]/[id].tsx`, `hooks/use-site-open.ts` | Done. Build |
| 6 | **Fixed: AI use wasn't disclosed or agreed to in the app** (5.1.2(i)). "Write with AI" names Anthropic and asks before the first draft. "Catch me up" is off in the app, as the job seeker whose messages it sends isn't asked; the website still has it. | `apps/mobile/src/lib/ai-permission.ts`, `components/ai-write-sheet.tsx`, `hire/conversation/[salonId]/[userId].tsx` | Done. Build |
| 7 | **The ID check is on in production,** though STATUS.md and D-80 say off. The app now asks for a photo of ID and a selfie, and the privacy label drafted in store-listing.md leaves both out. | Live `GET /v1/site/features` says `idCheck: true`, `manual` | Turn it off in the admin's Settings until approval, or update the label first (store-listing.md, App Privacy). No build |

### Likely questions, or lower risk

| # | Gap | Where |
|---|---|---|
| 8 | **Paid job ads.** 3.1.3(g) says ads shown in the same app, "boosts" included, must be bought with In-App Purchase. Nothing is on sale today: listings are free, and the website that sells them is closed. Turning off "Free job listings", or opening the website with Featured on sale, brings this up. Three places in the app would then say to pay on the website, which 3.1.1 doesn't allow in Australia. Decide how to sell them before either. | `components/job-form.tsx:121`, `hire/job/[salonId]/[id].tsx:94` and `:200` |
| 9 | **Apple's sign-in isn't revoked when an account is deleted.** Apple says apps "should" revoke it. We keep only the identity token, so we can't. | `apps/mobile/src/lib/social-auth.ts:37`, `apps/api/src/routes/me.ts:959` |
| 10 | **Nobody can look at jobs without an account** (5.1.1(v)). Applying and messaging do need one, so it's defensible, but browsing doesn't, and the API already allows it. | `apps/mobile/src/app/_layout.tsx:90` |
| 11 | **Not tried on a real iPhone:** deleting an account (launch-checklist.md §5) and, on the salon side, sending a message, showing a number and changing a logo (STATUS.md, Known issues). Making the recording tries the first two. | |
| 12 | **iPad.** The build is iPhone only, but Apple may still review it on an iPad, where iPhone apps run in a window (2.4.1). store-listing.md says it doesn't run there. Try it in an iPad simulator. | Archive's `UIDeviceFamily` is 1 |
| 13 | **Screenshots** (2.3.3). The new set shows the real app, but STATUS.md says it isn't uploaded. Check which set is in App Store Connect. | `apps/mobile/store/ios-medium/` |
| 14 | **Fixed and live:** the privacy policy and terms said "Profile, then Delete account". It's Profile → Settings → Delete account. | `apps/web/src/routes/privacy.tsx`, `terms.tsx` |

Already fine: account deletion exists in the app for both kinds of account, Sign in with Apple is beside
Google, there are no payments or tracking in the app, and `/help`, `/terms` and `/privacy` open.

## 2. The reviewer's sign-in

**It works in production:** Matt signed in to both on the website on 2026-12-27. Both kinds of
account can sign in with a fixed six-digit code, and nothing is texted or emailed (D-28, D-61;
`apps/api/src/lib/auth-config.ts:78`). The API's tests for it pass (run 2026-12-27): both accounts
sign in, and the job seeker can apply.

Google Play's test accounts (D-59) are no help here: that's a screen for deleting the robot's
accounts, not a login.

| Account | How they sign in | Secret |
|---|---|---|
| Job seeker | Get started → Looking for work → the mobile → the code | `APP_REVIEW_MOBILE`, `APP_REVIEW_CODE` |
| Salon | Get started → Hiring for a salon → the email → the code | `APP_REVIEW_EMAIL`, `APP_REVIEW_CODE` |

**In production since 2026-12-27** (made-up people, photos from Unsplash, phone numbers reserved for fiction):
- **Salon:** Salon Studio 372, Moonee Ponds VIC, with a logo, cover photo and four live jobs (Senior
  Colourist, Senior Stylist, Apprentice Hairdresser, Salon Coordinator). They close on 26 January 2027.
- **Job seeker:** Jess Harper, with a full profile, applied for the first two. Shortlisted for Senior
  Colourist, with a message from the salon, so Report and Block can be reached.
- Its ABN was the Tax Office's; Matt swapped it on 2026-12-27.
- **Still to do:** steps 5 to 7 below. Take the jobs down once the app is approved.

**The steps** (1 to 4 are done; repeat them if a reviewer deletes an account):

1. Check the three secrets are there (this lists names, not values), and set any that are missing
   ([testflight.md](runbooks/testflight.md#app-reviews-sign-in-d-28-d-61)):

   ```bash
   cd apps/api && bunx cf workers secrets list --worker salonstaff-api
   ```
2. On your iPhone, sign in as the **salon**. Give it a real-looking salon with a logo and cover photo,
   and publish one or two realistic jobs. It needs a valid ABN. Mark the salon checked in the admin
   portal, so "Show number" works.
3. Sign in as the **job seeker** and finish setup, using an email inbox you can read. That step sends
   a real code, so a reviewer must never land on it. Add a photo, portfolio, skills and experience.
4. As the job seeker, **apply** to the salon's job. As the salon, **send a message** on that
   application. Only a salon can start a conversation, so without this the reviewer can't try Report
   and Block on messages.
5. Do step 4 with a second salon too, so there's still a conversation after the reviewer blocks one.
6. Sign out and in again as both, from the build you're submitting.
7. While it's in review, check both accounts daily. A reviewer who tests deletion wipes that account:
   the sign-in still works but starts from an empty setup. Jobs run out after 30 days.

Asking for more than 5 codes an hour for one account gets "too many" (`packages/shared/src/constants.ts:388`).

## 3. The screen recording

Record on your iPhone, on the latest iOS, with the build you're submitting (from TestFlight). The
welcome video (gap 1) will be in it.

**Before you start**
- **Use a real AU or NZ mobile that has no job seeker account.** It has to receive a text. If yours has
  one, delete that account first; this can't be undone. A new number gets 3 codes an hour and 5 a day,
  so you have one or two takes.
- Have ready: the review salon signed out, with a live job; an email inbox for the new account; a few
  work photos.
- Turn on Do Not Disturb. Add Screen Recording to Control Centre, microphone off.
- Don't film your real ID. Your number and email will be visible, so use ones you're happy for Apple to see.

**Part A: a job seeker registers and applies**

| # | Screen | Do |
|---|---|---|
| 1 | Home screen | Start recording. Open Salon Staff |
| 2 | Welcome | Swipe the three slides. Tap **Get started** |
| 3 | Who | Tap **Looking for work** |
| 4 | What's your mobile number? | Open **Terms of use**, close it. Enter the mobile, tap **Text me a code** |
| 5 | Enter the code | Enter the texted code |
| 6 | Setup | Name; email → **Email me a code** → the code; work; postcode; right to work. **Choose a photo** or **Not now**. **Turn on notifications**, and allow. Face ID: **Not now** |
| 7 | The last setup screen | Tap **Look at jobs** |
| 8 | Jobs tab | Scroll, try the **Role** and **State** filters, open the review salon's job |
| 9 | The job | Scroll the ad. **More** (top right) → **Report this job ad**, show the reasons, **Cancel**. Tap **Apply now** |
| 10 | Apply | Write a short cover note, turn on "I live in Australia and have the right to work here", tap **Send application**, then **Done** |
| 11 | Applications tab | Open the application |
| 12 | Profile tab | **Portfolio** → **Choose photos** → add one. Back, then **View profile** |
| 13 | Profile → **Verification** | Scroll it. Don't send anything |
| 14 | Profile tab | **Sign out**, and confirm |

**Part B: a salon posts a job and replies**

| # | Screen | Do |
|---|---|---|
| 15 | Welcome | **Get started** → **Hiring for a salon**. Pause on Apple, Google and email |
| 16 | Hiring for your salon | Enter the review salon's email, **Email me a code**, enter the fixed code |
| 17 | Jobs tab | Tap **+** (Post a job). Fill it in and scroll to the end, showing "Posting jobs is free for now." Tap **Save as draft** |
| 18 | Applicants tab | Open the application from Part A |
| 19 | The application | **Full profile**, back, then **Shortlist** and confirm |
| 20 | The application | **Messages** (or **Message** and their name). Send "Hi, can you come in for a trial on Tuesday?" |
| 20a | The conversation | **More** → show **Block** and **Report**, open **Report**, then **Cancel** |
| 21 | Account tab | Scroll it. **Settings** → **Delete account**: show the warning, tap **Cancel** |
| 22 | Account tab | **Sign out** |

**Part C: reporting, blocking and deleting the account**

| # | Screen | Do |
|---|---|---|
| 23 | Welcome | Tap **Sign in**. Same mobile, new texted code |
| 24 | Inbox tab | Open the salon's conversation. Reply |
| 25 | The conversation | **More** (top right) → **Report** and the salon's name |
| 26 | Report | Choose a reason. Show the **Block** switch, then turn it off. Tap **Send** |
| 27 | The conversation | **More** → **Block** and the salon's name → **Block**. Show the banner, then tap **Unblock** |
| 28 | Profile → **Settings** | Scroll past Help and About to the end |
| 29 | Settings | **Delete account** → read the warning → **Delete account**. It returns to Welcome |
| 30 | Welcome | Stop recording |

Expect 5 to 7 minutes. There's no paid content to show, and the reply says so. Step 26 sends a real
report: close it in the admin portal afterwards. Trim the ends in Photos and change nothing else.

## 4. The reply to paste

In App Store Connect: the submission → **Reply to App Review**, paste, then **Attach File** for the
video. Apple doesn't publish a size limit; if it's refused, use an unlisted link. The reply is plain
text and also fits in 4,000 characters.

**Only paste it once these are true,** as the text says so:
- Safety and section 4 (AI): the API is deployed and the build under review has the fixes for gaps 3 to 6.
- Section 6 says nothing about the welcome video, as we have no licence for it (gap 1). Don't tell Apple
  it's licensed until it is.
- Section 4: the salon directory has been imported to production. launch-checklist.md still has that
  open; if it hasn't, delete the sentence starting "Our list of salons".
- Section 5: the app is available in Australia only, as store-listing.md plans.
- Section 6: the ID check sentence matches the switch (gap 7). If you turn it off, delete it.

Replace everything in `{{ }}`.

<!-- reply:start -->
```text
Hello, and thank you for reviewing Salon Staff. Here is the information you asked for. The same details are in the App Review Information notes.

1. SCREEN RECORDING
{{Attached / link}}. Recorded on an {{iPhone model}} with iOS {{version}}, starting from launch. It shows registration, login, applying for a job, posting a job, messaging, reporting, blocking and account deletion. The app has no paid content or purchases, so there are none to show.

2. PURPOSE AND AUDIENCE
Salon Staff is a jobs app for the hair and beauty industry in Australia. Job seekers (stylists, barbers, beauty therapists, nail and lash technicians, aged 16 and over) make one profile with their experience and photos of their work, apply for jobs and message salons. Salon owners and managers post jobs, review applicants and reply. General job sites don't show a person's work, and many salons hire through social media. Salon Staff puts the job, the portfolio and the conversation in one place, and each applicant has a verified mobile number.

3. ACCESS
There are two account types. Both demo accounts use a fixed code, and no text or email is sent.
Job seeker: Get started > Looking for work > mobile {{REVIEW MOBILE}} > Text me a code > {{REVIEW CODE}}
Salon: Get started > Hiring for a salon > {{REVIEW EMAIL}} > Email me a code > {{REVIEW CODE}}
To change account, sign out at the end of the Profile tab (job seeker) or Account tab (salon). No sample files are needed.

4. EXTERNAL SERVICES
Sign-in: Twilio (text codes), Resend (email codes and notices), Sign in with Apple and Google (salon accounts only).
Hosting and data: Cloudflare, PlanetScale.
Notifications: Apple Push Notification service.
AI: Anthropic (Claude). It drafts a job seeker's headline and bio when they tap Write with AI. The app says so and asks permission before the first draft. It does not rank or choose applicants. Our website, not yet open to the public, can also summarise a conversation for a salon; the app shows those summaries but can't make them.
Data: the Australian Business Register, to check a salon's business number. Our list of salons is built from public business data (Overture Maps, Australian Bureau of Statistics, Australian Business Register).
Payments: none in the app. Our website is set up to use Stripe for salons (see 7).

5. REGIONS
The app works the same everywhere, with no region-specific features. It is for jobs in Australia and is offered on the Australian App Store only. Job seekers need an Australian or New Zealand mobile number to register, and must confirm they can work in Australia. New salons need an Australian Business Number.

6. REGULATED INDUSTRY AND THIRD-PARTY MATERIAL
Salon Staff is not in a highly regulated industry. It is a job board run by Studio 372 Pty Ltd, not an employer or a recruitment agency. Job ads, profiles and photos are posted by users under our terms. Public business data is used under open licences. An optional ID check asks for a photo of an ID and a selfie: only our staff see them, and they are deleted once checked.

7. IN-APP PURCHASE
None. The app sells nothing and takes no payments. It is free for job seekers, and posting jobs is currently free for salons. Our website, which is not yet open to the public, is set up to sell salons job listings and a Featured label for a job ad. Nothing is on sale there today.

SAFETY
Every job ad, salon page and conversation has a More menu with Report. Job seekers can block a salon, and salons can report and block a job seeker. A word filter stops offensive language in ads, salon pages, profiles and messages. We review reports within 24 hours, and can remove jobs and suspend accounts. Delete an account in Settings > Delete account, or during setup.

Kind regards,
{{Your name}}, Studio 372 Pty Ltd
```
<!-- reply:end -->

## 5. The Notes field to paste

App Store Connect → the version → **App Review Information**. Notes takes up to **4,000 bytes** (Apple's
reference, checked 2026-12-27). Keep it to plain characters: a curly quote or a long dash is 3 bytes.

- Tick **Sign-in required**. User name: the review mobile. Password: the review code. Apple says to put
  further accounts in Notes, so the salon's is below.
- Contact: your name, email and mobile with its country code.
- The conditions in section 4 apply here too.

These replace the notes in store-listing.md.

<!-- notes:start -->
```text
Salon Staff is a jobs app for hair and beauty workers and salons in Australia. There are two account types. Both demo accounts use a fixed code, and no text or email is sent.

JOB SEEKER DEMO ACCOUNT
1. Tap Get started, then Looking for work.
2. Enter mobile {{REVIEW MOBILE}} and tap Text me a code.
3. Enter code {{REVIEW CODE}}.
Try: Jobs (open a job, Apply now), Applications, Inbox (a conversation with a salon), Profile (photos, skills, experience).

SALON DEMO ACCOUNT
1. Sign out: Profile tab, Sign out at the end.
2. Tap Get started, then Hiring for a salon.
3. Enter {{REVIEW EMAIL}} and tap Email me a code.
4. Enter code {{REVIEW CODE}}.
Try: Jobs (+ to post a job), Applicants (open one, Shortlist, Message), Messages, Account.

Please use the demo accounts. A new job seeker needs an Australian or New Zealand mobile that can receive a text, and a new salon needs an Australian Business Number.

REPORT AND BLOCK (1.2)
Tap More (top right) on a job ad, a salon's page or a conversation. Job seekers can report and block salons; salons can report and block job seekers. A word filter stops offensive language. We review reports within 24 hours, and can remove jobs and suspend accounts.

DELETE ACCOUNT (5.1.1(v))
Job seeker: Profile, Settings, Delete account. Salon: Account, Settings, Delete account. Also offered during setup. It is immediate and permanent, so please try it last: the demo account will be empty afterwards.

PURCHASES
None. The app sells nothing and takes no payments. Posting jobs is currently free. Our website, not yet open to the public, is set up to sell salons job listings and a Featured label. Nothing is on sale there today.

SERVICES
Twilio (text codes), Resend (email), Sign in with Apple and Google (salons only), Cloudflare and PlanetScale (hosting, database), Apple Push Notification service, Anthropic Claude (drafts a bio on Write with AI, after asking permission; never ranks applicants), Australian Business Register (business number check).

REGIONS
The app works the same everywhere. It lists jobs in Australia and is offered on the Australian App Store only.

INDUSTRY
A job board run by Studio 372 Pty Ltd. Not a highly regulated industry, and not an employer or a recruitment agency.

SCREEN RECORDING
{{Attached to our reply / link}}. {{iPhone model}}, iOS {{version}}.
```
<!-- notes:end -->
