import { bindings, defineConfig } from "cf/config";

/**
 * The website: TanStack Start, server-rendered on this Worker (src/server.ts). It forwards /api/*
 * to the API Worker over the API service binding (src/routes/api.$.ts), so the session cookie
 * belongs to this hostname only. Locally, without the binding, it calls the API at
 * http://localhost:8890 (src/lib/upstream.ts).
 *
 * `cf build` and `cf deploy` build in Vite's `production` mode and get the deployed settings; every
 * other mode (`cf dev`, `vite dev`) gets the local ones (D-42).
 */
export default defineConfig(({ mode }) => {
  const production = mode === "production";
  return {
    // Salon Staff's own Cloudflare account (D-01), so nothing lands in another one. Not a secret.
    accountId: "0bd70cec1a14dbc54429ab7f1efbb41a",
    worker: {
      name: "salonstaff-web",
      entrypoint: "./src/server.ts",
      compatibilityDate: "2026-08-01",
      compatibilityFlags: ["nodejs_compat"],
      // Only the custom domain: no workers.dev or preview address.
      workersDev: false,
      previewUrls: false,
      observability: { enabled: true },
      ...(production && {
        domains: ["salonstaff.com.au"],
        // Next to the API and the database (see apps/api/cloudflare.config.ts).
        placement: { region: "aws:ap-southeast-2" },
      }),
      env: {
        API: bindings.worker({ worker: "salonstaff-api" }),
        ...(production
          ? {
              // The holding page (D-37) until the website is finished: remove this line and deploy
              // to open it. HOLDING_PREVIEW_KEY (a secret) lets Matt see the whole site meanwhile.
              HOLDING_PAGE: bindings.text("on"),
              // Cloudflare Turnstile's site key (D-41), with TURNSTILE_SECRET_KEY on the API
              // (docs/runbooks/turnstile.md). Not a secret: it's in every page.
              TURNSTILE_SITE_KEY: bindings.text("0x4AAAAAAGmuCa0mghM84zIQ"),
            }
          : {
              // Cloudflare's test site key, which always passes.
              TURNSTILE_SITE_KEY: bindings.text("1x00000000000000000000AA"),
            }),
      },
    },
  };
});
