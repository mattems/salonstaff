# D-62 Checking that someone runs a salon, and a private directory

**Status:** Accepted and built (2026-12-12). Amended by D-76: a claimed salon joins the claimant's
business, and an approved claimant joins the salon's business as an owner. Research for Matt after
D-61, revised the same day at his request:
- salons never wait for us before posting;
- the directory stops being public.

Amends D-04, D-09, D-11 and D-22, and uses D-38's hiding of unlisted salons. Migration 0033. How it
was built, where it differs from the text below, is under **Built** at the end.

## Problem

**Today.**
- **A claim** is approved as soon as the claimant types a code sent to the listing's own email,
  mobile or landline (D-22, D-23). They must also type that email or number in full (D-36). Otherwise
  staff review it, with only the ABN to go on.
  - 97% of the directory can get a code. Of 44,282 listings, 54% have an email and 95% a phone
    (21,227 mobiles, 20,629 landlines).
  - 1,512 have neither.
- **A new salon** gets "ABN verified" at once if its ABN is active and every word of the salon's name
  is in the ABN's registered names. Otherwise it goes to "ABNs to check".
  - Either way it can publish jobs straight away.
  - A verified ABN is only needed to contact people who haven't applied (D-47).
- **Every listing has a public page,** whether or not the salon uses Salon Staff (D-04, D-09).

**Weak spots.**
1. **Nothing private is checked for a new salon.** Anyone can look up an ABN and its registered names
   on ABN Lookup. So anyone can add "a salon" under a real business's ABN and name and get "ABN
   verified". They can then post jobs, collect applicants and reveal their verified mobiles. That's
   all a job scam needs.
2. **A code alone makes a co-owner of a salon that already has owners (S-13).** Whoever answers the
   salon's phone or reads its inbox can join the team and read its applicants: a receptionist, say,
   or someone who left with the old mobile. The owners are told only afterwards.
3. **Listing details may be stale.** They came from Overture (D-09). A number may have been given to
   someone else, and an email may belong to a former owner: 62% of listing emails are Gmail, Bigpond
   and the like. Most salons publish their email and number, so typing them in full proves little.
   Getting the code is the real proof.
4. **Staff have little to check with.** The ABN is public, the salon account's phone isn't verified
   (D-61), and there's no set way to check.
5. **The public directory costs more than it gives a job board.** It means:
   - out-of-date details on public pages;
   - sole traders' mobiles on our site, which raises Privacy Act questions;
   - "why is my salon on your site?" complaints and requests to remove a listing;
   - thousands of thin pages for search engines;
   - visitors who mostly want a haircut, not a job.

   What we actually use the directory for needs no public page: finding a salon when adding it,
   sending it a claim code, and the sales leads in `revenue-plan.md`.

## What others do

| Who | How | Cost | What it proves |
|---|---|---|---|
| Google Business Profile | Google picks the method: a video (signs, tools, staff-only areas or keys), a call or text to the listed number, a postcard (7–14 working days) or an email. Reviews take up to 5 working days | Free | Being at the address |
| Yelp | An automated call to the listed number with a PIN. Support handles the rest | Free | Answering the listed phone (what we do) |
| Indeed | One check before any job goes live: a code to a work email on the company's own domain, a call with their team, ID, or business documents (bill, lease, insurance; public documents don't count). People a verified admin adds skip it | Free | A link between the person and the company |
| SEEK | A Trust & Safety team checks every new hirer (business registration or tax number). In its Asian markets the first ad from a new employer is reviewed before it goes live | Staff time | The business is real and the ad isn't a scam |
| Hipages | ABN, and licences against state registers | Free | The business exists |
| ABN Lookup (we use it) | Active or not, entity type, registered names, state and postcode | Free | The business exists. For a sole trader, the entity name is the owner's legal name |
| ASIC company extract | Officeholders of a company | About $10–20 each | Who a Pty Ltd's directors are |
| KYB vendors (Equifax, illion, FrankieOne) | Registry and ownership data | By quote, with a contract | Built for banks and payments |
| myID as a relying party | Open to businesses from 1 Dec 2026, with accreditation | A fee per check from 1 Jan 2027 at the latest (amount not set yet) | Who the person is. Nothing seen on sharing which ABNs they're linked to in RAM |
| Vericheck (D-25) | Ours. Off at launch | Ours | The name on the person's ID |

