# D-72 Job roles are managed in the admin portal

**Status:** Accepted and built (2026-12-14). Deployed 2026-12-19. Amends D-07's "role slugs are a
fixed list".

**Problem.** The job roles (Hairdresser / Stylist, Barber, Lash & Brow Technician…) were a list
in the code (`JOB_ROLES`, `ROLE_SLUGS` in `packages/shared`): adding or renaming one took a
deploy, and an app release. Matt: "I would like this be manageable in the admin suite."

## Decision

- **Stored in the database**: `job_roles` (value, label, slug, group, position, popular,
  retired_at) and `job_role_slugs` (every slug a role has had). Migration 0034 adds the 16 roles
  that were built in, with their live slugs, and `jobs.role` now references `job_roles.value`.
- **A role's `value` never changes**: it's what `jobs.role` and `seeker_profiles.roles` hold.
  A new role's is made from its label (`Hair Extensions` → `hair_extensions`).
- **Staff can change the slug** (Matt chose this over fixed slugs). The old `/jobs/{slug}…`
  addresses answer with a 301 to the new ones, for good, and no other role can ever take a slug a
  role has had. A slug can't be a state's (`vic`), so `/jobs/{first}` still says what it is
  (`roleSlugProblem`).
- **Groups are fixed**: Hair, Beauty, Salon (`JOB_ROLE_GROUPS`). They head the app's setup
  screen and decide HairSalon or BeautySalon in a salon's JSON-LD.
- **Popular** is a tick per role: under the home page's search, and first in a listing's
  filters (was `POPULAR_ROLES` in the website).
- **Nothing is deleted; a role is retired.** A retired role isn't offered for new jobs or
  profiles (the API refuses it, `validation_failed`), nor in search filters. Jobs and profiles that
  have it keep it, can be saved with it, and its pages stay up.
- **Owners only** change them (`job_roles:manage`); every staff role sees them with how many
  live jobs, jobs and profiles use each (`job_roles:read`). No passkey: changes are reversible.
  Audited as `job_role.added`, `job_role.changed` (before and after), `job_roles.reordered`.
- **Read by**: `GET /v1/site/job-roles` (the website, a minute's cache on the server) and
  `jobRoles` on `GET /v1/me` (the app, like `features`, D-29). Both give every role in staff's
  order, retired ones flagged. Admin: `GET`/`POST /admin/v1/job-roles`,
  `PATCH /admin/v1/job-roles/{value}`, `PUT /admin/v1/job-roles/order`.

## The app

The app reads the roles from `/v1/me` from its next build. Until people update, older builds keep
the list they were built with: a role added since shows as its value in them and can't be picked
there; one renamed keeps its old name; one retired is still offered and refused by the API with a
hint.

## Why

Roles change with the industry (extensions, brows, aesthetics) and Matt wants to change them as
he sees fit, without a deploy or an app release. Retiring rather than deleting keeps every job
ad, profile and listing page working, and redirecting old slugs keeps the search ranking of
role pages.
