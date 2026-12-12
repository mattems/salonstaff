# D-61 Two kinds of account: a job seeker's or a salon's

**Status:** Accepted (2026-12-12), built. Replaces D-41's "two sides on one account" and keeps the
rest of D-41: mobile-only sign-in for job seekers, email in setting up, "Lost your number?", the
verification score and the bot protection. See "How it's built" for what's still to tidy.

**Problem.** One account could be a job seeker and on a salon's team at once (D-41), so every screen,
sign-in rule and redirect had to work out which side someone was on: the app's side switch,
`signInAllowed`'s exception for team members, the website guessing where to land after sign-in,
`/account` and `/employer` redirecting to each other, a profile hidden from your own salon, an "own
salon" apply blocker. Matt found it confusing.

## Decision

**1. Every account is one kind, fixed when it's made: a job seeker's or a salon's.** It never
changes. A salon account is anyone who hires, owners and managers alike (D-11's roles stay).

- Someone who is both makes two accounts. They may use the same email (and mobile) on both: email
  and mobile are unique per kind, not across the site. The two accounts know nothing of each other.
- So these go: the app's side switch, `sidesOf`, the "own salon" apply blocker, hiding your profile
  from a salon whose team you join (a job seeker hides salons themselves, D-13), and the redirects
  between `/account` and `/employer`.

**2. How you sign in says which kind.**

- **Job seekers:** a code to an Australian or NZ mobile, only. Email stays required and verified in
  setting up (D-41). "Lost your number?" stays: it signs in by a code to that email, takes the mobile
  off and asks for a new one before anything else. Email is never an ordinary way in.
- **Salon accounts:** an email code, Google or Apple. Never a mobile code. A phone number is optional
  and unverified, for contact and claims (D-36).
- A mobile code always means a job seeker's account; an email code, Google or Apple a salon's. A first
  sign-in makes an account of that kind. `signInAllowed` comes down to that.

**3. Signed in as one kind at a time**, on the website and in the app. To use the other account, sign
out and sign in with it. A phone gets the pushes of the account signed in on it; emails go as usual.

**4. You see only what your kind can use.**

- **Signed in as a salon:** no Apply, Save or job seeker prompts. Job ads, salon pages and share
  pages can still be read, and Contact on a share page works as now (D-13).
- **Signed in as a job seeker:** no "Post a job", "For salons" or other salon prompts.
- A link that only works for the other kind (a team invite, a claim) says which account it needs and
  offers to sign out.

**5. One app; you choose at the door.** The welcome screen asks "Looking for work" or "Hiring for a
salon", each with its own sign-up and sign-in. Signed in, you see only your kind's tabs.
**Salons sign up in the app:** email, Google or Apple, then find the salon and claim it, or add it,
as on the website (D-22). Billing stays on the website (D-55).

**6. Data.**

- `users.kind` (`seeker` or `salon`), set when the account is made and never changed. `users.role`
  goes (unused now; dropped by a later migration).
- Email and mobile are unique per kind. Better Auth is set up per request for one kind: its lookups
  by email or mobile and the accounts it makes are scoped to that kind (mobile endpoints: job seeker;
  email, Google and Apple: salon; "Lost your number?": job seeker).
- The API checks the kind: job seeker routes need `seeker`; salon routes need `salon` and, as now, a
  place on the salon's team. A salon account with no salon yet sees only adding or claiming one, or
  its invites.
- The admin portal lists people by kind. The Play test accounts rule (D-59) now looks for salon
  accounts with no salon, since Google sign-in makes a salon account.

**7. App Review** gets one account of each kind: the review email with its fixed code (a salon), and a
review mobile with a fixed code (a job seeker), set and removed the same way (D-28).

**8. Production's accounts are wiped** before this goes live. They're only reviewer accounts, and
Matt makes them again. The directory and site settings stay; claimed listings go back to unclaimed.

**Next (Matt).** How a salon is verified and claimed (D-04, D-22, D-36) gets its own research once
this is built.

## How it's built

- Migration `0032_account-kinds` adds `users.kind` and `users.contact_phone` and makes email and
  mobile unique per kind. Existing rows get a kind by rule: a verified mobile and no salon is a job
  seeker; anyone else a salon account, whose mobile moves to `contact_phone`. So that the code
  already deployed keeps working while it runs, `kind` defaults to `seeker` and `users.role` stays,
  unused. A later migration drops `role` and the default.
- `packages/auth/src/kind-scope.ts` wraps Better Auth's database adapter for one kind;
  `kindOfPath` in `apps/api/src/routes/auth.ts` picks the kind from the endpoint. With no kind,
  lookups by email or mobile and new accounts are refused.
- The API's gates: `requireSeekerAccount` (and `requireSeeker`, which adds the mobile) and
  `requireSalonAccount` (and `requireSalon`, which adds the team).
- A salon account's phone is `contactPhone` (`PATCH /v1/me`); a claim tells the business it (D-36).
- App Review: `APP_REVIEW_EMAIL` (salon) and `APP_REVIEW_MOBILE` (job seeker), both with
  `APP_REVIEW_CODE`.
- Going live: delete production's accounts in the admin portal (People), run the migration, then
  make the reviewer accounts again.

## Why

Matt: "you either login as a job seeker or you login as a salon owner who wants to post jobs and
review and manage applicants." Job seekers must still sign in with a verified mobile; that's what
keeps out bots and people who aren't in Australia (D-08).

D-41 turned down separate accounts for two reasons: a mobile could be on only one account, and the app
would need two sign-ins. Making email and mobile unique per kind of account deals with the first.
Choosing at the app's front door, signed in as one kind at a time, deals with the second.
