/**
 * Cloudflare Turnstile (D-41, D-56): on the website, a sign-in code (to a mobile or an email) is
 * sent, an account made with Google or Apple, and the contact form sent signed out (D-66), only
 * with a token from Turnstile's widget, checked here. The website sends it as `X-Turnstile-Token`.
 * A signed-in account changing its email or mobile, or writing to us, isn't asked: it's capped per
 * account instead (`withinAccountCodeLimit`, the contact form's own limits).
 *
 * Only requests from a browser (they carry an `Origin`) are checked: the app sends none, and
 * proves itself with App Attest and Play Integrity once they're built. Until then a script can
 * leave `Origin` out too, so each request that skips the check is logged with its IP address
 * (`code_send_without_origin`, `sign_up_without_origin`, `contact_without_origin`): the rate
 * limits are what stops it. Off without `TURNSTILE_SECRET_KEY`; locally, Cloudflare's test keys
 * (`.dev.vars.example`) always pass.
 */
import { ApiError } from "@salonstaff/shared";
import type { Context } from "hono";
import type { AppEnv, Env } from "../env";

export const TURNSTILE_HEADER = "X-Turnstile-Token";

export interface HumanCheck {
  /** Whether Turnstile says the token is good (it's used up either way). */
  verify(token: string, ip: string | null): Promise<boolean>;
}

export function turnstileFromEnv(env: Env): HumanCheck | null {
  const secret = env.TURNSTILE_SECRET_KEY;
  if (!secret) return null;
  return {
    async verify(token, ip) {
      const form = new FormData();
      form.set("secret", secret);
      form.set("response", token);
      if (ip) form.set("remoteip", ip);
      const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
        method: "POST",
        body: form,
      });
      if (!res.ok) throw new Error(`Turnstile answered ${res.status}`);
      const body = (await res.json()) as { success?: boolean; "error-codes"?: string[] };
      if (!body.success) {
        console.log(
          JSON.stringify({ level: "info", event: "turnstile_refused", codes: body["error-codes"] }),
        );
      }
      return body.success === true;
    },
  };
}

const notAPerson = () =>
  new ApiError("forbidden", {
    detail: "We couldn't check you're a person",
    hint: "Reload the page and try again. If it keeps happening, try another browser.",
  });

/** The log line's event for each kind of request that came without an `Origin` to check. */
const WITHOUT_ORIGIN = {
  code: "code_send_without_origin",
  account: "sign_up_without_origin",
  contact: "contact_without_origin",
} as const;

/**
 * Refuses a browser's request without a good Turnstile token. If Turnstile itself can't be
 * reached, it goes ahead: the rate limits and the mobile's own checks still stand. `what` names
 * the request in the log line written when there's no `Origin` to check.
 */
export async function requireHuman(
  c: Context<AppEnv>,
  what: keyof typeof WITHOUT_ORIGIN,
): Promise<void> {
  const check = c.get("humanCheck")();
  if (!c.req.header("Origin")) {
    console.log(
      JSON.stringify({
        level: "info",
        event: WITHOUT_ORIGIN[what],
        ip: c.req.header("CF-Connecting-IP") ?? null,
        path: c.req.path,
      }),
    );
    return;
  }
  if (!check) return;
  const token = c.req.header(TURNSTILE_HEADER);
  if (!token) throw notAPerson();
  let ok: boolean;
  try {
    ok = await check.verify(token, c.req.header("CF-Connecting-IP") ?? null);
  } catch (error) {
    console.error(
      JSON.stringify({ level: "error", event: "turnstile_unreachable", error: String(error) }),
    );
    return;
  }
  if (!ok) throw notAPerson();
}
