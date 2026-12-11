import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { api, unwrap } from "@/lib/api";

/**
 * One of your salons (D-11): its overview, team, billing and details, and its jobs, applications
 * and profiles opened from the lists across all your salons (D-20). The sidebar is the way
 * between them.
 */
export const Route = createFileRoute("/employer/$salonId")({
  // Read alongside the page's own data, not before it (D-57): pages read it with `useSalon()`, or
  // their loaders await `parentMatchPromise` (`layoutData`).
  loader: async ({ params }) => {
    const result = await api.GET("/v1/employer/salons/{salonId}", {
      params: { path: { salonId: params.salonId } },
    });
    // Not (or no longer) on its team: back to your salons.
    if (result.response.status === 404) throw redirect({ to: "/employer" });
    return unwrap(result);
  },
  // On each of its pages, as before: what you can do here depends on it (your role, listings).
  shouldReload: true,
  component: Outlet,
});
