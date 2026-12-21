/**
 * Site-wide switches (D-29), such as whether the optional ID check is offered, and how (D-80), and whether
 * job listings are free (D-32), and the prices (D-65). Owners change them in the admin portal's
 * Settings; every change is audited.
 */
import { createRoute, z } from "@hono/zod-openapi";
import {
  confirmationTargets,
  ID_CHECK_METHODS,
  PRICING,
  type SiteSettings,
} from "@salonstaff/shared";
import { Confirmation, requireConfirmation } from "../lib/staff-confirmation";
import { requireStaff } from "../lib/staff-context";
import { admin, body, errors, ok } from "./admin";

const SETTINGS = "/admin/v1/settings";

/** A price in Australian cents, GST included. */
const price = z
  .number()
  .int()
  .min(PRICING.minCents, `At least $${PRICING.minCents / 100}`)
  .max(PRICING.maxCents, `At most $${(PRICING.maxCents / 100).toLocaleString("en-AU")}`);

const Settings = z
  .object({
    id_check: z.boolean().openapi({
      description:
        "The optional ID check (D-29). Off: the website and app don't offer it, and the privacy policy leaves it out.",
    }),
    id_check_method: z.enum(ID_CHECK_METHODS).openapi({
      description:
        "How the ID check is done while it's on (D-80): `manual`, a photo of their ID and a selfie holding it, checked by staff in Checks; or `vericheck`, Vericheck's capture screens (D-25). The app picks this up when it loads the account; apps from before D-80 only know Vericheck.",
    }),
    free_listings: z.boolean().openapi({
      description:
        "Every salon publishes jobs free (D-32). Off: a job needs a listing credit, or a free period staff gave the salon.",
    }),
    listing_price_cents: price.openapi({
      description: `A job listing, live for ${PRICING.listingDurationDays} days, in Australian cents with GST included (D-65). Checkouts started after a change use the new price.`,
    }),
    featured_price_cents: price.openapi({
      description:
        "Featuring a live job for the rest of its listing, in Australian cents with GST included (D-65).",
    }),
  })
  .openapi("AdminSettings");

const settingsJson = (s: SiteSettings) => ({
  id_check: s.idCheck,
  id_check_method: s.idCheckMethod,
  free_listings: s.freeListings,
  listing_price_cents: s.listingPriceCents,
  featured_price_cents: s.featuredPriceCents,
});

admin.openapi(
  createRoute({
    method: "get",
    path: SETTINGS,
    summary: "Site settings",
    description: "The site-wide switches, with their defaults where nobody has set them.",
    tags: ["Admin"],
    responses: { 200: ok(Settings, "The settings"), ...errors },
  }),
  async (c) => {
    const { data } = await requireStaff(c, "settings:manage");
    return c.json(settingsJson(await data.settings.get()), 200);
  },
);

admin.openapi(
  createRoute({
    method: "patch",
    path: SETTINGS,
    summary: "Change site settings",
    description:
      "Changes the settings given and leaves the rest. Audited as `settings.changed`, with before and after. Takes effect straight away on the website and for checkouts started after it, and in the app the next time it loads the account. Confirmed with a passkey (action `settings.change`, target `confirmationTargets.settings`: the settings given and their new values).",
    tags: ["Admin"],
    request: { body: body(Settings.partial().extend({ confirmation: Confirmation })) },
    responses: { 200: ok(Settings, "The settings, after"), ...errors },
  }),
  async (c) => {
    const ctx = await requireStaff(c, "settings:manage");
    const { data, staff } = ctx;
    const {
      id_check,
      id_check_method,
      free_listings,
      listing_price_cents,
      featured_price_cents,
      confirmation,
    } = c.req.valid("json");
    const actor = await requireConfirmation(
      c,
      ctx,
      "settings.change",
      confirmationTargets.settings({
        id_check,
        id_check_method,
        free_listings,
        listing_price_cents,
        featured_price_cents,
      }),
      confirmation,
    );
    const changes: Partial<SiteSettings> = {
      ...(id_check === undefined ? {} : { idCheck: id_check }),
      ...(id_check_method === undefined ? {} : { idCheckMethod: id_check_method }),
      ...(free_listings === undefined ? {} : { freeListings: free_listings }),
      ...(listing_price_cents === undefined ? {} : { listingPriceCents: listing_price_cents }),
      ...(featured_price_cents === undefined ? {} : { featuredPriceCents: featured_price_cents }),
    };
    if (c.get("dryRun")) {
      return c.json(settingsJson({ ...(await data.settings.get()), ...changes }), 200);
    }
    return c.json(settingsJson(await data.settings.set(changes, staff.id, actor)), 200);
  },
);
