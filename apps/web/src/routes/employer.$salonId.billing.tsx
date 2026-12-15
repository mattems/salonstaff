import { createFileRoute, redirect } from "@tanstack/react-router";

/** A salon's billing page, from before billing was the business's (D-76): the business's now. */
export const Route = createFileRoute("/employer/$salonId/billing")({
  beforeLoad: () => {
    throw redirect({ to: "/employer/billing", replace: true });
  },
});
