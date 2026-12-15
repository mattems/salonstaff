# D-76 One business, one team, one bill

**Status:** Accepted and built (2026-12-15). Not yet deployed. Replaces D-11's teams and per-salon
billing, and D-20's "one business … was considered and not chosen". Amends D-04, D-32 and D-62.

**Problem.** Each salon had its own team, listings, free period, Stripe customer and invoices. The
salon area repeated Overview, Team, Billing and Salon details under every salon; a chain had a team
to keep in step per salon and a bill per salon; staff's volume credits landed on one salon; and no
card could be used across salons. Matt: "most will probably just have single salons. The way we
currently have it seems cumbersome … what if there is a card that can be used for all the salons?"

## Decision

**1. Every salon on Salon Staff belongs to one business.** A business is made with its first salon
(added or claimed) and named after it; owners can rename it (Billing). It holds:
- the **team**: owners and managers, and invites;
- the **billing**: listings left, a free period from staff, one Stripe customer (so one saved card
  for every salon), payments and invoices in its name.

A salon keeps only its own things: its page and details, photos, ABN, the listed switch, whether
it's checked (D-62) and its jobs, applicants and messages. An unclaimed listing has no business.

**2. One business per account.** No switcher anywhere. Someone on two unrelated businesses' teams
uses a second email. A salon is in exactly one business. A business left with no salons (staff moved
its last one away) doesn't hold its people: joining another takes them off it, and the last one out
deletes it.

**3. Who reaches which salon.** Owners reach every salon in the business. A manager reaches **all
salons** (including ones added later) or **only the ones ticked**. A manager sees, posts for and
hears about only the salons they reach. A job's "who hears about applicants" (D-11) offers only
people who reach its salon. A business with one salon never sees the choice.

**4. Who pays.** Owners always can. A manager can pay only with **Can pay** switched on (off by
default; owners set it in the invite or on the Team page). Listings the business already has
(bought, or staff's volume credits) can be used by anyone who can post: they're already paid for.

**5. Paying happens on the job.** No buying listings ahead on Billing.
- **Pay and publish:** when a job needs a listing and the business has none left, someone who can
  pay gets "Pay $49 and publish". The payment adds a listing and the job publishes with it once
  Stripe confirms. If the job can't go live by then (deleted, salon suspended), the listing stays
  for the next one.
- **Feature:** "Feature for $29" on a live job, as before.
- Checkout offers to save the card on the business's Stripe customer, so the next payment, for
  any salon, is one tap. Owners keep Stripe's portal ("Invoices and saved card") for invoices, the
  billing details and removing the card.
- A request to pay for a job's listing is settled whenever the job goes live, however it got
  there (a free period from staff, say), so nobody pays for a job that's already up.

**6. Asking an owner to pay.** A manager without Can pay gets **Ask an owner to pay** (or **Ask an
owner to feature**). The job is saved and marked "Waiting for payment"; every owner gets an email
and a push naming who asked, the job, the salon and the price. An owner opens the job and pays
(the request is then paid, and the manager told) or declines with an optional note (the manager
told; the job stays a draft). The manager can withdraw the request. Requests waiting show on the
Overview and at the top of Billing. In the app an owner sees the request and declines there, but
pays on the website (D-55).

**7. Claims (amends D-04, D-62).**
- A first claim on a listing adds it to the claimant's business (made for it if they have none).
  Only an owner adds or claims salons for a business; a manager is told to ask one.
- A claim on a salon that already has owners still needs an owner's yes. Approved, the claimant
  joins that business as an owner (the approver is told that means every salon and billing). Someone
  already in another business can't claim it: a salon that's changed hands is moved by staff.

**8. Staff (admin portal).** Listing credits and free periods are given to the salon's business.
Staff can **move a salon to another business** (by an owner's email; passkey-confirmed): its jobs,
applicants and messages go with it, its jobs' notify lists reset to everyone, and requests waiting
for it are withdrawn. "Detach owner" now takes the salon out of its business. The 5 salons an
account could create are now 5 per business; staff add more for chains by moving listings in.

**9. Leaving.** When the last owner of a business deletes their account, the business goes: salons it
made are deleted and claimed listings go back to unclaimed, as before (D-11).

## How it's built

- Migration 0036 adds `businesses`, `business_members` (role, `all_salons`, `can_pay`; one row per
  account), `business_invites` (`salon_ids` null for all salons) and `payment_requests`, plus
  `salons.business_id` and `payments.business_id`. It groups today's salons so people who share
  salons land in one business, sums their listings, keeps the latest free period and one Stripe
  customer, and copies open invites (their links keep working).
- `salon_members` stays as the list of who reaches which salon, with the business role, so every
  access check reads it as before. Only `packages/db/src/team.ts` writes it (`syncAccess`).
- No longer read or written, dropped later: `salons.listing_credits`, `free_until`,
  `stripe_customer_id` and the `salon_invites` table.
- API: `GET/PATCH /v1/employer/business`, `/v1/employer/team…`, `GET /v1/employer/billing`,
  `POST /v1/employer/salons/{salonId}/jobs/{id}/checkout`, and payment requests under the job and
  `/v1/employer/payment-requests/{id}`. The per-salon team routes stay for app builds already out
  there and act on the business; `canPay` joins `MySalon`.
- Checkout returns to the job's page with `?payment=success` or `cancelled`; the local mock
  checkout takes the same `back`. The salon-by-salon billing, checkout and portal routes are gone
  (the app never paid, D-55).
- Rules: `payPathOf` in `rules.ts` says whether a job publishes, pays or asks; `mayPay` who pays.
- Website: Team and Billing are the business's, in the sidebar under its name (`/employer/team`,
  `/employer/billing`); `/employer/{salon}/team` and `/billing` redirect there. App: the team
  screen and invites are the business's (salon access: all, or only the salon it was opened
  from); someone who can't pay saves a job and asks, and sees the request on the job.

## Why

Most salons are one salon with one or two people, and they shouldn't see a team and a bill per
salon. Chains hire through a central team: one team, one bill and one card fit how they work, and
limiting a manager to some salons keeps a salon's manager to their own. Matt asked for the salon
access and for paying to be a permission, with a way to ask an owner, so a manager is never stuck
with a draft nobody knows about.