SEEK and Indeed hold a new hirer's first job until it's checked. We don't: the job goes live straight
away, and we hold back what a scammer wants until the salon is checked.

## Decision

Ask two separate questions:
- **Can this account manage this salon?** That's the claim, and it stays quick.
- **Can this salon reach job seekers outside Salon Staff?** That's the new **checked** state. Posting
  never waits for it.

### Checked salons

1. **A salon is checked** if any of these is true:
   - it was claimed with a code sent to the listing's own email, mobile or landline (as today);
   - its existing owners approved the claim (point 5);
   - staff approved it.

   We keep `salons.checked_at` and who checked it, in the audit log. Staff can take it away.
2. **Every salon posts and gets applicants straight away.** Until it's checked, it can:
   - read applications and profiles;
   - move applicants on;
   - message applicants in the app.

   It can't:
   - use **Show number**, so applicants' mobiles stay hidden;
   - contact people who haven't applied (D-47, now going by checked rather than the ABN).

   So a scammer gets a few applicants they can only reach inside Salon Staff, where reports and staff
   can stop them. A real salon hardly notices, and is usually checked within a day.
   - The salon side says "Numbers show once we've checked your salon, usually within a working day"
     where Show number would be.
   - `entitlementOf` doesn't change.
3. **Checked replaces "ABN verified" as the sign of trust.** It decides Show number, contacting
   people who haven't applied (`salonAccessTo`) and the public badge.
   - The ABN stays as information for staff ("ABN matches the name").
   - A name match no longer makes a salon look verified by itself.
4. **A new salon** (one not in the directory) starts unchecked. Its ABN is still needed and looked
   up. Its first live job puts it in "Salons to check". Staff see a warning if its name is close to a
   listed salon nearby (`nameMatchScore`) or its ABN is on another salon.
5. **A claim on a salon that already has owners needs an owner's yes.** The owners get an email and a
   push with Approve and Decline. A code alone no longer adds a co-owner. If no owner answers in 7
   days, the claim goes to staff. This closes S-13.
6. **A claim with no code** (the listing has no email or phone, or they can't reach them) still goes
   to staff before the claimant joins the team, as today. Staff aim to decide it within a working
   day. If someone can't wait, they can add the salon as new and post. Staff link it to the listing
   when they check it.

### What staff check

7. **The checklist** is the same for new salons and for claims without a code, kept short in the
   admin portal. "ABNs to check" becomes "Salons to check" and uses the claims review panel. Any
   evidence comes by email to support. Nothing is uploaded, so there's no new storage at launch.
   - **The business is real.** The ABN is active, and its names and postcode fit. The salon has a
     website, an Instagram or a Google listing under that name in that suburb.
   - **The person runs it.** Any one of these will do:
     - Staff call the business on a number they find themselves (on its website or Google listing,
       never one the claimant gives) and ask for the owner or manager by name.
     - Staff give a code word, and it appears in the business's Instagram bio or on its website for
       a day.
     - A recent bill, lease, insurance certificate or council registration in the business's name
       at that address, emailed to support. It's deleted once decided (D-03's rule).
     - For a sole trader: the ABN's entity name is the account's name. That's a good sign, and with
       an ID check it's proof (see Later).
   - **The jobs look real.** A real role with real pay, and nothing like "message me on WhatsApp".

   Staff then approve, and the salon is checked. Or they suspend it with a reason, as now: its jobs
   are hidden and the owner is told. Telling the applicants is new: "This job has been taken down".

### A private directory

