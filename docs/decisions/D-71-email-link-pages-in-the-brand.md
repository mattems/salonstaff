# D-71 The endorsement, invite and claim pages in the brand

**Status:** Accepted and built (2026-12-14). Not yet deployed.

**Problem.** D-70 left four public pages in plain shadcn: the ones a link in an email opens
(writing an endorsement, joining a salon's team, confirming a claim) and a salon's claim page.
They're often someone's first sight of Salon Staff (a referee, a new manager, a salon owner), and
they dropped out of the brand's header, footer and look. Matt asked for them next.

## Decision

- **They join the brand frame** (`publicFrame` in `lib/frames.ts`): `/endorse/…`, `/invite`,
  `/claim/verify` and `/salons/…/claim`. All `/salons…` pages are now in the brand.
- **One layout, as sign-in has** (D-67): `FormPage` in `components/brand/form-page.tsx`, a column
  560px wide (720px for the endorsement form, which has fields side by side), a small label
  (Endorsement, Salon team, Claim a listing), the title in the serif, a line under it, then the
  form on a white `Sheet`. The claim page has the salon's breadcrumbs over its label. Sign-in now
  uses the same `Sheet` and `WrongKindSheet` (signed in as the other kind, D-61).
- **Form pieces in `components/brand/field.tsx`**: `BrandTextArea`, `BrandSelectField`,
  `BrandCheckbox` (the apply form's tick box) and `BrandNotice` (a white hairline box, red when
  something's wrong, bone when it sits on a white sheet), beside `BrandField` and `BrandError`.
  The brand's dialog (bone, round close, serif title) is now one piece, `BrandDialogContent` in
  `components/brand/dialog.tsx`, used by the contact form, the apply form and the claim terms.
- **The claim form keeps both looks.** `ClaimFlow` is also the salon area's add-a-salon wizard,
  which stays shadcn (CLAUDE.md). Each piece takes the look of the page it's on
  (`useBrandFrame()`, as the 404 page does, D-70). In the brand, the ways to check are white cards
  with a ringed dot and an ink outline round the one picked, as the contact form's choice is ink.
- The words didn't change, and nor did what the pages do. The buttons say "Sending…",
  "Joining…" or "Confirming…" while they work, as sign-in's do.

## Not yet

Still plain shadcn: the signed-in areas on the website (account, applications, inbox). The salon
area (`/employer`) and the admin portal stay shadcn (CLAUDE.md).
