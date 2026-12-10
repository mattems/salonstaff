# D-45 Deep teal replaces berry; the Jobs tab in the style guide

**Status:** Accepted (2026-12-10). In the app only; not yet released.

**Decision.** The brand colour is deep teal `#1f4e57`, not berry `#9d174d`. It stays the one accent
the style guide allows (D-44): the logo, links, header buttons, badges, chat bubbles and Write with
AI. The main action stays ink.

- **Tokens** (`constants/theme.ts`). Light: `brand` and `brandFill` `#1f4e57`, pressed `#173c43`,
  `brandSoft` `#dde9eb`, `brandTint` `#f2f7f8`. Dark: `brand` `#8cc3cc` (for text and icons on the
  dark background), the fill unchanged, `brandSoft` `#182a2e`, `brandTint` `#141c1e`.
- **Icon and logo.** The S is unchanged, now white on teal (iOS `expo.icon` fill, `icon.png`,
  Android's adaptive background, the favicon) and teal on the light splash. The PNGs were recoloured
  from the berry ones, keeping the fade. Android's accent colour and its shortcut icons are teal too.
- **Write with AI** runs from teal into a brighter sea green, with a teal glow.
- **Jobs tab.** The job card (`components/job-card.tsx`, also used on Saved, the inbox, a salon's
  page and "More jobs at…") is a white card with a soft shadow (a hairline in dark mode). The salon
  sits small at the top, then the job's title (sans, 18 semibold: the serif read too grand for job
  ads), place and pay on one line, the job type as a soft tag and how long ago it was posted. A
  featured job (D-32) sits on the sage tile with a teal "Featured" label instead of a coloured
  border. The list starts with how many jobs, the number in the serif, as on the Profile tab.
- **Salon header** (`SalonCover`, on a job, applying and the salon's page). The name and place sit
  16pt below the sheet's top edge and 16pt from the logo, instead of level with the logo's bottom,
  where they pressed against the edge. A centred logo with the name below was tried and dropped.

**Why.** Matt found the berry looked "very AI": the magenta and pink that generated apps lean on.
Fern green was tried first and dropped. Teal is calm and professional next to bone and ink, and
unusual for beauty, so the app doesn't look like every other salon brand.
