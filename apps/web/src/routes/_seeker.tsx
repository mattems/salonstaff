import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { Page } from "@/components/page";
import { requireSignedIn } from "@/lib/session";

/**
 * A job seeker's own full-width pages, apart from their profile: the inbox and their jobs.
 * Someone only on a salon's team has the salon area instead (D-41).
 */
export const Route = createFileRoute("/_seeker")({
  beforeLoad: ({ context, location }) => {
    const me = requireSignedIn(context.me, location.href);
    if (!me.sides.seeker) throw redirect({ to: me.sides.salon ? "/employer" : "/account" });
    return { me };
  },
  component: () => (
    <Page width="wide">
      <Outlet />
    </Page>
  ),
});
