import { createFileRoute, Outlet } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { type BusinessSummary, SalonShell, type SalonSummary } from "@/components/salon-shell";
import { api, unwrap } from "@/lib/api";
import { requireSignedIn } from "@/lib/session";

/**
 * The salon management area (`?as=employer` when signing in, D-20): hiring across every salon
 * you reach, each salon's own pages, and your business's team and billing (D-76), in a sidebar.
 * Your salons (with their unread counts) and business (with its requests to pay) are read again
 * on each page, and every 30 seconds while the tab is showing, so the sidebar's badges stay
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
  loader: () => readArea(),
  // Every page, not only when this layout is first opened: the unread counts change.
  shouldReload: true,
  component: EmployerLayout,
});

export interface Area {
  salons: SalonSummary[];
  /** Null before you're on a business's team: no salon added or claimed yet. */
  business: BusinessSummary | null;
}

async function readArea(): Promise<Area> {
  const [salons, business] = await Promise.all([
    api.GET("/v1/employer/salons"),
    api.GET("/v1/employer/business"),
  ]);
  return {
    salons: unwrap(salons).items,
    business: business.response.status === 404 ? null : unwrap(business),
  };
}

/** How often the sidebar's unread counts are read again while the tab is showing. */
const UNREAD_EVERY_MS = 30_000;

function EmployerLayout() {
  const { me } = Route.useRouteContext();
  const loaded = Route.useLoaderData();
  const { salons, business } = useFreshArea(loaded);
  return (
    <SalonShell me={me} salons={salons} business={business}>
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
      const area = await readArea().catch(() => null);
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
