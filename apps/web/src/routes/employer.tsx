import { createFileRoute, Outlet } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { type BusinessSummary, SalonShell, type SalonSummary } from "@/components/salon-shell";
import { api, unwrap } from "@/lib/api";
import { businessFor, rememberBusiness, rememberedBusiness } from "@/lib/salon-area";
import { requireSignedIn } from "@/lib/session";

/**
 * The salon management area (`?as=employer` when signing in, D-20): hiring across the salons you
 * reach, each salon's own pages, and your business's team and billing (D-76), in a sidebar. An
 * account on several businesses works in one at a time, chosen in the sidebar (`businessFor`).
 * Your salons (with their unread counts) and businesses (with their requests to pay) are read
 * again on each page, and every 30 seconds while the tab is showing, so the sidebar's badges stay
 * current.
 *
 * They're read by the loader, not `beforeLoad`, so alongside the page's own data rather than
 * before it (D-57): a page under here reads them with `useSalons()`, or its loader awaits
 * `parentMatchPromise`.
 */
export const Route = createFileRoute("/employer")({
  beforeLoad: ({ context, location }) => ({
    me: requireSignedIn(context.me, location.href, "employer"),
  }),
  loader: ({ location }) => readArea(location),
  // Every page, not only when this layout is first opened: the unread counts change.
  shouldReload: true,
  component: EmployerLayout,
});

export interface Area {
  /** The salons you reach in the business you're working in. */
  salons: SalonSummary[];
  /** Every salon you reach, in every business: for the other businesses' unread counts. */
  allSalons: SalonSummary[];
  /** Every business you're on, the first you joined first. */
  businesses: BusinessSummary[];
  /** The one you're working in. Null before you're on a business: no salon added or claimed yet. */
  business: BusinessSummary | null;
}

async function readArea(place: { pathname: string; search: unknown }): Promise<Area> {
  const [salons, businesses] = await Promise.all([
    api.GET("/v1/employer/salons"),
    api.GET("/v1/employer/businesses"),
  ]);
  const allSalons = unwrap(salons).items;
  const all = unwrap(businesses).items;
  const business = businessFor(place, all, allSalons);
  return {
    salons: business ? allSalons.filter((s) => s.business?.id === business.id) : allSalons,
    allSalons,
    businesses: all,
    business,
  };
}

/** How often the sidebar's unread counts are read again while the tab is showing. */
const UNREAD_EVERY_MS = 30_000;

function EmployerLayout() {
  const { me } = Route.useRouteContext();
  const loaded = Route.useLoaderData();
  const area = useFreshArea(loaded);
  const current = area.business?.id;
  // A page about another business (a salon's, or an email's link) makes it the one you're in.
  useEffect(() => {
    if (current && current !== rememberedBusiness()) rememberBusiness(current);
  }, [current]);
  return (
    <SalonShell me={me} area={area}>
      <Outlet />
    </SalonShell>
  );
}

/**
 * The salons and business read with the page, replaced by newer copies read every 30 seconds while
 * the tab is showing (and when it's shown again). A page change reads them afresh, which wins again.
 */
function useFreshArea(loaded: Area): Area {
  const [polled, setPolled] = useState<{ for: Area; area: Area } | null>(null);
  const latest = useRef(loaded);
  useEffect(() => {
    latest.current = loaded;
  }, [loaded]);

  useEffect(() => {
    const read = async () => {
      if (document.hidden) return;
      const asked = latest.current;
      const place = {
        pathname: window.location.pathname,
        search: Object.fromEntries(new URLSearchParams(window.location.search)),
      };
      const area = await readArea(place).catch(() => null);
      if (area) setPolled({ for: asked, area });
    };
    const onVisibility = () => void read();
    const timer = setInterval(() => void read(), UNREAD_EVERY_MS);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  return polled?.for === loaded ? polled.area : loaded;
}
