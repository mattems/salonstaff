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
import type { ReactNode } from "react";
import { NotFound, PageError } from "@/components/page";
import { PreviewBadge } from "@/components/preview-badge";
import { SiteFooter, SiteHeader } from "@/components/site-chrome";
import { holdingMark, isHolding } from "@/lib/holding-mode";
import { currentUser } from "@/lib/session";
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

/** The salon management area has its own frame, with a sidebar (D-20). */
const ownFrame = (pathname: string) =>
  pathname === "/employer" || pathname.startsWith("/employer/");

/**
 * `?view=app`: the app opened this page in its in-app browser (the terms, the privacy policy), so
 * it shows only the page's content, with no header or footer to wander off through.
 */
const APP_VIEW = "app";

function RootLayout() {
  const { me } = Route.useRouteContext();
  const { pathname, search } = useLocation();
  if ((search as { view?: unknown }).view === APP_VIEW) {
    return (
      <main className="flex-1">
        <Outlet />
      </main>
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
        <Outlet />
        <Toaster />
        <EnvironmentBadge />
        <PreviewBadge />
      </TooltipProvider>
    );
  }
  return (
    <TooltipProvider>
      <SiteHeader me={me} />
      <main className="flex-1">
        <Outlet />
      </main>
      <SiteFooter />
      <Toaster />
      <EnvironmentBadge />
      <PreviewBadge />
    </TooltipProvider>
  );
}
