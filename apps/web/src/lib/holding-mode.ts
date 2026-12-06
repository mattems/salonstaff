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

const MARK = "data-holding";

export function isHolding(): boolean {
  if (typeof document !== "undefined") return document.documentElement.hasAttribute(MARK);
  return serverHooks()?.current()?.holding === true;
}

/** Spread on <html>: the mark the browser reads. */
export const holdingMark = (): Record<string, string> => (isHolding() ? { [MARK]: "" } : {});
