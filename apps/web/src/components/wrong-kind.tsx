/**
 * A page that needs the other kind of account (D-61): a salon's invite or claim opened while
 * signed in as a job seeker, say. The two accounts are separate, so it explains and offers to
 * sign out and sign in with the right one, coming back here.
 */
import { Button } from "@salonstaff/ui/components/button";
import type { Me } from "@/lib/session";
import { signInPath } from "@/lib/session";
import { Notice } from "./page";
import { useSignOut } from "./site-chrome";

/** What it says, and the way out, for a page in the brand's look to say the same (For salons). */
export function useWrongKind(me: Me, what: string, here: string) {
  const signOut = useSignOut();
  const salonNeeded = me.kind === "seeker";
  return {
    title: salonNeeded ? "This needs a salon account" : "This needs a job seeker's account",
    body: `You're signed in with your ${salonNeeded ? "job seeker's" : "salon"} account${
      me.email ? ` (${me.email})` : ""
    }. ${what} ${
      salonNeeded
        ? "needs a salon account, which is separate: salon accounts sign in with email, Google or Apple."
        : "needs a job seeker's account, which is separate: job seekers sign in with their mobile."
    }`,
    action: `Sign out and use ${salonNeeded ? "a salon account" : "your mobile"}`,
    switchAccount: () => void signOut(signInPath(here, salonNeeded ? "employer" : undefined)),
  };
}

export function WrongKind({ me, what, here }: { me: Me; what: string; here: string }) {
  const wrong = useWrongKind(me, what, here);
  return (
    <Notice title={wrong.title}>
      <p>{wrong.body}</p>
      <Button className="mt-3" variant="outline" onClick={wrong.switchAccount}>
        {wrong.action}
      </Button>
    </Notice>
  );
}
