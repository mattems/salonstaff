/**
 * The page on screen, which isn't always the address in the address bar. On a click the router
 * moves the address (`useLocation`) at once, but keeps the old page showing until the new one has
 * its data. Whatever frames the page (which frame it is, the salon sidebar's highlighted page, the
 * breadcrumbs, the page's width) follows the page on screen instead, so it changes with the page.
 */
import { useRouterState } from "@tanstack/react-router";

/** The path of the page on screen, without a trailing slash (an index page's match has one). */
export function useShownPathname(): string {
  return useRouterState({
    select: (state) => {
      const path = state.matches.at(-1)?.pathname ?? state.location.pathname;
      return path.length > 1 && path.endsWith("/") ? path.slice(0, -1) : path;
    },
  });
}

/**
 * True while the router is opening another page (a new address, not the same page reading its
 * data again): the page on screen stays until the next one is ready.
 */
export function useOpeningPage(): boolean {
  return useRouterState({
    select: (state) =>
      state.status === "pending" &&
      state.resolvedLocation !== undefined &&
      state.location.href !== state.resolvedLocation.href,
  });
}
