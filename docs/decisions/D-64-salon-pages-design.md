# D-64 The salon pages in the style guide

**Status:** Accepted and built (2026-12-13). Deployed 2026-12-19. Mockups (desktop and phone, beside
D-63's): artifact "Public site mockups", https://claude.ai/artifact/KhZbDFtpk1Jj5gA7GCPKq7.

**Decision.** The salon pages come next after D-63: every `/salons…` listing (the root, a state, a
suburb, the search) and a salon's own page. Same look, frame and parts as D-63 (bone ground, serif
for the one big moment, ink pills, the `components/brand/` parts), and `__root.tsx` adds `/salons…`
to `publicFrame`. The claim pages stay plain until later (they joined in D-71).

- **Listings.** Breadcrumbs, the heading in the serif ("Salons in New South Wales"), the count
  ("86 salons on Salon Staff, those hiring first"), and a slim search like the jobs one: Salon name,
  and Suburb or postcode (a postcode searches near it, as on `/jobs`). Under it a row of state pills
  (links to their landing pages), a Hiring now toggle and Salons near me. On a phone the same pills
  are one row that scrolls, Hiring now and near me first.
- **Salon card.** Three across, one on a phone. A strip of the salon's cover (`heroUrl`, else a
  tile, taking turns through teal-soft, rose and bone since D-75), the logo over its edge (initials when
  there's none), the name and verified tick, the suburb, two lines of the about, then "3 jobs open"
  as a teal-soft pill, or "Not hiring right now".
- **After the results.** A white sheet with Browse salons (every state as hairline rows, the links
  that are on `/salons` now), then the two tiles: Looking for work (rose, See all jobs) and Run a
  salon? (teal-soft since D-75, Add your salon). The same account rules as the home page (D-61).
- **Salon page.** Breadcrumbs down to the suburb, then the cover across the top (teal-soft when there's
  none, D-75) with the logo over its edge, as on a job ad. The name in the serif with the tick, the
  place with its postcode and a Hiring now badge. Beside the name on a wide screen, outline pills
  for Website, Instagram and TikTok (only those the salon has filled in), and See N jobs (ink pill)
  when it's hiring. Then About under an overline, and Jobs at {salon} as job cards without the salon
  line (D-63's card), or "{salon} isn't hiring right now" with Salons in {suburb} and Jobs in
  {suburb}.
- **Contact card** (beside the page; after the jobs on a phone). The app's contact rows: a teal
  icon, a small label (Address, Phone, Email, Website) and the value, phone and email as links.
  Signed out: "Sign in to see their phone, email and address" and a Sign in pill (contact is for
  signed-in visitors only, as now). For a checked salon (D-62), a teal-tint note under it:
  "Verified business. We've checked who runs it.", linking How we verify. Under the card, the
  small "Taken over this business? Claim it" link.
- **Phone.** One column: cover, logo, name, the three social pills across the width, About, jobs,
  then the contact card. No bar at the bottom: the jobs are on the page.

**Not in it.** Photos, opening hours, the team and reviews: the API has none of them, and adding
them is a new salon feature, not a restyle. Nothing here needs an API change: every field shown is
already in `DirectorySalon` and `PublicSalon`.

**Why.** Job ads link to the salon, so after D-63 the salon page is the next page a job seeker
lands on, and it should look the same as the ad they came from.

**Built** (no API change; the website now sends a search's state and suburb, which `/v1/salons`
already took, so Hiring now on a state's page stays in that state):

- `components/brand/salon-card.tsx`: `SalonCard` and `SalonGrid`. The card keeps two lines of
  the About.
- `components/salons-listing.tsx`: a listing's layout, the search (name, and suburb or postcode),
  the filter row, Browse salons and the tiles, and `salonsHref` (a state or suburb alone goes to its
  landing page). `components/salon-page.tsx`: a salon's page.
- `salons-pages.tsx` keeps the loaders and head tags; `routes/salons.index.tsx` reads `state` and
  `suburb` from the address; `__root.tsx` adds `/salons…`, but not `…/claim`, to `publicFrame`.
- `listing.tsx`'s plain cards stay for the claim pages and a job seeker's saved jobs.
