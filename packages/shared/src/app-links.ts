/**
 * The app in the stores, and the website links it opens itself when it's on the phone (D-67):
 * iOS universal links (`/.well-known/apple-app-site-association`) and Android app links
 * (`/.well-known/assetlinks.json`). Emails and pushes link to the website; a phone with the app
 * opens those links in it, anything else in the browser. The app turns each into its screen
 * (`destinationOfUrl`, apps/mobile/src/lib/push-notifications.ts), and its Android intent filters
 * (apps/mobile/app.json) list the same paths: change all three together.
 */
import { BRAND } from "./brand";
import { AU_STATES } from "./constants";
import { stateSlug } from "./urls";

/** The App Store's number for the app: App Store Connect → the app → App Information → Apple ID. */
const APP_STORE_ID = "6843852861";

export const APP = {
  /** The Apple team and bundle ID that sign the iOS app (apps/mobile/app.json). */
  appleAppId: "N2TR84P2TD.au.com.salonstaff.app",
  androidPackage: "au.com.salonstaff.app",
  /**
   * The SHA-256 fingerprints (`AB:CD:…`) of the keys the Android app is signed with: Play
   * Console → Test and release → App integrity → App signing, the app signing key's (and the
   * upload key's, to try `--apk` builds). Android opens links in the app only once it has checked
   * them against these; with none, they open in the browser.
   */
  androidCertFingerprints: [
    // App signing key (App integrity → App signing): Play signs installs from the store with it.
    "F8:65:F2:2A:06:61:C3:C2:8D:1A:38:54:22:3A:E1:CB:E2:B9:7B:DD:9C:ED:A3:2E:DD:74:DA:B7:01:85:7A:87",
    // The one Play Console's Deep links page asks for (2026-12-19). Not the app signing key; most
    // likely Internal app sharing's. Keep it, or the Deep links page keeps warning.
    "7A:4B:B8:9A:C6:20:BE:9A:18:44:0E:5D:9B:65:53:F1:94:09:F2:F6:BA:D5:67:C2:A3:9A:9F:20:3D:5A:EA:3B",
    // Upload key (`--apk` builds installed by hand); the bundles in apps/mobile/build are signed with it.
    "F3:3E:67:E2:D2:A0:69:37:FA:F5:7A:2F:E2:33:C4:1C:90:D2:6F:66:B1:AA:AB:97:6F:E8:DB:12:AB:71:7B:0C",
  ] as string[],
} as const;

export const APP_STORE_URL = `https://apps.apple.com/au/app/id${APP_STORE_ID}`;
export const PLAY_STORE_URL = `https://play.google.com/store/apps/details?id=${APP.androidPackage}`;

/** A website link the app opens: its path (`*` for any characters) and the query it must have. */
export interface AppLinkPath {
  path: string;
  /** iOS checks these; Android can't, so the app copes without them. */
  query?: Record<string, string>;
}

/**
 * The website pages the app has a screen for. Not sign-in, claims, invites, billing or the ID
 * check's return page (`/account/verify`): those are done on the website.
 */
export const APP_LINK_PATHS: AppLinkPath[] = [
  // A job seeker's conversations (D-19), applications and endorsements.
  { path: "/inbox" },
  { path: "/applications" },
  { path: "/applications/app_*" },
  { path: "/account/endorsements" },
  // A salon's conversation with someone, and one of its jobs (D-61).
  { path: "/employer/messages", query: { salon: "sln_*", with: "usr_*" } },
  { path: "/employer/sln_*/jobs/job_*" },
  // A job's ad, /jobs/<state>/<suburb>/<slug>: not the /jobs/<role>/… listings.
  ...AU_STATES.map((s) => ({ path: `/jobs/${stateSlug(s.value)}/*/*` })),
];

/** `/.well-known/apple-app-site-association`: what iOS reads before opening links in the app. */
export function appleAppSiteAssociation() {
  return {
    applinks: {
      details: [
        {
          appIDs: [APP.appleAppId],
          components: APP_LINK_PATHS.map(({ path, query }) => ({
            "/": path,
            ...(query ? { "?": query } : {}),
          })),
        },
      ],
    },
  };
}

/** `/.well-known/assetlinks.json`: what Android checks before opening links in the app. */
export function assetLinks() {
  if (!APP.androidCertFingerprints.length) return [];
  return [
    {
      relation: ["delegate_permission/common.handle_all_urls"],
      target: {
        namespace: "android_app",
        package_name: APP.androidPackage,
        sha256_cert_fingerprints: APP.androidCertFingerprints,
      },
    },
  ];
}

/** The host the app's links are on (not www, which redirects: links don't survive a redirect). */
export const APP_LINK_HOST = BRAND.domain;
