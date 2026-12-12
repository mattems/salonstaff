# D-41 Two sides on one account; job seekers sign in by mobile only

**Status:** Accepted (2026-12-08). Being built in steps; see "Steps". Changes D-02 (who may use which
sign-in), D-08 (Turnstile and the line-type lookup are built now), D-11 (joining a team no longer
makes you an employer) and D-24 (the app's front door, and email in setting up). **"Two sides on one
account" is replaced by D-61** (two kinds of account); mobile-only sign-in for job seekers, email in
setting up, "Lost your number?", the score and the bot protection stay.

**Problem.** An account had one role, `seeker` or `employer`, and it only went one way: creating or
claiming a salon or accepting a team invite made a seeker an employer for good (`makeEmployer`). After
that, every job seeker route refused them (`requireSeeker`) and they couldn't apply, so a stylist who
also manages a salon lost their profile, applications and conversations. And nothing but the app's
screens kept new job seekers to a mobile number: the API made an account for any sign-in method.

## Decision

**1. One account per person, with two sides instead of a role.**

- **The job seeker side** is open to an account with a verified Australian or NZ mobile
  (`phoneNumberVerified`), and only that. Their profile is made in setting up, as now.
- **The salon side** is open to anyone on a salon's team (`salon_members`, D-11).
- An account can have both, and nothing switches. Creating, claiming or joining a salon only adds a
  `salon_members` row; leaving takes it away.
- `requireSeeker` checks for the verified mobile instead of the role. `eligibilityOf` loses the
  "employer" blocker and gains "own salon": you can't apply to a job at a salon you're on the team of.
- `users.role` stops being read or written (`makeEmployer` goes, and the admin portal's role switch),
  then a later migration drops it. Admin counts "salon accounts" from `salon_members`.
- **Joining a salon's team hides your profile from that salon** (it's added to your hidden salons),
  so the people you work with don't see you looking. Leaving keeps it hidden; you can show it again.
- The app's side switch (D-20) stays as it is: it already shows the salon side only to people on a
  team. Now the job seeker side works for them too.
- **As built.** `sidesOf` in `rules.ts`; `GET /v1/me` has `sides: { seeker, salon }`, and keeps
  `role` (deprecated: `employer` when on a team) for apps from before this. An account with neither
  side (a new Google, Apple or email sign-up with no salon yet) is asked for a mobile on the website's
  Basics and the app's Profile tab before it can make a profile. The admin portal shows each person's
  sides and filters by them (`?side=seeker|salon`); its role switch is gone. Locally, a new demo job
  seeker from `dev-login` gets a random verified mobile, as a real one signs up with.

**2. Job seekers sign up and sign in by mobile code only.**

- One rule, `signInAllowed` in `rules.ts` (table-tested), checked by the API when a session is made:
  - **Mobile code:** always allowed.
  - **Google, Apple, email code:** allowed if you're on a salon's team, or if the account has no job
    seeker side yet (someone setting up a salon). Refused for a job seeker who isn't on a team, with a
    hint to use their mobile.
- So a new account made by Google, Apple or email is a salon account. It gets the job seeker side
  only by adding and verifying a mobile and setting up, like anyone else.
- Someone on a team can keep using any method on both sides: their account still holds a verified
  mobile. If they leave their last team, they're mobile only again; the account page says so, and
  Google and Apple can't be connected while you're mobile only.
- **As built.** `signInAllowed` in `rules.ts` is checked by the auth package when a session starts
  and when Google or Apple is connected (its database hooks, from the endpoint doing it), refusing
  with `MOBILE_ONLY` (403). App Review's account may use its email code. `GET /v1/me/sign-in-methods`
  says `mobileOnly`, and both account pages then show no Connect buttons. The website's `/sign-in`
  is the mobile alone, with "Salon sign in" (`?as=employer`) for every way; the app's sign-in is the
  mobile alone, and its welcome screen and "Hiring for a salon" page lead to "Salon sign in"
  (`as=salon`). A job seeker from before, with no mobile, uses "Salon sign in" to reach Google,
  Apple or email until they add one.
- **"Lost your number?"** A separate recovery route signs a job seeker in by a code to their verified
  email. Their mobile comes off the account until they verify one (a new number or the same), and the
  job seeker side stays closed until then. Audited, and the email is told.
- **Accounts that already exist.** A job seeker with no verified mobile may still sign in the way they
  always have, and is asked for a mobile before anything else. Once it's verified, they're mobile only.
- **As built ("Lost your number?").** `POST /v1/auth/recover {email, otp}`, after the usual email
  sign-in code. It runs Better Auth's email sign-in with a `recovery` flag: once the code is proven,
  a job seeker who'd be refused it has their number taken off (cleared, not kept unverified, so a
  number that's been passed on can sign up again) and every session ended (`loseMobile`), audited
  as `user.mobile_removed`, and the email is told. Anyone allowed an email code is just signed in.
  No account is made for an unknown address. The job seeker side now needs the verified mobile
  alone, so a profile made before (or kept after recovery) waits for one. If they sign out before
  adding a mobile, a mobile code makes a new account; their old one is reached by email until then.

**3. Email is verified in setting up, and counts towards a verification score.**

- A new step in the app's setting up (D-24), straight after their name, and the same in the website's:
  "What's your email?", then a 6-digit code to it. It uses `/v1/me/email` and `/confirm`. Required.
- An email already on another account is refused with a hint: sign in to that account and add your
  mobile there, so a salon owner doesn't end up with two accounts.
- **As built.** The app's setting up has the email step after the name (`/setup/email`), shown
  only to an account with no email; the website's Basics asks "What's your email?" before the
  profile form. Required by those screens; the API doesn't refuse a profile without one yet, since
  the released app has no email step. For an address already on another account, rather than
  saying so to whoever asked (which would tell anyone who has an account), no code is sent and that
  address is emailed: sign in there with Salon sign in and add your mobile (deleting the account
  just made first, if the mobile is on it). The answer is the same as for a free address.
- **Verification score**, `verificationScore` in `rules.ts` (table-tested), out of 100:
  mobile 20 (always, for a job seeker), email 15, ID checked 30, right to work checked 25, a verified
  qualification 10. The weights live in one constant. Salons see it on applicants and profiles. It's
  separate from `profileStrength` (how complete a profile is) and `verificationLevel` (the badge),
  which stay. As D-08 says, it counts only checks passed, never anything about who someone is.
- **As built (score).** `verificationScore` and `VERIFICATION_SCORE_WEIGHTS` in `rules.ts`. The
  check summary in `packages/db` (`summarise`) carries `mobile`, `email` (verified, and not a
  mobile sign-up's stand-in) and `score`, so every `verification` in the API has them: applicants,
  candidates, conversations, `GET /v1/me` and the person's own profile. The share page doesn't.
  The website shows it as a badge on applicant lists and the applicant panel, and with the mobile
  and email in the profile's verification panel; the app in the applicant row, the application
  and the profile. While the ID check is off (D-29) nobody can get the ID's 30.

**4. The app's front door.**

- The welcome screen keeps **Get started** (then "What brings you to Salon Staff?": looking for work
  goes to the mobile sign-up; hiring says salons are set up on the website) and **Sign in** for job
  seekers, by mobile only. "Other ways to sign in" goes from the job seeker's screen.
- A separate **Salon sign in** button opens a screen with Google, Apple, email code and mobile code.
- On the salon side: jobs (close or relist), applicants, messages and candidates' profiles, as D-20.
  Posting, paying, teams and salon details stay on the website. The app says "set up your salon at
  salonstaff.com.au" and never shows prices or links to buy (App Store rules).

**5. The website.**

- Job ads, salon pages and the directory stay public, for Google and Google for Jobs (D-07).
  Applying, saving, profiles and contacting a salon need the job seeker side.
- The sign-in page has two parts: **job seekers** (mobile, then the code) and **salons** (Google,
  Apple, email code, mobile code).

**6. Keeping bots out.** A verified mobile, one per account, does most of it. On top of that:

- **Cloudflare Turnstile** on the website before any code is sent (mobile or email) and before an
  account is made by Google or Apple. The API checks the token. Matt sets the keys; locally,
  Cloudflare's test keys.
- **App Attest (iOS) and Play Integrity (Android)** do the same job for the app's code requests,
  proving they come from our app on a real phone. Built after Turnstile; until then the app's
  requests rely on the rest of this list.
- **Twilio's line-type lookup** before a code goes to a number that isn't on an account yet (sign-up
  and changing your mobile): only real mobiles, so no VoIP or online numbers. It costs a little per
  lookup, so it isn't run for numbers we already know.
- **Tighter limits** in `LIMITS`: about 3 codes an hour and 5 a day to one number (now 20 and 60),
  and caps on codes and new accounts per IP. Mobile networks put many people behind one IP, so the IP
  caps stay generous.
- **Twilio Verify's Fraud Guard** stays on, and codes still go only to Australian and NZ numbers,
  which keeps away most SMS pumping (bots asking for texts to expensive numbers so we pay for them).

- **As built (Turnstile, lookup, limits).** Turnstile is checked by the API (`requireHuman`) on
  the website's sign-in codes and its Google or Apple sign-in (until D-56, also `POST /v1/me/email`
  and `POST /v1/me/mobile`, which now have a per-account cap instead), before anything is counted against the address, so a bot can't use up
  someone's allowance. Only requests with an `Origin` (a browser) are checked; the app sends none.
  Off until `TURNSTILE_SECRET_KEY` (API) and `TURNSTILE_SITE_KEY` (website) are set
  (docs/runbooks/turnstile.md). If Turnstile or Twilio Lookup can't be reached, the code goes
  anyway. The lookup refuses landlines and VoIP (`lineTypeAllowed`) for numbers on no account yet.
  `LIMITS`: 3 codes an hour and 5 a day to one mobile (emails keep 20 and 60), 30 an hour and 100
  a day from one IP, and 10 new accounts an hour and 30 a day from one IP (the auth package's
  `allowSignUp`). Requests with no IP address (tests) have no IP caps.

Matched work rights per job, My VEVO emails and held applications stay deferred (D-08).

## Steps

| Step | State |
|---|---|
| Two sides instead of a role (API, `packages/db`, admin, app) | Built (2026-12-08) |
| `signInAllowed`, and mobile-only sign-in for job seekers (API, website, app) | Built (2026-12-08) |
| "Lost your number?" recovery | Built (2026-12-08) |
| Email in setting up (app and website) | Built (2026-12-08) |
| `verificationScore`, shown to salons | Built (2026-12-08) |
| The app's front door (Salon sign in) | Built with steps 2 and 4 |
| Turnstile, the line-type lookup and tighter limits | Built (2026-12-08); Turnstile off until its keys are set |
| App Attest and Play Integrity | Later |

## Why

Matt: job seekers should get in only with a mobile number they've verified, which keeps out bots and
people who aren't in Australia, and also verify their email so accounts are properly checked. Salon
owners use many ways to sign in, and some people are both: a manager can also be looking for work.
One person with one account and two sides fits that; a role that flips cut people off. Separate
accounts per side were considered: a mobile can be on one account only, and the app would need two
sign-ins.
