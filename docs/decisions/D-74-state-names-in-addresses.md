# D-74 Addresses name the state

**Status:** Accepted and built (2026-12-15). Deployed 2026-12-19. Amends D-07's `{state}`.

**Problem.** Public addresses used the state's code: `/jobs/vic`, `/salons/nsw/surry-hills/…`.
Matt wanted the name instead ("victoria instead of vic").

## Decision

- **Every job and salon address names the state**, slugified: `new-south-wales`, `victoria`,
  `queensland`, `western-australia`, `south-australia`, `tasmania`,
  `australian-capital-territory`, `northern-territory` (`stateSlug` in
  `packages/shared/src/urls.ts`, table-tested). Job ads, salon pages and every listing.
- **Old addresses keep working.** `stateFromSlug` still reads a code, so `/jobs/vic/…` parses,
  and the API answers it with a 301 to the name, keeping the rest and the query
  (`/v1/jobs/by-path`, `/v1/salons/by-path`). A claim page keeps its `/claim`. A role's old slug
  and a code together go to both new ones in one step.
- **Rename redirects** (`slug_redirects`) are looked up by the new form. Migration 0035 copies each
  existing row to it; the code-form rows stay for the code already deployed.
- **A role's slug can't be a state's name or code** (`roleSlugProblem`).
- **The app.** Universal links (`APP_LINK_PATHS`) and Android's intent filters (`app.json`) list
  the job ads by state name. A build from before this doesn't read the names: a job ad link opens
  in its in-app browser instead of the job's screen. Android's filters change with the next build.

## Not done

- The API's `state` parameters and the stored `state` stay codes (`NSW`); only addresses changed.
