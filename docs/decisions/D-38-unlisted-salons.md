# D-38 A salon can take itself out of the directory and keep its jobs

**Status:** Accepted (2026-12-07). D-62 hides unclaimed listings the same way: `listedSalon()` now
also needs a claimed salon.

**Decision.**
- **A salon-wide switch, `salons.listed`** (migration 0026, on by default). Owners turn it off
  under "Directory listing" on the salon's details page on the website (`PATCH
  /v1/employer/salons/{id}` with `listed`), as with the rest of the salon's details.
- **Unlisted, the salon has no page of its own.** Its page (`/salons/…`) is not found; it's left
  out of the directory and its suburb listings, salon search, the sitemap, "is this your salon?"
  matches when adding a salon (D-22), and claims. `listedSalon()` in `visibility.ts` says this once
  for every query.
- **Its jobs still show** everywhere jobs do (the feed, search, the sitemap, saved jobs,
  applications), with the salon's name and logo but no link: `SalonSummary.listed` is false, and
  the ad's `showSalonLink` is false whatever the job says. The job keeps its own choice (D-34) for
  when the salon is listed again. The ad's JSON-LD names the salon without `sameAs`. An endorsement
  from someone on its team says "On Salon Staff" with the name and no link. The app's conversation
  menu has no "View salon".
- **Staff** see "Unlisted by its owners" on the salon in the admin portal.

**Why.** Matt wants to post jobs for his salon without its listing being on the site. A switch on
the salon rather than per job (D-34 already turns off a job's link) keeps the page from being found
at all, including from search engines and the directory.
