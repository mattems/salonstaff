import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { Page } from "@/components/page";
import { requireSignedIn } from "@/lib/session";

/**
 * A job seeker's own full-width pages, apart from their profile: the inbox and their jobs.
 * A salon's account has the salon area instead (D-61).
 */
export const Route = createFileRoute("/_seeker")({
  beforeLoad: ({ context, location }) => {
    const me = requireSignedIn(context.me, location.href, "seeker");
    if (me.kind !== "seeker") throw redirect({ to: "/employer" });
    // Their mobile came off ("Lost your number?"): their account asks for one first.
    if (!me.phoneNumber) throw redirect({ to: "/account" });
    return { me };
  },
  component: () => (
    <Page width="wide">
      <Outlet />
    </Page>
  ),
});
