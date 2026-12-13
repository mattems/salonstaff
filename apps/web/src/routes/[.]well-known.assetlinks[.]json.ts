import { assetLinks } from "@salonstaff/shared";
import { createFileRoute } from "@tanstack/react-router";

/**
 * Tells Android the app may open this website's links (D-67), once it lists the app's signing
 * keys (`APP.androidCertFingerprints`). Stays open while the holding page is on (D-37).
 */
export const Route = createFileRoute("/.well-known/assetlinks.json")({
  server: {
    handlers: {
      GET: () =>
        Response.json(assetLinks(), {
          headers: { "Cache-Control": "public, max-age=3600" },
        }),
    },
  },
});
