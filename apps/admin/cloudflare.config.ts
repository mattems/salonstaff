import { bindings, defineConfig } from "cf/config";

/**
 * The admin portal: the built app, plus a small Worker (worker/index.ts) that forwards the app's API
 * calls (/api/admin/v1/*) to the API Worker over a service binding. Its hostname must be behind
 * Cloudflare Access before the first deploy (docs/runbooks/cloudflare-access.md).
 *
 * Only `cf build` and `cf deploy` read this (D-42): locally the app runs on Vite alone, which
 * forwards /api to the API itself (vite.config.ts).
 */
export default defineConfig({
  // Salon Staff's own Cloudflare account (D-01), so nothing lands in another one. Not a secret.
  accountId: "0bd70cec1a14dbc54429ab7f1efbb41a",
  worker: {
    name: "salonstaff-admin",
    entrypoint: "./worker/index.ts",
    compatibilityDate: "2026-08-01",
    // Only the custom domain, which Access protects. A workers.dev or preview address would be a
    // way around it.
    domains: ["admin.salonstaff.com.au"],
    workersDev: false,
    previewUrls: false,
    assets: { notFoundHandling: "single-page-application", runWorkerFirst: ["/api/*"] },
    env: {
      ASSETS: bindings.assets(),
      API: bindings.worker({ worker: "salonstaff-api" }),
    },
  },
});
