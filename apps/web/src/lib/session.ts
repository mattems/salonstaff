/**
 * Who is signed in. Read once per page on the server; in the browser it's remembered between
 * pages and forgotten when someone signs in or out (`forgetMe`).
 */
import { redirect } from "@tanstack/react-router";
import { api, orNull, type Schemas } from "./api";
import { serverHooks } from "./server-context";

export type Me = Schemas["Me"];

let cached: Promise<Me | null> | undefined;

/** Better Auth's session cookie: `<prefix>.session_token`, with `__Secure-` in front when deployed. */
const SESSION_COOKIE = /(?:^|;\s*)[^=;\s]*\.session_token=/;

/**
 * Rendering on the Worker without a session cookie: nobody is signed in, so there's no need to ask
 * the API (which would answer 401 for every signed-out page view). The browser can't see the
 * cookie (it's httpOnly), so there it always asks.
 */
function signedOutOnServer(): boolean {
  const request = serverHooks()?.current()?.request;
  return !!request && !SESSION_COOKIE.test(request.headers.get("Cookie") ?? "");
}

async function load(): Promise<Me | null> {
  if (signedOutOnServer()) return null;
  return orNull(await api.GET("/v1/me"));
}

export function currentUser(): Promise<Me | null> {
  if (typeof window === "undefined") return load();
  cached ??= load().catch((error) => {
    cached = undefined;
    throw error;
  });
  return cached;
}

/**
 * In the browser, who the server found signed in for the page it sent: the next page needn't ask
 * the API again. Never replaces an answer already remembered, nor one being read after `forgetMe`.
 */
export function rememberMe(me: Me | null) {
  if (typeof window === "undefined") return;
  cached ??= Promise.resolve(me);
}

/** After signing in or out, or anything that changes the account (a new salon, a profile). */
export function forgetMe() {
  cached = undefined;
}

/** A path on this site that's safe to send someone back to after signing in. */
export function safeNext(next: unknown): string | undefined {
  if (typeof next !== "string" || !next.startsWith("/")) return undefined;
  // Browsers read "/\\host" and "/<tab>/host" as another site, as they do "//host".
  if (/[\\\p{Cc}]/u.test(next) || next.startsWith("//")) return undefined;
  if (next.startsWith("/api/") || next.startsWith("/sign-in")) return undefined;
  return next;
}

/** Which sign-in (D-61): a salon's, a job seeker's, or (none) the page that asks which. */
export type SignInAs = "employer" | "seeker";

export const signInPath = (next: string, as?: SignInAs) => {
  const params = new URLSearchParams({ next });
  if (as) params.set("as", as);
  return `/sign-in?${params}`;
};

/** For a page's `beforeLoad`: the signed-in person, or off to sign in and back. */
export function requireSignedIn(me: Me | null, here: string, as?: SignInAs): Me {
  if (!me) throw redirect({ href: signInPath(here, as) });
  return me;
}

/**
 * Pages that complete a claim or accept a team invite: someone coming back to one shouldn't be
 * sent elsewhere.
 */
export const isClaimPath = (path: string) =>
  path.startsWith("/claim/") ||
  path.startsWith("/invite") ||
  /^\/salons\/[^/]+\/[^/]+\/[^/]+\/claim(?:$|\?)/.test(path);

/**
 * Where to go once signed in (D-02 flows), by the account's kind (D-61). A salon's account goes to
 * the salon area, adding its salon first; a job seeker's to their account until they have a
 * profile. A claim or invite page is always gone back to: it says so if it's for the other kind.
 */
export function landingAfterSignIn(me: Me, next: string | undefined): string {
  if (next && isClaimPath(next)) return next;
  if (me.kind === "salon") {
    // A new salon owner adds their salon first, then goes back where they were.
    if (me.salons.length === 0)
      return next
        ? `/employer/onboarding?next=${encodeURIComponent(next)}`
        : "/employer/onboarding";
    return next ?? "/employer";
  }
  if (!me.profile) return next ? `/account?next=${encodeURIComponent(next)}` : "/account";
  return next ?? "/jobs";
}

/** The other kind's home, for a page that isn't for this account (D-61). */
export const homeOf = (me: Me) => (me.kind === "salon" ? "/employer" : "/account");
