/**
 * Which frame a page has, by the path of the page on screen (`useShownPathname`): the salon area's
 * and the share page's own, the brand's header and footer (D-63), or the plain ones. `__root.tsx`
 * picks the frame with these; the 404 and error pages take the look of the frame they're in.
 */
import { useShownPathname } from "./shown-page";

/**
 * Pages with their own frame: the salon management area, with a sidebar (D-20), and share pages,
 * with no site header or footer (D-60).
 */
export const ownFrame = (pathname: string) =>
  pathname === "/employer" || pathname.startsWith("/employer/") || pathname.startsWith("/p/");

/** Help, the terms, the privacy policy and the other pages of writing, in the brand (D-70). */
const DOC_PAGES = new Set([
  "/help",
  "/terms",
  "/privacy",
  "/how-we-verify",
  "/why-we-built-salon-staff",
  "/data-sources",
]);

/**
 * The redesigned public pages (D-63): the brand's header and footer on the bone ground. The rest
 * keep the plain ones until they're redesigned; add each here as it is. The contact form (D-66)
 * takes the same look as the page it opens on.
 */
export const publicFrame = (pathname: string) =>
  pathname === "/" ||
  pathname === "/for-salons" ||
  // The pages of writing (D-70).
  DOC_PAGES.has(pathname) ||
  // Sign-in (D-67).
  pathname === "/sign-in" ||
  pathname === "/jobs" ||
  pathname.startsWith("/jobs/") ||
  // The salon pages (D-64) and their claim pages (D-71).
  pathname === "/salons" ||
  pathname.startsWith("/salons/") ||
  // The pages a link in an email opens (D-71): writing an endorsement, joining a salon's team,
  // confirming a claim.
  pathname.startsWith("/endorse/") ||
  pathname === "/invite" ||
  pathname === "/claim/verify";

/** Whether the page on screen is in the brand's frame. */
export function useBrandFrame(): boolean {
  return publicFrame(useShownPathname());
}
