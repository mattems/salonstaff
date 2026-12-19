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

  it("names the Android app with its signing, Deep links and upload keys", () => {
    const [link] = assetLinks();
    expect(link?.relation).toEqual(["delegate_permission/common.handle_all_urls"]);
    expect(link?.target.package_name).toBe("au.com.salonstaff.app");
    expect(link?.target.sha256_cert_fingerprints).toEqual(
      expect.arrayContaining([
        "F8:65:F2:2A:06:61:C3:C2:8D:1A:38:54:22:3A:E1:CB:E2:B9:7B:DD:9C:ED:A3:2E:DD:74:DA:B7:01:85:7A:87",
        "7A:4B:B8:9A:C6:20:BE:9A:18:44:0E:5D:9B:65:53:F1:94:09:F2:F6:BA:D5:67:C2:A3:9A:9F:20:3D:5A:EA:3B",
        "F3:3E:67:E2:D2:A0:69:37:FA:F5:7A:2F:E2:33:C4:1C:90:D2:6F:66:B1:AA:AB:97:6F:E8:DB:12:AB:71:7B:0C",
      ]),
    );
    for (const fingerprint of link?.target.sha256_cert_fingerprints ?? []) {
      expect(fingerprint).toMatch(/^([0-9A-F]{2}:){31}[0-9A-F]{2}$/);
    }
    expect(PLAY_STORE_URL).toBe(
      "https://play.google.com/store/apps/details?id=au.com.salonstaff.app",
    );
  });
});
