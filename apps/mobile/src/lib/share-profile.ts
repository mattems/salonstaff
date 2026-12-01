import { BRAND, JOB_ROLES, labelFor } from '@salonstaff/shared';
import { Share } from 'react-native';

import type { MyProfile } from '@/lib/api';
import { siteUrl } from '@/lib/config';

/** Their share page on the website, when their profile is public; else null. */
export function shareUrlOf(full: MyProfile): string | null {
  return full.settings.sharePath ? siteUrl(full.settings.sharePath) : null;
}

/** Opens the phone's share sheet with their share link and a line about them. */
export function shareProfile(full: MyProfile, url: string) {
  const p = full.profile;
  const shown = url.replace(/^https?:\/\//, '');
  const role = p.roles[0] ? labelFor(JOB_ROLES, p.roles[0]).toLowerCase() : null;
  const message = `I'm looking for my next role${role ? ` as a ${role}` : ''} around ${p.suburb}. See my work and endorsements on ${BRAND.name}: ${shown}`;
  return Share.share({ message, url, title: `${BRAND.name} profile` });
}
