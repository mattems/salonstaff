/**
 * Site-wide switches (D-29) and prices (D-65): anyone may read them (the website, the app, the
 * API's own checks); only the back office changes them (`backOffice(db).settings.set`).
 */
import {
  ID_CHECK_METHODS,
  SITE_SETTING_DEFAULTS,
  SITE_SETTING_KEYS,
  type SiteSettings,
} from "@salonstaff/shared";
import type { Executor } from "./audit";
import { siteSettings as table } from "./schema";

/** Every setting, with the default for any nobody has set. */
export async function readSiteSettings(db: Executor): Promise<SiteSettings> {
  const rows = await db.select().from(table);
  const settings: SiteSettings = { ...SITE_SETTING_DEFAULTS };
  for (const row of rows) {
    const key = SITE_SETTING_KEYS.find((k) => k === row.key);
    // Switches are booleans, prices numbers and the ID check's method one of its names: a stored
    // value of another type, or a method we don't know, is ignored.
    if (
      key &&
      typeof row.value === typeof SITE_SETTING_DEFAULTS[key] &&
      (key !== "idCheckMethod" || (ID_CHECK_METHODS as readonly unknown[]).includes(row.value))
    ) {
      Object.assign(settings, { [key]: row.value });
    }
  }
  return settings;
}

export function siteSettings(db: Executor) {
  return { get: () => readSiteSettings(db) };
}
