# D-70 Help, the terms, privacy and the other pages of writing in the brand

**Status:** Accepted and built (2026-12-14). Deployed 2026-12-19.

**Problem.** The public site was half in the style guide (D-63, D-64, D-67) and half plain shadcn:
following Help, Terms or Privacy from the new footer dropped you onto a page with another header,
another footer and another look. Matt asked for every page to follow the style guide.

## Decision

- **The pages of writing join the brand frame** (`publicFrame` in `lib/frames.ts`): `/help`,
  `/terms`, `/privacy`, `/how-we-verify`, `/why-we-built-salon-staff` and `/data-sources`. One
  layout for all of them (`DocPage`, `DocSection` in `components/brand/doc-page.tsx`): the title
  in the serif (the page's one big moment, with no small label over it since 2026-12-15), a line
  under it,
  then sections with bold sans headings in a column about 720px wide, links in teal, actions as
  pills. Why Salon Staff's resume and profile cards are a white hairline box and the sage tile (teal-soft since D-75).
  The words didn't change.
- **On their own too.** With the app's `?view=app` (the terms and privacy policy in its in-app
  browser) and while the holding page is on (D-37), these pages keep the bone ground and the
  brand's contact form.
- **The 404 and error pages take the look of their frame**: in the brand frame, the serif heading
  with Find jobs and Home as pills; in the plain frame (the account area), shadcn as before.
- **The frame rules moved** from `__root.tsx` to `lib/frames.ts`, so the 404 page can read them.

## Not yet

Still plain shadcn: the signed-in areas (account, applications and inbox on the website). The
endorsement form, team invites and claiming a salon followed in D-71. The salon area
(`/employer`) and the admin portal stay shadcn (CLAUDE.md).
