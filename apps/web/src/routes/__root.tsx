/// <reference types="vite/client" />
// Before anything that builds a zod schema: no `new Function`, which the CSP blocks.
import "@salonstaff/shared/no-eval";
import { BRAND, openWhileHolding } from "@salonstaff/shared";
import { Toaster } from "@salonstaff/ui/components/sonner";
import { TooltipProvider } from "@salonstaff/ui/components/tooltip";
import { EnvironmentBadge } from "@salonstaff/ui/environment-badge";
import {
  createRootRoute,
  HeadContent,
  Outlet,
  redirect,
  Scripts,
  useLocation,
} from "@tanstack/react-router";
import { type ReactNode, useEffect } from "react";
import { PublicFooter, PublicHeader } from "@/components/brand/public-frame";
import { ContactProvider } from "@/components/contact";
import { NavigationProgress } from "@/components/navigation-progress";
import { NotFound, PageError } from "@/components/page";
import { PreviewBadge } from "@/components/preview-badge";
import { SiteFooter, SiteHeader } from "@/components/site-chrome";
import { holdingMark, isHolding } from "@/lib/holding-mode";
import { currentUser, rememberMe } from "@/lib/session";
import { useShownPathname } from "@/lib/shown-page";
import { turnstileMark } from "@/lib/turnstile";
import styles from "../styles.css?url";

export const Route = createRootRoute({
  beforeLoad: async ({ location, preload }) => {
    // Holding page (D-37): a page that isn't open loads in full, so the server sends it to the
    // holding page. Only in the browser: the server never renders such a page in holding mode.
    // Not while preloading a link's page (on hover), which mustn't navigate.
    if (isHolding() && !preload && !openWhileHolding(location.pathname)) {
      throw redirect({ href: location.href, reloadDocument: true });
    }
    return { me: await currentUser() };
  },
  head: ({ matches }) => {
    // Any page that came up empty (an unknown address, a job that isn't there) says so.
    // `_notFound` is how the router marks a not-found handled at the root.
    const missing = matches.some(
      (match) => match.status === "notFound" || (match as { _notFound?: boolean })._notFound,
    );
    return {
      meta: [
        { charSet: "utf-8" },
        { name: "viewport", content: "width=device-width, initial-scale=1" },
        {
          title: missing
            ? `Page not found · ${BRAND.name}`
            : `${BRAND.name}: hair and beauty jobs in Australia`,
        },
        ...(missing ? [{ name: "robots", content: "noindex" }] : []),
        {
          name: "description",
          content:
            "Hair and beauty jobs across Australia, and a directory of salons. Apply with one profile; salons post jobs free during launch.",
        },
      ],
      links: [{ rel: "stylesheet", href: styles }],
    };
  },
  shellComponent: RootDocument,
  component: RootLayout,
  notFoundComponent: NotFound,
  errorComponent: PageError,
});

function RootDocument({ children }: { children: ReactNode }) {
  return (
    <html lang="en-AU" {...holdingMark()} {...turnstileMark()}>
      <head>
        <HeadContent />
      </head>
      <body className="flex min-h-screen flex-col bg-background text-foreground antialiased">
        {children}
        <Scripts />
      </body>
    </html>
  );
}

/**
 * Pages with their own frame: the salon management area, with a sidebar (D-20), and share pages,
 * with no site header or footer (D-60).
 */
const ownFrame = (pathname: string) =>
  pathname === "/employer" || pathname.startsWith("/employer/") || pathname.startsWith("/p/");

/**
 * The redesigned public pages (D-63): the brand's header and footer on the bone ground. The rest
 * keep the plain ones until they're redesigned; add each here as it is. The contact form (D-66)
 * takes the same look as the page it opens on.
 */
const publicFrame = (pathname: string) =>
  pathname === "/" ||
  pathname === "/for-salons" ||
  // Sign-in (D-67).
  pathname === "/sign-in" ||
  pathname === "/jobs" ||
  pathname.startsWith("/jobs/") ||
  // The salon pages (D-64), but not yet their claim pages.
  ((pathname === "/salons" || pathname.startsWith("/salons/")) && !pathname.endsWith("/claim"));

/**
 * `?view=app`: the app opened this page in its in-app browser (the terms, the privacy policy), so
 * it shows only the page's content, with no header or footer to wander off through.
 */
const APP_VIEW = "app";

function RootLayout() {
  const { me } = Route.useRouteContext();
  const { search } = useLocation();
  // The frame goes with the page on screen: on a click the address changes at once, the page
  // when the next one is ready (`useShownPathname`).
  const pathname = useShownPathname();
  // The server read who is signed in for this page: the next page needn't ask again.
  useEffect(() => rememberMe(me), [me]);
  if ((search as { view?: unknown }).view === APP_VIEW) {
    return (
      <ContactProvider look="plain">
        <main className="flex-1">
          <Outlet />
        </main>
      </ContactProvider>
    );
  }
  // Holding page (D-37): an open page (privacy, terms, an endorsement…) on its own, with no header
  // or footer leading into the rest of the site.
  if (isHolding()) {
    return (
      <TooltipProvider>
        <main className="flex-1">
          <Outlet />
        </main>
        <Toaster />
      </TooltipProvider>
    );
  }
  if (ownFrame(pathname)) {
    return (
      <TooltipProvider>
        <ContactProvider look={pathname.startsWith("/p/") ? "brand" : "plain"}>
          <NavigationProgress />
          <Outlet />
          <Toaster />
          <EnvironmentBadge />
          <PreviewBadge />
        </ContactProvider>
      </TooltipProvider>
    );
  }
  if (publicFrame(pathname)) {
    return (
      <TooltipProvider>
        <ContactProvider look="brand">
          <NavigationProgress />
          <div className="flex flex-1 flex-col bg-bone text-stone-900">
            <PublicHeader me={me} />
            <main className="flex-1">
              <Outlet />
            </main>
            <PublicFooter me={me} />
          </div>
          <Toaster />
          <EnvironmentBadge />
          <PreviewBadge />
        </ContactProvider>
      </TooltipProvider>
    );
  }
  return (
    <TooltipProvider>
      <ContactProvider look="plain">
        <NavigationProgress />
        <SiteHeader me={me} />
        <main className="flex-1">
          <Outlet />
        </main>
        <SiteFooter me={me} />
        <Toaster />
        <EnvironmentBadge />
        <PreviewBadge />
      </ContactProvider>
    </TooltipProvider>
  );
}
