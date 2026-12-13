/**
 * Where a salon's calls to action go, by who is signed in (D-61). The root reads who is signed in
 * on the server (`currentUser`), so a page renders the right one from the start.
 *
 * - Signed out: the salon sign-in, then on to posting (or adding the salon first, as
 *   `landingAfterSignIn` does for a new account).
 * - A salon's account: straight there, never to sign in. With no salon yet, "Post a job" adds the
 *   salon first.
 * - A job seeker's account: none. Posting needs a salon's account, which is separate: the page
 *   says so instead (`WrongKind`).
 */
import { type Me, signInPath } from "./session";

export interface Cta {
  href: string;
  label: string;
}

const ONBOARDING = "/employer/onboarding";

/** "Post a job" (or `label`, say "Post a job free"). */
export function postJobCta(me: Me | null, label = "Post a job"): Cta | null {
  if (!me) return { href: signInPath("/employer", "employer"), label };
  if (me.kind !== "salon") return null;
  if (me.salons.length === 0) return { href: ONBOARDING, label: "Add your salon" };
  return { href: "/employer/jobs/new", label };
}

/** "Add your salon", or another one for an account that has one. */
export function addSalonCta(me: Me | null): Cta | null {
  if (!me) return { href: signInPath(ONBOARDING, "employer"), label: "Add your salon" };
  if (me.kind !== "salon") return null;
  return { href: ONBOARDING, label: me.salons.length ? "Add another salon" : "Add your salon" };
}

/** Both, without "Add your salon" twice for a salon's account that has none yet. */
export function salonCtas(me: Me | null, postLabel?: string): Cta[] {
  const post = postJobCta(me, postLabel);
  const add = addSalonCta(me);
  return [post, add].filter(
    (cta, index, all): cta is Cta =>
      cta !== null && all.findIndex((other) => other?.href === cta.href) === index,
  );
}
