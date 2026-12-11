import type { NativeIntent } from 'expo-router';

import { jobScreenOf } from '@/lib/push-notifications';

/**
 * The identity provider redirects to `salonstaff://verify-complete`. While the in-app
 * auth session is open it captures that URL itself (and the verification centre
 * re-fetches), so don't also push a route. On a cold start, land on the verification centre.
 * Every other link from outside the app opens its screen, except the two below; a job's page on
 * the website (`/jobs/<state>/<suburb>/<slug>`) opens the job's screen, as a job card does.
 */
export const redirectSystemPath: NonNullable<NativeIntent['redirectSystemPath']> = ({
  path,
  initial,
}) => {
  try {
    if (path.includes('verify-complete')) return initial ? '/verification' : null;
    // The admin portal's Log in as (development builds): the auth provider takes the token. No screen.
    if (path.includes('dev-sign-in')) return initial ? '/' : null;
    // A link from outside can't open a screen that acts on what the link says: the apply screen
    // shows the job title it's given, and the code screen signs in to the address it's given.
    if (/^(?:[a-z][a-z0-9+.-]*:\/\/)?\/*(?:apply|verify-code)(?:[/?#]|$)/i.test(path)) return '/';
    // Without the scheme and the website's host: "/jobs/nsw/surry-hills/senior-colourist".
    const pathname = path.replace(/^[a-z][a-z0-9+.-]*:\/\/(?:[^/?#]*\.[^/?#]*)?/i, '').split(/[?#]/)[0];
    const job = jobScreenOf(pathname ?? '');
    if (job) return `/jobs/${job.params.id}?path=${encodeURIComponent(job.params.path)}`;
    return path;
  } catch {
    return path;
  }
};
