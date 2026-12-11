import type { ApplicationStatus } from '@salonstaff/shared';

import type { Tone } from '@/components/pill';

/** The pill colour for each application status, the same everywhere it shows. */
export const STATUS_TONES: Record<ApplicationStatus, Tone> = {
  submitted: 'neutral',
  viewed: 'info',
  shortlisted: 'brand',
  interview: 'warning',
  hired: 'success',
  declined: 'neutral',
  withdrawn: 'neutral',
};

/** What each status means for the person who applied, and what happens next. */
export const STATUS_NOTES: Record<ApplicationStatus, string> = {
  submitted: 'Your application is with the salon. They haven’t opened it yet.',
  viewed: 'The salon has opened your application. They’ll message you if they want to take it further.',
  shortlisted:
    'You’re on the salon’s shortlist. They may message you next, or invite you to an interview or trial.',
  interview: 'The salon wants to meet you. Check your messages for the details.',
  hired: 'The salon has marked you as hired. Congratulations!',
  declined: 'The salon isn’t taking this application further.',
  withdrawn: 'You withdrew this application. The salon no longer sees it.',
};
