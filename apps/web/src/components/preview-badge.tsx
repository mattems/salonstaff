import { Badge } from "@salonstaff/ui/components/badge";
import { isPreview, PREVIEW_OFF } from "@/lib/holding-mode";

/**
 * While the holding page is on (D-37), says this browser is seeing the whole site through the
 * preview cookie, with a way out: "Exit" is a full page load to `/?preview=off`, which takes the
 * cookie away and lands on the holding page, as everyone else sees it.
 */
export function PreviewBadge() {
  if (!isPreview()) return null;
  return (
    <Badge variant="outline" className="fixed bottom-2 left-2 z-50 bg-background shadow-sm">
      Preview
      {/* A plain link, not the router's: only a full load reaches the server to clear the cookie. */}
      <a href={`/?preview=${PREVIEW_OFF}`} className="underline underline-offset-2">
        Exit
      </a>
    </Badge>
  );
}
