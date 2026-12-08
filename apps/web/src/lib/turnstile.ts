/**
 * Cloudflare Turnstile's site key (D-41), from the Worker's `TURNSTILE_SITE_KEY`. The server reads
 * it and marks the page's <html>; the browser reads the mark (as src/lib/holding-mode.ts does).
 * None: no widget, and the API doesn't ask for a token either (its secret is unset too).
 */
import { serverHooks } from "./server-context";

const MARK = "data-turnstile";

export function turnstileSiteKey(): string | null {
  if (typeof document !== "undefined") return document.documentElement.getAttribute(MARK) || null;
  return serverHooks()?.current()?.turnstileSiteKey ?? null;
}

/** Spread on <html>. */
export const turnstileMark = (): Record<string, string> => {
  const key = turnstileSiteKey();
  return key ? { [MARK]: key } : {};
};

/** Where Turnstile's script and frame come from: the page's CSP allows it. */
export const TURNSTILE_ORIGIN = "https://challenges.cloudflare.com";

/** The header the API reads the token from (apps/api/src/lib/turnstile.ts). */
export const TURNSTILE_HEADER = "X-Turnstile-Token";

export const humanHeaders = (token: string | undefined): Record<string, string> =>
  token ? { [TURNSTILE_HEADER]: token } : {};
