import { createFileRoute, redirect } from "@tanstack/react-router";
import { layoutData } from "@/lib/salon-area";

/** A salon's team page, from before teams were the business's (D-76): the business's team now. */
export const Route = createFileRoute("/employer/$salonId/team")({
  loader: async ({ parentMatchPromise }) => {
    const salon = await layoutData(parentMatchPromise);
    throw redirect({
      to: "/employer/team",
      search: { business: salon.business?.id },
      replace: true,
    });
  },
});
