import { createFileRoute, redirect } from "@tanstack/react-router";

/** A salon's team page, from before teams were the business's (D-76): the business's team now. */
export const Route = createFileRoute("/employer/$salonId/team")({
  beforeLoad: () => {
    throw redirect({ to: "/employer/team", replace: true });
  },
});
