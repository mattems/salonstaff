import { BRAND, type JobRoleInfo, labelFor } from '@salonstaff/shared';
import { Share } from 'react-native';

import type { MyProfile } from '@/lib/api';
import { siteUrl } from '@/lib/config';

/** Their share page on the website, when their profile is public; else null. */
export function shareUrlOf(full: MyProfile): string | null {
  return full.settings.sharePath ? siteUrl(full.settings.sharePath) : null;
}

/** "Hairdresser / Stylist" → "a hairdresser or stylist"; "Apprentice Hairdresser" → "an apprentice hairdresser". */
export function roleInWords(label: string): string {
  const words = label.toLowerCase().replace(/\s*\/\s*/g, ' or ').replace(/\s*&\s*/g, ' and ');
  return `${/^[aeiou]/.test(words) ? 'an' : 'a'} ${words}`;
}

/**
 * Opens the phone's share sheet with their share link and a line about them. `roles` is the
 * account's `jobRoles`, for the name of their first role.
 */
export function shareProfile(full: MyProfile, url: string, roles: readonly JobRoleInfo[]) {
  const p = full.profile;
  const shown = url.replace(/^https?:\/\//, '');
  const role = p.roles[0] ? roleInWords(labelFor(roles, p.roles[0])) : null;
  const message = `I’m looking for my next role${role ? ` as ${role}` : ''} around ${p.suburb}. See my work and endorsements on ${BRAND.name}: ${shown}`;
  return Share.share({ message, url, title: `${BRAND.name} profile` });
}
