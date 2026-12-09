# D-01 Stack: Cloudflare + PlanetScale, kaybee's foundations

**Status:** Accepted (2026-11-25)

**Decision.** Run everything on Cloudflare Workers with PlanetScale Postgres via Hyperdrive, and build on the
foundations of `~/www/kaybee` (Bun, Turbo, Hono + zod-openapi, Drizzle with `pg`, Better Auth, React + Vite +
shadcn admin portal, Docker Postgres + Mailpit, springboard), trimmed for a simpler product. The website is
TanStack Start (server-rendered on a Worker) so job and salon pages are indexable. One production environment.

**Why.** Matt requires Cloudflare infrastructure and a separate admin domain; kaybee already solves both.
The previous Next.js version used an embedded database and local disk, which don't run on Workers.

**Left out of kaybee:** workspaces, SSO, invite codes, two-factor, API tokens, the KB/Assistant/site apps,
the jobs Worker and queues, analytics, AI, translation, plan versioning.

**Account (2026-12-06).** Salon Staff has its own Cloudflare account, separate from One Future Sports,
Each `cloudflare.config.ts` names it with `accountId`, so nothing lands in the other account by mistake.
The `cf` CLI (D-42) uses an account-owned API token kept in 1Password and loaded by `.envrc` (direnv), not
`cf auth login`. The domain is registered with AWS (`.au` names can't move to Cloudflare's registrar);
its DNS is on Cloudflare. Production is the only deployed environment; local is staging.
