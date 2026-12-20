# D-79 The API reference is for local development only

**Status:** Accepted and built (2026-12-20). Not deployed yet.

**Problem.** The API served its reference (`/docs`) and OpenAPI document (`/v1/openapi.json`) to
anyone, at api.salonstaff.com.au and through the website's `/api/*`. It's a map of every public
route for whoever wants to probe them, and nobody outside needs it: the website and the app get
their types from the code (`bun run api:types`), not from the deployed API. Matt: "i would like to
see them on dev but not in prod".

## Decision

- **`/docs` and `/v1/openapi.json` are served only when `isLocal`** (ENVIRONMENT `local` and no
  Cloudflare Access audience), like the other local stand-ins. Anywhere else they're the usual 404.
- **`/v1` names them only locally:** `docs_url` and `openapi_url` are null deployed.
- The admin routes were already left out of the public document; that stays.

Hiding the reference doesn't secure a route: every route still has to refuse what it should
(`pentest.test.ts`). It only stops handing out the list.
