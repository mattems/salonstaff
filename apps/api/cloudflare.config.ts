import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { bindings, defineConfig, exports, triggers } from "cf/config";

/**
 * The API Worker: /v1/* (website + mobile), /v1/auth/* (Better Auth), /admin/v1/* (admin portal).
 *
 * One config, two sets of settings, picked by the mode (D-42): `cf build` and `cf deploy` build in
 * Vite's `production` mode and get the deployed settings; `cf dev` (`development`), the tests (`test`)
 * and every other mode get the local ones, so nothing local can reach a public address.
 * ENVIRONMENT is never set here: unset counts as production; locally .dev.vars sets it (see
 * `devVars`).
 * Secrets are set with `cf workers secrets update` (docs/runbooks/rotate-a-secret.md).
 */
export default defineConfig(({ mode }) => {
  const production = mode === "production";
  return {
    // Salon Staff's own Cloudflare account (D-01), so nothing lands in another one. Not a secret.
    accountId: "0bd70cec1a14dbc54429ab7f1efbb41a",
    worker: {
      name: "salonstaff-api",
      entrypoint: "./src/index.ts",
      compatibilityDate: "2026-08-01",
      compatibilityFlags: ["nodejs_compat"],
      // Only the custom domain: no workers.dev or preview address.
      workersDev: false,
      previewUrls: false,
      observability: { enabled: true },
      ...(production && {
        domains: ["api.salonstaff.com.au"],
        // Next to the database. Set to the PlanetScale region you choose (docs/runbooks/first-deploy.md).
        placement: { region: "aws:ap-southeast-2" },
      }),
      // Daily clean-up (src/lib/housekeeping.ts). Locally, run it from the Local Explorer
      // (http://localhost:8890/cdn-cgi/local/explorer).
      triggers: [triggers.scheduled({ schedule: "17 3 * * *" })],
      // Live conversations (D-18): one room per application.
      exports: { ConversationRoom: exports.durableObject({ storage: "sqlite" }) },
      env: {
        ...(production ? productionVars : localVars),
        ...(mode === "development" && devVars()),
        // salonstaff-production on PlanetScale, Sydney, caching off (docs/runbooks/planetscale.md). Not a secret.
        HYPERDRIVE: production
          ? bindings.hyperdrive({ id: "c14536847dcc4b5999fe27096f44ca36" })
          : bindings.hyperdrive({
              id: "00000000000000000000000000000000",
              dev: {
                connectionString: "postgres://salonstaff:salonstaff@localhost:54349/salonstaff",
              },
            }),
        MEDIA: bindings.r2({ name: production ? "salonstaff-media" : "salonstaff-media-local" }),
        PRIVATE: bindings.r2({
          name: production ? "salonstaff-private" : "salonstaff-private-local",
        }),
        CONVERSATIONS: bindings.durableObject({
          worker: "salonstaff-api",
          exportName: "ConversationRoom",
        }),
        // Must match src/middleware/rate-limit.ts.
        RATE_LIMITER: bindings.rateLimit({ namespace: "1000", simple: { limit: 300, period: 60 } }),
        AUTH_RATE_LIMITER: bindings.rateLimit({
          namespace: "2000",
          simple: { limit: 10, period: 60 },
        }),
        UPLOAD_RATE_LIMITER: bindings.rateLimit({
          namespace: "3000",
          simple: { limit: 30, period: 60 },
        }),
      },
    },
  };
});

const localVars = {
  BILLING: bindings.text("off"),
  APP_ORIGIN: bindings.text("http://localhost:5300"),
  ADMIN_ORIGIN: bindings.text("http://localhost:5301"),
  APP_ORIGINS: bindings.text("http://localhost:5300,http://localhost:5301"),
  EMAIL_FROM: bindings.text("Salon Staff <hello@salonstaff.localhost>"),
  INBOUND_EMAIL_DOMAIN: bindings.text("salonstaff.localhost"),
  MEDIA_URL: bindings.text("http://localhost:8890/media"),
};

const productionVars = {
  // Real payments through Stripe (D-32): needs STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET
  // (docs/runbooks/stripe.md). Listings stay free while the admin's "Free job listings" is on.
  BILLING: bindings.text("on"),
  // Stripe's live GST tax rate (10%, inclusive, Australia): invoices show the GST in each price.
  STRIPE_GST_RATE: bindings.text("txr_1Um3bsPK7tMYFvzJJB33AgIf"),
  APP_ORIGIN: bindings.text("https://salonstaff.com.au"),
  ADMIN_ORIGIN: bindings.text("https://admin.salonstaff.com.au"),
  APP_ORIGINS: bindings.text("https://salonstaff.com.au,https://admin.salonstaff.com.au"),
  EMAIL_FROM: bindings.text("Salon Staff <hello@salonstaff.com.au>"),
  // Visa holders' My VEVO addresses (D-08): Email Routing's catch-all sends them to this Worker
  // (docs/runbooks/my-vevo-email.md).
  INBOUND_EMAIL_DOMAIN: bindings.text("salonstaff.com.au"),
  MEDIA_URL: bindings.text("https://cdn.salonstaff.com.au"),
  // The iOS app's bundle ID: Apple ID tokens from the app carry it as their audience.
  APPLE_BUNDLE_ID: bindings.text("au.com.salonstaff.app"),
  // The iOS app's Google client: Google ID tokens from it may carry it as their audience.
  GOOGLE_IOS_CLIENT_ID: bindings.text(
    "1090789146764-s30ci847d88aqtshkm3itc6o0kbk3b31.apps.googleusercontent.com",
  ),
  // Cloudflare Access in front of the admin portal (docs/runbooks/cloudflare-access.md). Not secrets.
  ACCESS_TEAM_DOMAIN: bindings.text("salonstaff.cloudflareaccess.com"),
  ACCESS_AUD: bindings.text("14cb2847ed78ff4b2bcedf543583ab386e7c84837fe962e0316f0bd0aac98959"),
};

/**
 * Locally (`cf dev`), every name in .dev.vars as a secret. The Vite plugin 2 passes on a value from
 * .dev.vars only for a name the config declares with `bindings.secret()`, and drops the rest without
 * a word (D-42): without this, AUTH_SECRET and ENVIRONMENT never reach the Worker. After the local
 * settings, so .dev.vars can change one of those too (BILLING), as it could under Wrangler. Not in
 * the tests' mode (`test`): they set their own (vitest.config.ts), and a real key in .dev.vars must
 * never reach them. Never deployed: production's secrets are set with `cf workers secrets update`.
 */
function devVars() {
  let text: string;
  try {
    text = readFileSync(join(dirname(fileURLToPath(import.meta.url)), ".dev.vars"), "utf8");
  } catch {
    return {};
  }
  const names = [...text.matchAll(/^\s*(?:export\s+)?([A-Za-z_]\w*)\s*=/gm)].map((m) => m[1]);
  return Object.fromEntries(names.map((name) => [name, bindings.secret()]));
}
