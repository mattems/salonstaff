/**
 * Forwards the Stripe sandbox's webhooks to your local API, for trying billing with BILLING=on
 * (docs/runbooks/stripe.md). Run it alongside `bun dev`; Ctrl-C stops it.
 *
 *   bun run stripe:listen
 *
 * Needs the Stripe CLI (`brew install stripe/stripe-cli/stripe`) and, once,
 * `stripe login --project-name salonstaff`. It checks first that STRIPE_WEBHOOK_SECRET in
 * apps/api/.dev.vars is this CLI's signing secret (the CLI keeps the same one), since the API
 * turns away every event signed with another. It never prints the secret or changes .dev.vars.
 */
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

const PROJECT = "salonstaff";
/** The local API (apps/api/vite.config.ts) and its webhook (routes/billing.ts). */
const FORWARD_TO = "localhost:8890/v1/webhooks/stripe";
/** The events the webhook handles (routes/billing.ts). */
const EVENTS = [
  "checkout.session.completed",
  "checkout.session.async_payment_succeeded",
  "checkout.session.async_payment_failed",
  "checkout.session.expired",
];
const DEV_VARS = resolve(import.meta.dir, "../apps/api/.dev.vars");

if (!Bun.which("stripe")) {
  console.error("✗ The Stripe CLI isn't installed: brew install stripe/stripe-cli/stripe");
  process.exit(1);
}

/** A value in apps/api/.dev.vars, quotes taken off. */
function devVar(name: string): string | undefined {
  if (!existsSync(DEV_VARS)) return undefined;
  const line = readFileSync(DEV_VARS, "utf8")
    .split("\n")
    .find((l) => l.startsWith(`${name}=`));
  return line
    ?.slice(name.length + 1)
    .trim()
    .replace(/^(["'])(.*)\1$/, "$2");
}

const printed = Bun.spawnSync(["stripe", "listen", "--project-name", PROJECT, "--print-secret"]);
if (printed.exitCode !== 0) {
  console.error(printed.stderr.toString().trim());
  console.error(
    `✗ The Stripe CLI couldn't get its signing secret (above). If it isn't signed in yet:\n  stripe login --project-name ${PROJECT}`,
  );
  process.exit(1);
}
const secret = printed.stdout.toString().trim();

if (devVar("STRIPE_WEBHOOK_SECRET") !== secret) {
  console.warn(
    "! STRIPE_WEBHOOK_SECRET in apps/api/.dev.vars isn't this Stripe CLI's signing secret, so the\n" +
      "  API will turn every event away. Set it to the whsec_… the CLI prints below, then restart\n" +
      "  bun dev.\n",
  );
}
if (devVar("BILLING") !== "on") {
  console.warn(
    "! BILLING isn't on in apps/api/.dev.vars, so checkout uses the mock page and Stripe sends\n" +
      "  nothing to forward (docs/runbooks/stripe.md, Testing locally).\n",
  );
}

const listen = Bun.spawn(
  [
    "stripe",
    "listen",
    "--project-name",
    PROJECT,
    "--forward-to",
    FORWARD_TO,
    "--events",
    EVENTS.join(","),
  ],
  { stdio: ["inherit", "inherit", "inherit"] },
);
process.exit(await listen.exited);
