import type { Env } from "../env";

/**
 * Local development: the one test for every local stand-in (dev login, `/v1/dev/*`, Log in as,
 * the staff picker, mock identity checks and checkout, SMS to Mailpit, `/media`, the switches
 * that turn rate limits off or force free listings). `ENVIRONMENT` is never set deployed, and
 * Cloudflare Access's audience always is, so a single mis-set secret can't open them.
 */
export const isLocal = (env: Pick<Env, "ENVIRONMENT" | "ACCESS_AUD">) =>
  env.ENVIRONMENT === "local" && !env.ACCESS_AUD;
