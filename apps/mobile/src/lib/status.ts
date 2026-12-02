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
