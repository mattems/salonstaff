# D-07 URLs for search

**Status:** Accepted (2026-11-25)

**Decision.** Readable, stable, lowercase, hyphenated URLs with no IDs:

| Page | URL |
|---|---|
| Job ad | `/jobs/{state}/{suburb}/{title}-{salon}` |
| Jobs by place | `/jobs/{state}`, `/jobs/{state}/{suburb}` |
| Jobs by role | `/jobs/{role}`, `/jobs/{role}/{state}`, `/jobs/{role}/{state}/{suburb}` |
| Salon | `/salons/{state}/{suburb}/{salon}` |
| Directory | `/salons/{state}`, `/salons/{state}/{suburb}` |

`{state}` is the state's name, `victoria` (D-74; its code, `vic`, until then, which now 301s).
States are a fixed list and no role's slug is a state's, so the first segment says what a page is.
(Role slugs were a fixed list too until D-72: staff now manage them, and a changed slug's old
addresses 301 to the new ones.) Clashes in a
suburb get `-2`, `-3`. A rename or move writes a 301 redirect. Closed jobs keep their URL (noindex, with similar
jobs). Every page has a canonical tag, a unique title and description, breadcrumbs and JSON-LD (`JobPosting`,
`HairSalon`/`BeautySalon`, `ItemList`). `/sitemap.xml` is generated from the database. Builders and parsers live
in `packages/shared/src/urls.ts` with table tests; nothing else builds public links.

**Why.** Matt: nice URLs for every job and salon listing, to capitalise on SEO and search.
