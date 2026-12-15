import { describe, expect, it } from "vitest";
import { APP_LINK_PATHS, appleAppSiteAssociation, assetLinks, PLAY_STORE_URL } from "./app-links";
import { jobPath } from "./urls";

/** Whether an AASA path pattern (`*`: any characters) matches a path, as iOS reads it. */
const matches = (pattern: string, path: string) =>
  new RegExp(
    `^${pattern
      .split("*")
      .map((part) => part.replace(/[.+?^${}()|[\]\\]/g, "\\$&"))
      .join(".*")}$`,
  ).test(path);
const opensInApp = (path: string) => APP_LINK_PATHS.some((link) => matches(link.path, path));

describe("app links (D-67)", () => {
  it.each([
    ["/inbox", true],
    ["/applications", true],
    ["/applications/app_01k6q2x8h4f7tbn3m9vz5cdr0e", true],
    ["/account/endorsements", true],
    ["/employer/messages", true],
    ["/employer/sln_01k6q2x8h4f7tbn3m9vz5cdr0e/jobs/job_01k6q2x8h4f7tbn3m9vz5cdr0e", true],
    [jobPath({ state: "NSW", suburbSlug: "surry-hills", slug: "senior-stylist" }), true],
    [jobPath({ state: "WA", suburbSlug: "perth", slug: "barber" }), true],
    // Done on the website: sign-in, the ID check's return, listings, salons' pages, billing.
    ["/sign-in", false],
    ["/account/verify", false],
    ["/account", false],
    ["/jobs", false],
    ["/jobs/new-south-wales", false],
    ["/jobs/senior-stylist/new-south-wales/surry-hills", false],
    ["/salons/new-south-wales/surry-hills/studio", false],
    ["/employer/sln_01k6q2x8h4f7tbn3m9vz5cdr0e/billing", false],
    ["/claim/verify", false],
    ["/p/k7x2m9qd4h", false],
  ])("%s opens in the app: %s", (path, expected) => {
    expect(opensInApp(path)).toBe(expected);
  });

  it("names the iOS app and asks a salon conversation's query", () => {
    const { details } = appleAppSiteAssociation().applinks;
    expect(details[0]?.appIDs).toEqual(["N2TR84P2TD.au.com.salonstaff.app"]);
    expect(details[0]?.components).toContainEqual({
      "/": "/employer/messages",
      "?": { salon: "sln_*", with: "usr_*" },
    });
  });

  it("claims nothing on Android without the signing keys' fingerprints", () => {
    expect(assetLinks()).toEqual([]);
    expect(PLAY_STORE_URL).toBe(
      "https://play.google.com/store/apps/details?id=au.com.salonstaff.app",
    );
  });
});
