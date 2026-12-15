import { APP_LINK_HOST } from '@salonstaff/shared';
import type { NativeIntent } from 'expo-router';

import { SITE_URL } from '@/lib/config';
import { jobScreenOf } from '@/lib/push-notifications';

/** The website's hosts: its domain, and locally the dev server's. */
const SITE_HOSTS = new Set(
  [APP_LINK_HOST, SITE_URL.match(/^https?:\/\/([^/?#]+)/i)?.[1]].map((h) => h?.toLowerCase()),
);

/** A link to a page on the website, as iOS and Android hand the app one (D-67). */
const isSiteLink = (path: string) =>
  SITE_HOSTS.has(path.match(/^https?:\/\/([^/?#]+)/i)?.[1]?.toLowerCase());

/**
 * The identity provider redirects to `salonstaff://verify-complete`. While the in-app
 * auth session is open it captures that URL itself (and the verification centre
 * re-fetches), so don't also push a route. On a cold start, land on the verification centre.
 * A link to the website (an email's Reply, a shared job: D-67) goes to `/open`, which sends it on
 * to its screen once it knows who's signed in. Every other link from outside the app opens its
 * screen, except the two below; a job's page on the website (`/jobs/<state>/<suburb>/<slug>`)
 * opens the job's screen, as a job card does.
 */
export const redirectSystemPath: NonNullable<NativeIntent['redirectSystemPath']> = ({
  path,
  initial,
}) => {
  try {
    if (isSiteLink(path)) return `/open?url=${encodeURIComponent(path)}`;
    if (path.includes('verify-complete')) return initial ? '/verification' : null;
    // The admin portal's Log in as (development builds): the auth provider takes the token. No screen.
    if (path.includes('dev-sign-in')) return initial ? '/' : null;
    // A link from outside can't open a screen that acts on what the link says: the apply screen
    // shows the job title it's given, and the code screen signs in to the address it's given.
    if (/^(?:[a-z][a-z0-9+.-]*:\/\/)?\/*(?:apply|verify-code)(?:[/?#]|$)/i.test(path)) return '/';
    // Without the scheme and the website's host: "/jobs/new-south-wales/surry-hills/senior-colourist".
    const pathname = path.replace(/^[a-z][a-z0-9+.-]*:\/\/(?:[^/?#]*\.[^/?#]*)?/i, '').split(/[?#]/)[0];
    const job = jobScreenOf(pathname ?? '');
    if (job) return `/jobs/${job.params.id}?path=${encodeURIComponent(job.params.path)}`;
    return path;
  } catch {
    return path;
  }
};
