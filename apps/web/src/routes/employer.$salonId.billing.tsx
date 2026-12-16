import { createFileRoute, redirect } from "@tanstack/react-router";
import { layoutData } from "@/lib/salon-area";

/** A salon's billing page, from before billing was the business's (D-76): the business's now. */
export const Route = createFileRoute("/employer/$salonId/billing")({
  loader: async ({ parentMatchPromise }) => {
    const salon = await layoutData(parentMatchPromise);
    throw redirect({
      to: "/employer/billing",
      search: { business: salon.business?.id },
      replace: true,
    });
  },
});
