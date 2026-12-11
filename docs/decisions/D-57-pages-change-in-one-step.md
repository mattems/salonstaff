# D-57 Pages change in one step, with current data

**Status:** Accepted (2026-12-12).

**Problem.** On the deployed website, moving between pages came in stages, most of all between
Jobs, Applicants and Messages in the salon area. Locally the API answers in a few milliseconds, so
nothing showed. Deployed, each answer takes a few hundred (browser, website Worker, API Worker,
PlanetScale), and four things showed:

1. **The frame moved before the page.** The salon sidebar's highlight, the breadcrumbs and the
   page's width (Messages fills the screen, Applicants is wide) followed the address, which changes
   on the click. The router keeps the old page until the new one has its data, so for that time the
   old page sat in the new page's frame: the Applicants table edge to edge under "Messages".
2. **Requests waited for each other.** `beforeLoad` runs before any loader, so the salon area read
   your salons first (and on a salon's own pages, then the salon), and only then the page's data.
   The first click after opening the site also asked who was signed in, though the server had just
   said.
3. **Pages you'd been to changed under you.** The router's default shows a page's copy from the
   last five minutes at once and swaps in the new data when it arrives.
4. **Nothing said a click had worked** until the page changed.

## Decision

- **The frame follows the page on screen,** not the address: `useShownPathname()`
  (`apps/web/src/lib/shown-page.ts`) for which frame the root draws, the salon sidebar, breadcrumbs
  and width, the account menu and the Your jobs tabs. Not `useLocation()` or `Link`'s `activeProps`,
  which follow the address.
- **A thin bar along the top while the next page loads** (`NavigationProgress`, shadcn's
  `Progress`): after 150 ms, and only when moving to another address, not when a page reads its
  data again.
- **Layouts read in loaders, never in `beforeLoad`,** so alongside the page's own data:
  `/employer` reads your salons (on every page, `shouldReload: true`, as before) and
  `/employer/$salonId` the salon. Pages read them with `useSalons()` and `useSalon()`
  (`lib/salon-area.ts`); a loader that needs them awaits `parentMatchPromise` in a `Promise.all`
  with its own requests (`layoutData`). `beforeLoad` decides from what's known (signed in, which
  side), and makes no requests.
- **A page you go back to waits for its data** and shows once, current:
  `defaultStaleReloadMode: "blocking"` in `router.tsx`.
- **The browser keeps who the server found signed in** (`rememberMe`), so the first click doesn't
  ask again.

## Consequences

- Locally with 250 ms added to every API call: Overview to Jobs went from 1.1 s, in three stages,
  to 0.37 s in one; Jobs to Applicants from 0.69 s to 0.39 s; a salon's own pages from three
  requests one after another to one round.
- Going back to a page is no longer instant: it waits like the first visit. The instant copy was
  the one that then changed.
- Every salon page still reads your salons, for the unread counts; now at the same time as the
  page's own data, so it adds no wait.
