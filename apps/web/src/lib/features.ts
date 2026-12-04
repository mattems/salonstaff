/**
 * The site-wide switches staff set in the admin portal (D-29), as the signed-in person's `/v1/me`
 * carries them. Signed out there's no account to read them from, so these are only the defaults;
 * public pages that depend on one (the privacy policy, pricing) load `GET /v1/site/features`
 * themselves.
 */
import { SITE_SETTING_DEFAULTS, type SiteSettings } from "@salonstaff/shared";
import { useRouteContext } from "@tanstack/react-router";

export function useFeatures(): SiteSettings {
  const { me } = useRouteContext({ from: "__root__" });
  return me?.features ?? SITE_SETTING_DEFAULTS;
}

/** Whether a profile shows the ID check's row: when it's offered, or the person has one anyway. */
export const showsIdCheck = (features: SiteSettings, identity: string) =>
  features.idCheck || identity !== "not_started";
