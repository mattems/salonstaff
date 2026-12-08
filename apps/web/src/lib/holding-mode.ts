/**
 * While the website shows its holding page (D-37), the pages that stay open (`openWhileHolding`)
 * must not lead into the rest of the site. The server only sees full page loads: once a page is
 * open, the router moves between pages in the browser, and their data comes from /api/*, which
 * stays open for the app. So an open page renders on its own (no header or footer), and any move to
 * a page that isn't open becomes a full page load, which the server sends to the holding page.
 *
 * The server decides (src/lib/holding.ts) and marks the page's <html>; the browser reads the mark.
 * Runs on both sides.
 */
import { serverHooks } from "./server-context";

/** `?preview=off` on any page leaves the preview (src/lib/holding.ts). */
export const PREVIEW_OFF = "off";

const MARK = "data-holding";
const PREVIEW_MARK = "data-preview";

export function isHolding(): boolean {
  if (typeof document !== "undefined") return document.documentElement.hasAttribute(MARK);
  return serverHooks()?.current()?.holding === true;
}

/** The whole site, shown through the holding page by the preview cookie: it says so, with an exit. */
export function isPreview(): boolean {
  if (typeof document !== "undefined") return document.documentElement.hasAttribute(PREVIEW_MARK);
  return serverHooks()?.current()?.preview === true;
}

/** Spread on <html>: the marks the browser reads. */
export const holdingMark = (): Record<string, string> => ({
  ...(isHolding() ? { [MARK]: "" } : {}),
  ...(isPreview() ? { [PREVIEW_MARK]: "" } : {}),
});