8. **Only salons on Salon Staff have public pages:** salons someone has claimed or added and left
   listed (D-38). An unclaimed listing is treated like an unlisted salon, through `listedSalon()`. It
   has:
   - no page (`/salons/…` isn't found);
   - no place in directory search, suburb listings or the sitemap.
9. **The listings stay as private data,** for three things:
   - "Find your salon" when adding a salon, on the website and in the app. `GET /v1/salons/matches`
     already needs a salon account and returns at most 8.
   - Sending claim codes.
   - Staff's sales leads.

   Claims start from Add your salon instead of a listing's page. The 409 for an ABN that's already
   listed points there too.
10. **Unchanged:**
    - The directory import in the admin portal, and `tools/directory`.
    - The listing checks (`docs/listing-checks.md`).
    - The footer's data credits. Search still uses the ABS suburbs, and claimed salons start with
      Overture's details.
    - The privacy page still says we hold the contact details businesses have published, and why.
      Removal on request stays.

### Unchanged in claims

11. Codes go only to a listing's own details, and the claimant types them in full (D-36). The limits
    stay: 5 claims a day, 5 salons per account. Owners are told when someone joins. A salon account's
    phone stays optional and unverified, and staff never rely on it.

Production's accounts are wiped for D-61, so no existing salon needs sorting into checked or not.

## Later, if needed

- **Vericheck for the person behind a staff check**, once it's switched on (D-25). It gives the name
  on their ID:
  - For a sole trader (ABN entity type "Individual/Sole Trader"), a match with the ABN's entity name
    proves they hold the ABN. That could check a new salon at once, with no staff.
  - For a company, compare the name with the directors on an ASIC extract, bought only when in doubt.
  - Vericheck's same-face flag also catches someone coming back on a new account.
- **Run the listing checks** before claims get busy, so codes go to current details.
- **An upload in the portal** instead of emailing documents, if staff checks become frequent.

## Not doing

- **Holding the first job until it's checked, as SEEK and Indeed do.** Salons would wait for us.
  Hiding numbers until the check removes most of the risk without the wait.
- **myID:** it only opened to businesses on 1 Dec 2026, has accreditation and fees, and proves who the
  person is, not that they run the business.
- **KYB vendors:** contracts and fees for each check, for what ABN Lookup and a phone call already
  tell us.
- **Postcards:** 1–2 weeks and postage, to addresses that may be stale. Many beauticians work from
  home.
- **Video, as Google does it:** staff time and stored videos. For a small team, a call or an
  Instagram code does the same job.
- **Approving when the sign-in email is on the salon's own domain:** only a quarter of listing emails
  are on the salon's domain. The email code already covers those.

## Why

A job scam needs a believable salon, a live job and a way to take applicants somewhere else. Today a
public ABN gives all three. Hiding numbers until a salon is checked removes the third. Real salons
keep posting at once.

Most salons are checked in a minute with no staff: 97% of listings can be claimed by code. That's why
the listings are worth keeping as data even without public pages. Without them, every salon would be
a new salon waiting for staff.

Matt: "we are a job board not a salon directory". So public salon pages are only for salons that
hire through us.

**Built (2026-12-12):**
- `salons.checked_at` and `checked_by` (`email-code`, `email-link`, `sms-code`, `call-code`, a staff
  ID, or `claim` for listings claimed before this). A first claim proven by a code, or approved by
  staff, checks the salon. `salonAccessTo` returns `phoneAfterCheck` and `needsCheck`.
- An owner's yes adds an owner but doesn't change whether the salon is checked: it was already
  checked, or it's in "Salons to check".
- Claims on a salon with owners wait as `pending_owners` (`salon_claims.owners_asked_at`). Owners
  get an email and a push that open the team page, where they approve or decline (website and app).
  Housekeeping hands claims with no answer after `CLAIM_OWNER_DAYS` (7) to staff.
- "Salons to check" is the salons list filtered to `to_check` (claimed, active, unchecked, with a
  published job). Staff mark a salon checked, or take it away, on its page with a passkey
  (`salon.check`), not in the claims panel.
- Suspending or removing a salon tells whoever applied to its live jobs (topic `applications`).
- `listedSalon()` requires a claimed salon. `claimableSalon()` (visible and listed) is what matches
  and claims use. The 409 for an ABN that's already listed names the listing's ID, and
  `GET /v1/salons/{id}/claim-options` now includes the listing to show.
- Not built yet: the warning in point 4 (a close name nearby, or an ABN on another salon), and
  linking a salon added as new to its listing (point 6).

No new providers or secrets.

**Settled (Matt, 2026-12-12):**
- Staff check new salons and claims without a code within a working day.
- An unchecked salon has no cap on live jobs.

Sources (2026-12-12): Google Business Profile help (verify your business, live video call); Indeed AU
employer help (verification centre); SEEK employer help (business verification) and its Trust & Safety
statement; Yelp claim guides (BrightLocal, Network Solutions); hipages app listing; ABN Lookup; ASIC
search fees and LegalVision on company extracts; digitalidsystem.gov.au and Biometric Update (10 Nov
2026) on myID for business. Directory figures from `tools/directory/out/2026-11-25`.
