import { createRoute, z } from "@hono/zod-openapi";
import { jobRoles, publicSite, siteSettings } from "@salonstaff/db";
import {
  type AuState,
  jobPath,
  jobsLandingPath,
  roleSlugOf,
  salonPath,
  salonsLandingPath,
} from "@salonstaff/shared";
import { createRouter } from "../lib/router";
import { FeaturesSchema, JobRolesSchema, json } from "../lib/schemas";

/** How long a built sitemap is kept in Cloudflare's cache. */
export const SITEMAP_CACHE_SECONDS = 600;

/** The Worker's cache (`caches.default`), when the runtime has one. */
async function sitemapCache(): Promise<Cache | null> {
  const storage = (globalThis as { caches?: CacheStorage & { default?: Cache } }).caches;
  return storage?.default ?? null;
}

/** What the website needs to describe itself to search engines. */
export const siteRoutes = createRouter();

const SitemapSchema = z
  .object({
    entries: z.array(
      z.object({
        path: z.string(),
        lastmod: z.string(),
        kind: z.enum(["job", "salon", "jobs_landing", "salons_landing"]),
      }),
    ),
  })
  .openapi("Sitemap");

type Kind = "job" | "salon" | "jobs_landing" | "salons_landing";

/** Keeps the newest date for each path. */
class Entries {
  private readonly byPath = new Map<string, { kind: Kind; lastmod: Date }>();
  add(kind: Kind, path: string, lastmod: Date) {
    const seen = this.byPath.get(path);
    if (!seen || seen.lastmod < lastmod) this.byPath.set(path, { kind, lastmod });
  }
  list() {
    return [...this.byPath].map(([path, { kind, lastmod }]) => ({
      path,
      kind,
      lastmod: lastmod.toISOString(),
    }));
  }
}

siteRoutes.openapi(
  createRoute({
    method: "get",
    path: "/v1/site/sitemap",
    summary: "Everything for the sitemap",
    description:
      "Every live job ad, every visible salon page, and every listing page that has something on it: jobs by role and place (`/jobs/{role}/{state}/{suburb}` and everything above it) and the directory by place. Closed jobs and empty listings are left out.",
    tags: ["Site"],
    responses: { 200: json(SitemapSchema, "Sitemap entries") },
  }),
  async (c) => {
    // Built from every live job and listed salon: answered from Cloudflare's cache for 10
    // minutes, so callers can't make it read the whole directory at request speed. Keyed by
    // the path alone, so a query string doesn't get a fresh build. Not locally, where the tests
    // expect what they just made.
    const cache = c.env.ENVIRONMENT === "local" ? null : await sitemapCache();
    const key = new Request(new URL("/v1/site/sitemap", c.req.url));
    const hit = await cache?.match(key);
    c.header("Cache-Control", `public, max-age=300, s-maxage=${SITEMAP_CACHE_SECONDS}`);
    if (hit) return c.json((await hit.json()) as z.infer<typeof SitemapSchema>, 200);
    const db = await c.get("db")();
    const [data, roles] = await Promise.all([publicSite(db).sitemap(), jobRoles(db).list()]);
    const entries = new Entries();
    for (const job of data.jobs) entries.add("job", jobPath(job), job.lastmod);
    for (const salon of data.salons) entries.add("salon", salonPath(salon), salon.lastmod);
    for (const { role, state, suburbSlug, lastmod } of data.jobPlaces) {
      const roleSlug = roleSlugOf(roles, role);
      const places: { roleSlug?: string; state?: AuState; suburbSlug?: string }[] = [
        {},
        { state },
        { state, suburbSlug },
        ...(roleSlug ? [{ roleSlug }, { roleSlug, state }, { roleSlug, state, suburbSlug }] : []),
      ];
      for (const place of places) entries.add("jobs_landing", jobsLandingPath(place), lastmod);
    }
    for (const { state, suburbSlug, lastmod } of data.salonPlaces) {
      for (const place of [{}, { state }, { state, suburbSlug }]) {
        entries.add("salons_landing", salonsLandingPath(place), lastmod);
      }
    }
    const response = c.json({ entries: entries.list() }, 200);
    if (cache) c.executionCtx.waitUntil(cache.put(key, response.clone()).catch(() => {}));
    return response;
  },
);

siteRoutes.openapi(
  createRoute({
    method: "get",
    path: "/v1/site/features",
    summary: "What the site offers",
    description:
      "The site-wide switches staff set (D-29), for pages anyone may see, such as the privacy policy. Signed in, the same is `features` on GET /v1/me.",
    tags: ["Site"],
    responses: { 200: json(FeaturesSchema, "The switches") },
  }),
  async (c) => c.json(await siteSettings(await c.get("db")()).get(), 200),
);

siteRoutes.openapi(
  createRoute({
    method: "get",
    path: "/v1/site/job-roles",
    summary: "Job roles",
    description:
      "Every job role (D-72), in the order to show them, retired ones too (`retired: true`: not offered for new jobs or profiles, but jobs and profiles that have one keep it). Staff manage them in the admin portal. Signed in, the same is `jobRoles` on GET /v1/me. A job's `role` and a profile's `roles` are `value`s from here; a role's listing page is /jobs/{slug}.",
    tags: ["Site"],
    responses: { 200: json(JobRolesSchema, "The job roles") },
  }),
  async (c) => {
    c.header("Cache-Control", "public, max-age=60");
    return c.json({ roles: await jobRoles(await c.get("db")()).list() }, 200);
  },
);
