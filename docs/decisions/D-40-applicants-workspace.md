# D-40 The Applicants page shows who's waiting on the salon, as rows or a board

**Status:** Accepted (2026-12-08).

**Decision.** The website's Applicants page (and each job's applicants) opens on **Needs action**:
applicants nobody has decided on yet (new or viewed) and anyone with replies the team hasn't read
(`needsAction` in `rules.ts`; the API's `needsAction=true` filter and `needsAction` count are the same
rule in SQL). The page uses the full width beside the sidebar instead of the salon area's column of readable width (`isWide` in `salon-shell.tsx`), and the stages are tabs across its top (a menu down its left until D-77). Filters are chips, as on
kaybee's articles list (`components/filter-bar.tsx`, copied from kaybee): salon, job, verified,
experience, applied, and "only" unread replies or open to work. `jobId` and the desk's `salonId` take
several IDs, comma-separated.

Applicants are rows; clicking one opens a side panel beside the list (not modal; since D-77 a
column the list makes room for on a wide screen, a sheet over it on a narrower one) to move them along
the funnel, with J/K to step through and S/X to move on or decline (not shown on screen since D-77).
Ticking rows moves several at once.
A List | Board switch (`?view=board`, list by default) shows a column per stage; dragging a card asks
before moving them, and whether to tell them (D-39).

**Why.** The page was a stack of tall cards with three rows of filters, and nothing said who needed
an answer. Salons hire through a short funnel and mostly want to know who's waiting on them.

Listing still marks new applications viewed; viewed but undecided ones still need action, so seeing
the list doesn't hide anyone from it.
