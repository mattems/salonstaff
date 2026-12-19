# D-68 Photos on the home page: a teal panel beside the search

**Status:** Accepted and built (2026-12-14). Deployed 2026-12-19. Mockups: artifact "Home page hero
mockups", https://claude.ai/artifact/Azo45pT4WUS4eLe99n6Xta (B is the one built; A, C and D were the
other directions).

**Problem.** The home page's hero (D-63) was type and a search box: nothing showed the people the
site is for.

## Decision

- **A photo panel beside the headline and search** on a wide screen (`xl`, 1280px up): a rounded
  deep teal panel with a large, faint S in its corner and three photos of people at work (a stylist
  at the basin, a barber, a facial), 6 seconds each, each fading in over the last (pure CSS,
  `animate-hero-photo-*` in styles.css; with reduced motion, only the first). Over
  it float three white cards: a featured job picked at random on each visit (from the first page
  of jobs, where featured ones come first; the newest job when none is featured), linked to its
  ad; "Verified salons" (linked to How we verify); and an example job seeker's profile (Jess Demo,
  Colourist, profile Strong; an illustration, hidden from screen readers).
  `components/brand/hero-panel.tsx`.
- **It drifts with the mouse.** Wherever the mouse is on the page, the panel's layers shift a
  few pixels towards it, easing into place: the cards most (12 to 20px at the window's edge), the
  photo a little (6px), the S the other way (10px), so it reads as depth. Not on touch screens or
  with reduced motion.
- **The search runs onto the panel's edge**, 800px wide, with Jobs near me and the popular roles
  beside each other under it. The headline's "Australia" is in teal italic.
- **Below `xl` there's no panel**: the page is as it was, a phone straight to the search. Its photos
  load lazily, so a phone doesn't download them.
- **The search button's corners follow the box's** (16px: the box's 24 less its 8px padding)
  instead of a full pill, everywhere `HeroSearch` is used.
- **No invented numbers.** The mockups' "15 jobs open / Free / One profile" row was dropped.
- **Photos** are from Unsplash under its free licence (no credit needed), cropped and saved as
  WebP in `apps/web/src/assets/home/`: the stylist (unsplash.com/photos/WDmvpGs2060), the barber
  (8HkPnJhC5Ic), the facial (RbIcMsh0NSk) and the profile photo (IF9TK5Uy-KI), each at
  unsplash.com/photos/<id>. Swap for our own salons' photos when we have them.
