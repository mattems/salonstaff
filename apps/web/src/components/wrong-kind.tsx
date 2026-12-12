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

export function WrongKind({ me, what, here }: { me: Me; what: string; here: string }) {
  const signOut = useSignOut();
  const salonNeeded = me.kind === "seeker";
  return (
    <Notice
      title={salonNeeded ? "This needs a salon account" : "This needs a job seeker's account"}
    >
      <p>
        You're signed in with your {salonNeeded ? "job seeker's" : "salon"} account
        {me.email ? ` (${me.email})` : ""}. {what}{" "}
        {salonNeeded
          ? "needs a salon account, which is separate: salon accounts sign in with email, Google or Apple."
          : "needs a job seeker's account, which is separate: job seekers sign in with their mobile."}
      </p>
      <Button
        className="mt-3"
        variant="outline"
        onClick={() => void signOut(signInPath(here, salonNeeded ? "employer" : undefined))}
      >
        Sign out and use {salonNeeded ? "a salon account" : "your mobile"}
      </Button>
    </Notice>
  );
}
