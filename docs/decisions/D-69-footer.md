# D-69 The footer: links in columns, the name along the bottom, credits on their own page

**Status:** Accepted and built (2026-12-14). Deployed 2026-12-19.

**Problem.** The redesigned pages' footer (D-63) was one line of links with a paragraph of data
credits under it. Matt wanted a footer like a reference he liked (columns of links, a rule, the
logo and the year, and the name huge along the bottom), and the credits out of the footer.

## Decision

- **The redesigned pages' footer** (`PublicFooter` in `components/brand/public-frame.tsx`), on
  `bone-muted` with a hairline above:
  - Four columns (two on a phone), each a small grey heading over its links: **Salon Staff** (Find
    jobs, Salons, How we verify, Why Salon Staff), **The app** (For iPhone, For Android, to the
    stores, with an arrow for leaving the site), **Hiring** (For salons and the salon calls to
    action by who's signed in, `salonCtas`; not for a job seeker's account, D-61) and **Help**
    (Help, Contact, Terms, Privacy, Data sources). No social column: we have no accounts to link.
  - A hairline, then the S on the left and "© year Salon Staff. All rights reserved." on the right.
  - "Salon Staff" in the serif, as wide as the frame (up to 342px), in the hairline colour, cut
    off by the bottom of the page. Decoration, so hidden from screen readers. It's the serif's
    second moment on a page (D-63 keeps it to one), allowed here because it's the footer's
    backdrop, not text to read. It follows the scroll (`FooterWordmark`): faint, blurred, a
    little low and twice its size (from its bottom centre, its ends cut off by the footer's sides)
    as it comes into view, shrinking to its size and sharp and in place only at the very bottom,
    and back again on the way up. It sits behind the links and the © line, so while it's big it
    never covers them. On a page too short to scroll, or with reduced motion, it's simply there.
- **The data credits move to `/data-sources`**, a plain page (D-63's rule for pages not yet
  redesigned) linked from both footers. The licences (CC BY 4.0, CC BY 3.0 AU, CDLA Permissive
  2.0) ask for credit, and a linked page is a reasonable place for it; dropping it altogether
  would break them. It says which data each source gave: listings (Overture), suburbs and
  postcodes (ABS), ABNs (ABR). The plain footer loses the paragraph too and gains the link.
