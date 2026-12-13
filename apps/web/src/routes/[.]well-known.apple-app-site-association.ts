import { appleAppSiteAssociation } from "@salonstaff/shared";
import { createFileRoute } from "@tanstack/react-router";

/**
 * The website links the iOS app opens itself when it's on the phone (D-67). Apple's CDN reads it
 * from here (no redirect allowed); it stays open while the holding page is on (D-37).
 */
export const Route = createFileRoute("/.well-known/apple-app-site-association")({
  server: {
    handlers: {
      GET: () =>
        Response.json(appleAppSiteAssociation(), {
          headers: { "Cache-Control": "public, max-age=3600" },
        }),
    },
  },
});
