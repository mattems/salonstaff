import type { MessageAboutApplication } from "@salonstaff/db";
import type { Detail } from "@salonstaff/email";
import {
  APPLICATION_STATUSES,
  type AuState,
  BRAND,
  dayIn,
  jobPath,
  labelFor,
} from "@salonstaff/shared";
import type { Notice } from "./notify";

/** "A", "A and B", "A, B and C", "A, B, C and 2 more". */
function listOf(items: string[]): string {
  const shown = items.length > 3 ? [...items.slice(0, 3), `${items.length - 3} more`] : items;
  return shown.length > 1
    ? `${shown.slice(0, -1).join(", ")} and ${shown.at(-1)}`
    : (shown[0] ?? "");
}

/**
 * The notice telling a job seeker a salon wrote to them (D-19): who wrote, from which salon and
 * where, and which job it's about. That's the application the message names; else, when they've
 * applied to the salon for one job, that one; else every job they applied for, or none when the
 * salon found their profile. The push is short (who, and the message); the email says the rest.
 */
export function salonMessageNotice(input: {
  salon: { name: string; suburb: string; state: AuState };
  /** The first name of who on the team wrote it, if their account has one. */
  sender: string | null;
  message: string;
  /** The application the message names. */
  applicationId: string | null;
  /** Their applications to the salon, newest first. */
  applications: MessageAboutApplication[];
  /** The conversation on the website (the app opens it too). */
  url: string;
  /** A path on the website, as a full address. */
  site: (path: string) => string;
}): Notice {
  const { salon, applications } = input;
  const named = applications.find((a) => a.id === input.applicationId);
  const about = named ?? (applications.length === 1 ? applications[0] : undefined);
  const who = input.sender ? `${input.sender} from ${salon.name}` : salon.name;
  const salonPlace = `${salon.suburb} ${salon.state}`;

  const details: Detail[] = [{ label: "Salon", value: `${salon.name}, ${salonPlace}` }];
  let body: string;
  if (about) {
    const job = about.job;
    const jobPlace = `${job.suburb} ${job.state}`;
    body = named
      ? `It's about your application for ${job.title}.`
      : `You applied to ${salon.name} for ${job.title}.`;
    details.push({
      label: "Job",
      value: job.title,
      url: job.hasPage ? input.site(jobPath(job)) : undefined,
    });
    if (jobPlace !== salonPlace) details.push({ label: "Where", value: jobPlace });
    details.push(
      { label: "You applied", value: dayIn(job.state, about.createdAt) },
      { label: "Your application", value: labelFor(APPLICATION_STATUSES, about.status) },
    );
  } else if (applications.length) {
    body = `You've applied to ${salon.name} for ${listOf(applications.map((a) => a.job.title))}.`;
    details.push({
      label: "Your applications",
      value: applications
        .map((a) => `${a.job.title} (${labelFor(APPLICATION_STATUSES, a.status)})`)
        .join(", "),
    });
  } else {
    body = `${salon.name} found your profile on ${BRAND.name}.`;
  }

  return {
    topic: "messages",
    subject: about
      ? `${salon.name} sent you a message about ${about.job.title}`
      : `${salon.name} sent you a message`,
    title: who,
    body: input.message,
    action: "Reply",
    url: input.url,
    footer: `Reply in the ${BRAND.name} app, or on the website. Replying to this email won't reach ${salon.name}. To stop them contacting you, hide your profile from them in your inbox.`,
    email: { title: `${who} sent you a message`, body, quote: input.message, details },
  };
}
