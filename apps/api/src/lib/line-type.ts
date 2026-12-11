/**
 * Twilio Lookup's line type (D-41): before a code goes to a mobile that isn't on an account yet
 * (signing up, adding or changing a mobile), only real mobiles, so no VoIP or online numbers. It
 * costs a little per lookup, so numbers we already know aren't looked up. Without Twilio's keys
 * there's no lookup; locally, only your own numbers (`TWILIO_LOCAL_ALLOW`) are looked up.
 */

import { ApiError, lineTypeAllowed } from "@salonstaff/shared";
import type { Context } from "hono";
import type { AppEnv, Env } from "../env";
import { isLocal } from "./local";
import { numbersIn } from "./verify";

export interface LineTypeLookup {
  /** Twilio's `line_type_intelligence.type` for an E.164 number, or null when it doesn't say. */
  typeOf(phoneNumber: string): Promise<string | null>;
}

export function lineTypeFromEnv(env: Env): LineTypeLookup | null {
  const sid = env.TWILIO_ACCOUNT_SID;
  const token = env.TWILIO_AUTH_TOKEN;
  if (!sid || !token) return null;
  return {
    async typeOf(phoneNumber) {
      if (isLocal(env) && !numbersIn(env.TWILIO_LOCAL_ALLOW).has(phoneNumber)) {
        return null;
      }
      const res = await fetch(
        `https://lookups.twilio.com/v2/PhoneNumbers/${encodeURIComponent(phoneNumber)}?Fields=line_type_intelligence`,
        { headers: { Authorization: `Basic ${btoa(`${sid}:${token}`)}` } },
      );
      if (!res.ok) throw new Error(`Twilio Lookup answered ${res.status}`);
      const body = (await res.json()) as { line_type_intelligence?: { type?: string | null } };
      return body.line_type_intelligence?.type ?? null;
    },
  };
}

/**
 * Refuses a number that isn't someone's own mobile. If the lookup itself fails, the code goes
 * anyway: the other checks still stand, and a sign-up shouldn't wait on Twilio.
 */
export async function requireRealMobile(c: Context<AppEnv>, phoneNumber: string): Promise<void> {
  const lookup = c.get("lineType")();
  if (!lookup) return;
  let type: string | null;
  try {
    type = await lookup.typeOf(phoneNumber);
  } catch (error) {
    console.error(
      JSON.stringify({ level: "error", event: "line_type_lookup_failed", error: String(error) }),
    );
    return;
  }
  if (lineTypeAllowed(type)) return;
  console.log(JSON.stringify({ level: "info", event: "line_type_refused", type }));
  throw new ApiError("validation_failed", {
    detail: "That number can't get codes from us",
    hint: "Use your own mobile. Landlines, and online or VoIP numbers, can't sign up.",
    errors: [{ path: "phoneNumber", message: "Use your own mobile, not an online or VoIP number" }],
  });
}
