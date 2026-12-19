# D-75 One palette: teal, with rose as the one accent

**Status:** Accepted and built (2026-12-15). Deployed 2026-12-19. Amends D-63, D-64 and D-73.

**Problem.** The brand pages had picked up more colours than the brand: a sage green beside the
teal (the salon tile, featured jobs, covers), two teals written as hex in the markup, and a beige
hover on the browse rows that Matt found harsh. Matt: "make sure we have a clear palette and that
it is consistent."

## Decision

- **The palette** (written down in `apps/web/src/styles.css`, nothing else on the brand pages):
  - Neutrals: bone, white, bone-muted, hairline; ink `stone-900` and `stone-600`.
  - Teal, the brand, in four strengths: `teal` (panels, links, badges), `teal-dark` (a link's
    hover; was `#173c43` in the markup), `teal-soft` (a salon's tile, featured jobs, empty covers),
    `teal-tint` (a row's hover, the chosen row). `teal-light` is teal on a dark ground.
  - Rose, the one warm accent: a job seeker's tile and initials.
  - Green, red and amber only for how something stands.
- **Sage is gone.** Its places take `teal-soft`; on the dark share page, `teal-dark`. Salon cards
  without a cover take turns through teal-soft, rose and bone. `SoftTile`'s tones are `rose` and
  `teal`.
- **Hovers.** Hairline rows (Browse jobs, the listing filters) and soft pills light with
  `teal-tint`, and a row's chevron turns teal; the chosen row is `teal-tint` too.
- **The app call to action's title** (D-73) is in the serif, its second line in italics in
  `teal-light`, as the home page's "Australia": "Find your / *perfect role*" for job seekers, "Hire
  / *between clients*" for salons. Its line and the tiles' lines are shorter.
- **The app** follows: `tileSage` is `tileTeal`, the same pale teal (`#dde9eb`, and `brandSoft`'s
  `#182a2e` at night), for featured jobs and the soft tiles. It ships with the next app build.

