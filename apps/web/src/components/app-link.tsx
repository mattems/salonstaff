import { useRouter } from "@tanstack/react-router";
import { type ComponentProps, type MouseEvent, useRef } from "react";

/** How long the pointer rests on a `preload` link before its page is loaded. */
const PRELOAD_DELAY_MS = 100;

/**
 * A link to a ready-made address on this site (a job's or salon's `path` from the API, or a
 * path with a query), navigated in the app rather than reloading the page.
 *
 * With `preload`, the page's data is loaded when the pointer rests on the link (or it's focused
 * or touched), so it opens at once. Only for browsing public jobs and salons: nothing is
 * preloaded elsewhere (see `router.tsx`).
 */
export function AppLink({
  href,
  onClick,
  preload = false,
  ...props
}: ComponentProps<"a"> & { href: string; preload?: boolean }) {
  const router = useRouter();
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  function handle(event: MouseEvent<HTMLAnchorElement>) {
    onClick?.(event);
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey ||
      props.target
    ) {
      return;
    }
    event.preventDefault();
    void router.navigate({ href });
  }

  const load = () => {
    clearTimeout(timer.current);
    // Resolved like `navigate({ href })` (router-core's buildLocation reads `href`); only the
    // type asks for `to`. A failed preload just means the page loads on click.
    router
      .preloadRoute({ href } as unknown as Parameters<typeof router.preloadRoute>[0])
      .catch(() => {});
  };
  const intent = preload
    ? {
        onMouseEnter: () => {
          clearTimeout(timer.current);
          timer.current = setTimeout(load, PRELOAD_DELAY_MS);
        },
        onMouseLeave: () => clearTimeout(timer.current),
        onFocus: load,
        onTouchStart: load,
      }
    : {};

  return <a href={href} onClick={handle} {...intent} {...props} />;
}
