/**
 * Vericheck (D-25): the ID check for job seekers. The API key stays here: the website and app
 * get only a session's capture link and token. Nothing else imports the Vericheck SDK.
 *
 * Kept from a pass: Vericheck's signed receipt and the remembered person's ID. The receipt is
 * proof of the pass, so it holds what the session asked for (`IDENTITY_REQUEST`): the name on
 * the document and whether they're 18 or over (D-25). No images, birth date or document number.
 * The name is also compared with the profile (D-16); the receipt is never shown to salons or sent
 * to the website or app.
 */
import { ApiError } from "@salonstaff/shared";
import { type ClaimsRequest, Vericheck, VericheckError, verifyWebhook } from "@vericheck/server";
import type { Context } from "hono";
import type { AppEnv, Env } from "../env";
import { isLocal } from "./auth-config";

export type { Vericheck };
export { VericheckError, verifyWebhook };

/**
 * What a session asks the receipt to say (Matt, 2026-11-29): the name, to compare with the
 * profile, and whether they're 18 or over. Not the document's type, country or expiry (dropped
 * in the 2026-12-11 audit, C-4): nothing reads them, and the receipt is kept.
 */
export const IDENTITY_REQUEST: ClaimsRequest = { name: true, age_over: 18 };

/** Vericheck, when VERICHECK_KEY is set; else null. `send` replaces the network (tests). */
export function vericheckFromEnv(env: Env, send?: typeof fetch): Vericheck | null {
  if (!env.VERICHECK_KEY) return null;
  return new Vericheck({
    apiKey: env.VERICHECK_KEY,
    ...(env.VERICHECK_URL ? { baseUrl: env.VERICHECK_URL } : {}),
    ...(env.VERICHECK_APP ? { serviceId: env.VERICHECK_APP } : {}),
    ...(send ? { fetch: send } : {}),
  });
}

/** The Vericheck client, or why there isn't one. */
export function requireVericheck(c: Context<AppEnv>): Vericheck {
  const vericheck = c.get("vericheck")();
  if (!vericheck) {
    throw new ApiError("not_configured", {
      detail: "ID checks aren't set up on this server",
      hint: "Set VERICHECK_KEY and the other VERICHECK_ settings (docs/runbooks/vericheck.md).",
    });
  }
  // A test key runs no checks: its passes prove nothing, so it's for local work only.
  if (vericheck.testMode && !isLocal(c.env)) {
    throw new ApiError("not_configured", {
      detail: "This server has a Vericheck test key",
      hint: "Deployed, VERICHECK_KEY must be a live key (vck_live_…).",
    });
  }
  return vericheck;
}

/** Vericheck didn't answer, or said no: the caller tries again later. */
export function vericheckUnavailable(error: unknown): ApiError {
  console.error(
    JSON.stringify({
      level: "error",
      event: "vericheck_failed",
      status: error instanceof VericheckError ? error.status : null,
      code: error instanceof VericheckError ? error.code : null,
      message: error instanceof Error ? error.message : String(error),
    }),
  );
  return new ApiError("upstream_unavailable", {
    detail: "The ID check service didn't answer",
    hint: "Try again in a few minutes. Nothing was changed.",
  });
}

/**
 * Asks Vericheck to forget each remembered person (their face template is deleted there). Done
 * before an account or its checks are deleted, so the IDs aren't lost first: if Vericheck can't
 * be reached, this throws and nothing is deleted. One already forgotten (404) is fine.
 */
export async function forgetPeople(c: Context<AppEnv>, personIds: string[]): Promise<void> {
  if (personIds.length === 0) return;
  const vericheck = c.get("vericheck")();
  if (!vericheck) {
    // Locally the key may have been taken out since: there's nobody to ask.
    if (isLocal(c.env)) return;
    throw new ApiError("not_configured", {
      detail: "Their ID check can't be forgotten: Vericheck isn't set up on this server",
      hint: "Set VERICHECK_KEY (docs/runbooks/vericheck.md), then try again. Nothing was deleted.",
    });
  }
  for (const personId of personIds) {
    try {
      await vericheck.people.forget(personId);
    } catch (error) {
      if (error instanceof VericheckError && error.status === 404) continue;
      throw vericheckUnavailable(error);
    }
  }
}
