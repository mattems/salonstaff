import { createFileRoute, Outlet } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { SalonShell, type SalonSummary } from "@/components/salon-shell";
import { api, unwrap } from "@/lib/api";
import { requireSignedIn } from "@/lib/session";

/**
 * The salon management area (`?as=employer` when signing in, D-20): hiring across every salon
 * you're on, and each salon's own pages, in a sidebar. Your salons (with their unread counts)
 * are read again on each page, and every 30 seconds while the tab is showing, so the Messages
 * badge in the sidebar stays current.
 */
export const Route = createFileRoute("/employer")({
  beforeLoad: async ({ context, location }) => {
    const me = requireSignedIn(context.me, location.href, "employer");
    const salons = unwrap(await api.GET("/v1/employer/salons")).items;
    return { me, salons };
  },
  component: EmployerLayout,
});

/** How often the sidebar's unread counts are read again while the tab is showing. */
const UNREAD_EVERY_MS = 30_000;

function EmployerLayout() {
  const { me, salons: loaded } = Route.useRouteContext();
  const salons = useFreshSalons(loaded);
  return (
    <SalonShell me={me} salons={salons}>
      <Outlet />
    </SalonShell>
  );
}

/**
 * The salons read with the page, replaced by newer copies read every 30 seconds while the tab is
 * showing (and when it's shown again). A page change reads them afresh, which wins again.
 */
function useFreshSalons(loaded: SalonSummary[]): SalonSummary[] {
  const [polled, setPolled] = useState<{ for: SalonSummary[]; salons: SalonSummary[] } | null>(
    null,
  );
  const latest = useRef(loaded);
  useEffect(() => {
    latest.current = loaded;
  }, [loaded]);

  useEffect(() => {
    const read = async () => {
      if (document.hidden) return;
      const asked = latest.current;
      const { data } = await api.GET("/v1/employer/salons").catch(() => ({ data: undefined }));
      if (data) setPolled({ for: asked, salons: data.items });
    };
    const onVisibility = () => void read();
    const timer = setInterval(() => void read(), UNREAD_EVERY_MS);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  return polled?.for === loaded ? polled.salons : loaded;
}
