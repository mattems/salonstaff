# D-42 The `cf` CLI instead of Wrangler

**Status:** Accepted (2026-12-09). Deployed with it since 2026-12-19.

**Decision.** The three Workers are configured, built and deployed with Cloudflare's `cf` CLI (1.0) and
the Cloudflare Vite plugin 2.0, which replace Wrangler. Wrangler is gone from the repo.

- **Config.** Each app has a `cloudflare.config.ts` (`cf/config`) in place of `wrangler.jsonc`. There
  are no Wrangler environments: the config is a function of the mode. Vite's `production` mode, the one
  `cf build` and `cf deploy` build in, gets the deployed settings; every other mode (`development` under
  `cf dev`, `test` in the API's tests) gets the local ones. A build is production unless said otherwise,
  where Wrangler's default was local.
- **Bundler.** All three build with Vite. The API gained a `vite.config.ts` (port 8890, local state still
  in `.wrangler/state`, minified, source maps). The admin portal adds the plugin only when building:
  locally Vite serves it alone and proxies `/api`, as before.
- **Local secrets.** The Vite plugin 2 passes on a value from `.dev.vars` only for a name the config
  declares with `bindings.secret()`, and drops the rest silently. So in `development` mode the API's
  config declares every name it finds in `.dev.vars` (`devVars()`); without it AUTH_SECRET and
  ENVIRONMENT never arrived (2026-12-09). Not in `test` mode (the tests set their own) nor production.
- **Durable Object.** `ConversationRoom` is declared in `exports` (`storage: "sqlite"`), not with a
  `migrations` entry.
- **Tests.** `@cloudflare/vitest-plugin` reads `cloudflare.config.ts` (`config: true`, mode `test`).
- **Commands.** `bun run deploy` runs `bunx cf deploy` in each app. Secrets:
  `cf workers secrets update <NAME> --worker <worker>`. Local scheduled runs: the Local Explorer
  (`/cdn-cgi/local/explorer`) instead of `--test-scheduled`.
- **Node, not Bun.** `cf` refuses to load `cloudflare.config.ts` on Bun. Bun stays the package manager and
  script runner; `bunx cf` and the `cf` scripts run it on Node (its shebang).

**Why.** Matt moved to `cf`, which replaces Wrangler. One config per mode is also simpler than
`env.production` blocks that had to repeat every binding.

**Watch.** `cf` 1.0 asks for Node 26.12 or later (22.23 and 24.22 also work). Matt's 26.2 runs it, with a warning.
The first `cf deploy` of the API is the first without a Durable Object `migrations` list: check
conversations still open afterwards.
