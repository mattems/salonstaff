# D-63 The public site in the style guide: home, job listings and job ads

**Status:** Accepted and built (2026-12-13). Deployed 2026-12-19. Mockups (desktop and phone, with
links between them): artifact "Public site mockups", https://claude.ai/artifact/KhZbDFtpk1Jj5gA7GCPKq7.

**Decision.** The website's public pages take the app's style guide (D-43–D-45, the "Salon Staff"
design system artifact), as the share page did (D-60). First the home page (`/`), the job listings
(every `/jobs…` landing page and the keyword search) and the job ad. The salon pages, For salons,
Help and the rest follow; the account and salon areas stay plain shadcn for now.

- **Look.** Bone ground, ink type, deep teal for links, badges and the verified tick only.
  Instrument Serif for each page's one big moment: the home headline, a listing's heading, a job's
  title, the job count. Geist (the site's sans) for the rest. Main actions are ink pills, one per
  area; outline pills beside them. Hairline boxes for lists and facts, overline labels for sections,
  the rose and sage tiles for "what next" (rose and teal-soft since D-75). Light only, like the
  share page.
- **Frame.** A new header: the S and "Salon Staff", Find jobs, Salons, For salons (not for a job
  seeker's account, D-61), then Sign in and Post a job (ink pill) signed out, Applications, Inbox and
  the profile photo for a job seeker, Dashboard for a salon. On a phone, Sign in and a menu button.
  The phone menu (2026-12-16): the S and the name at its top with the close button; signed in,
  the account (photo, name, email) and its links, then the site's under Browse, in hairline boxes;
  Sign out, or Post a job and Sign in, as pills at the bottom.
  The footer keeps its links and the data credits (D-09; since D-69, columns, with the credits on
  `/data-sources`). Only the redesigned pages have this frame
  and the bone ground (Matt, 2026-12-13): `__root.tsx` picks it by address beside `ownFrame` (for
  now `/` and `/jobs…`), and every other page keeps today's header and footer until it's redesigned
  and joins the list.
- **Job card** (home, listings, More jobs at…): the app's card (D-45). The salon small at the top
  with its logo or initials and the verified tick, the title (sans, 18 semibold), place and pay on
  one line ("Rent $280 per week" for a chair), the job type as a soft tag and how long ago ("2d
  ago"). A featured job sits on the sage tile (teal-soft since D-75) with a teal Featured label. Applied and Saved show
  as in the app. Cards in a grid: three across on the home page, two beside the filters, one on a
  phone.
- **Home.** The headline in the serif, a line under it, then one search box: What, Role, Where and
  Search jobs, with Jobs near me and the popular roles as links under it. Latest jobs (6, with "See
  all 128 jobs"). Then a white sheet with Browse jobs (every role and every state, as hairline rows:
  the links that were on `/jobs`) and the two tiles: Looking for work (rose, Make your profile) and
  Hiring for a salon (sage, Post a job; says salons post free while `freeListings` is on). Each
  account is one kind (D-61), so a job seeker's doesn't see the salon tile and a salon's doesn't see
  the job seeker's.
- **Listings.** Breadcrumbs, the heading in the serif ("Colourist jobs in NSW"), the count, and a
  slim search (keywords, suburb or postcode). On a wide screen the filters are a column on the left:
  role and state as plain links to their landing pages (so search engines follow them), job type as
  pills, and Jobs near me; the active filters show above the results with a cross to remove each.
  On a phone they're a row of pills (Filters, Colourist, NSW, Job type, Near me) that opens a sheet.
  Previous and Next stay plain links.
- **Job ad.** The salon's cover across the top (its `heroUrl`, else the sage tile), the logo over
  its edge, the salon's name and tick (a link when `showSalonLink`, D-34) and suburb. The title in the
  serif, posted and closing dates, then the facts in a hairline box with teal icons: pay ("Rent you
  pay" for a chair), job type, location, experience (D-35), qualification, role. About the role and
  What you'll need under overline labels, then More jobs at the salon, and Similar jobs once closed.
  Beside it, a card to apply, by `viewer`: Apply now and Save for later; Sign in to apply; the
  blocker's reason with its next step (Verify a qualification…); You've applied with View your
  application; or This job has closed. Under it, The salon: logo, name, Verified business, View salon.
  Apply now opens a dialog in the page's look (bone, serif title, ink pill), like the share page's
  Contact: their profile in a row with Preview, the cover note and the work rights tick, then Send
  application. On a phone Save and Apply now stay at the bottom of the screen.

**Built** (no API change; everything shown is already in `JobSummary`, `JobDetail` and `viewer`):

- `styles.css`: the brand tokens are the public site's as well as the share page's, plus
  `warning-soft` for a blocker's reason.
- `components/brand/`: `pill()` (the share page uses it too), the job card and grid, the logo with
  initials, overline, verified tick, breadcrumbs, hairline rows, soft tiles, facts, and the public
  header and footer (`public-frame.tsx`, with the phone menu as a sheet). `__root.tsx` uses that
  frame for `publicFrame(pathname)`: `/` and `/jobs…`; add each page there as it's redesigned.
- `routes/index.tsx` (home), `jobs-listing.tsx` (a listing's layout, filters, chips, phone sheet,
  pages, Browse jobs), `job-ad.tsx`, `apply-panel.tsx` (card, phone bar, dialog) and
  `job-search.tsx` (`HeroSearch`, `SlimSearch`, `NearMeButton`). "Where" takes a suburb or a
  postcode: a postcode searches near it. `jobs-pages.tsx` keeps the loaders and head tags as they were.
- The old search form with every field is gone; job type and role are filters beside the results.
  The salon pages, a job seeker's saved jobs and the claim pages keep `listing.tsx`'s plain cards
  and search until they're redesigned.

**Why.** Matt wants the public site to look like the app now that the app has a style guide, so a
salon or job seeker moving between the app, the share page and the website sees one brand. Job
ads and listings come first: they're what search engines send people to.
