import { createRouter } from "@tanstack/react-router";
import { NotFound, PageError } from "./components/page";
import { serverHooks } from "./lib/server-context";
import { routeTree } from "./routeTree.gen";

export function getRouter() {
  let shownHref: string | undefined;
  return createRouter({
    routeTree,
    // Scroll positions are restored when you move between pages, not when the page you're on
    // reloads its data (`router.invalidate()`): that would pull a live conversation back up
    // from the message that just arrived.
    scrollRestoration: ({ location }) => {
      const moved = location.href !== shownHref;
      shownHref = location.href;
      return moved;
    },
    // Pages load their data when they're opened, not when a link is hovered: the account and
    // salon pages don't need to be instant, and some reads have effects (opening an application
    // marks it viewed). Only browsing public jobs and salons preloads: their links opt in
    // (`<Link preload="intent">`, `<AppLink preload>`).
    defaultPreload: false,
    // A page preloaded in the last 30 seconds opens with that data instead of fetching again.
    // Loaders still re-run on every other visit: pages show who is signed in, and what they've done.
    defaultPreloadStaleTime: 30_000,
    // Going back to a page waits for its data to be read again, and the page shows once, current.
    // The router's default shows the copy from the last visit at once and swaps in the new one
    // when it arrives: a page that changes under you a moment after it opens (D-57).
    defaultStaleReloadMode: "blocking",
    defaultErrorComponent: PageError,
    defaultNotFoundComponent: NotFound,
    // The framework's inline scripts carry this response's nonce (src/server.ts sets the CSP).
    ssr: { nonce: serverHooks()?.current()?.nonce },
  });
}

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof getRouter>;
  }
}
