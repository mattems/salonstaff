import {
  APPLICATION_STATUSES,
  AU_STATES,
  EMPLOYMENT_TYPES,
  labelFor,
  RIGHT_TO_WORK,
} from "@salonstaff/shared";

// Job roles are kept in the database (D-72): their labels come with the list the site loaded.
export { roleLabel } from "./job-roles";
export const stateLabel = (value: string) => labelFor(AU_STATES, value);
export const employmentLabel = (value: string) => labelFor(EMPLOYMENT_TYPES, value);
export const rightToWorkLabel = (value: string) => labelFor(RIGHT_TO_WORK, value);
export const applicationStatusLabel = (value: string) => labelFor(APPLICATION_STATUSES, value);

const DATE = new Intl.DateTimeFormat("en-AU", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "Australia/Sydney",
});

export const formatDate = (value: string | null | undefined) =>
  value ? DATE.format(new Date(value)) : "";

export const dollars = (cents: number) =>
  `$${(cents / 100).toLocaleString("en-AU", { maximumFractionDigits: 2 })}`;

/** "3 days ago", from an ISO date. */
export function ago(value: string | null | undefined): string {
  if (!value) return "";
  const days = Math.floor((Date.now() - new Date(value).getTime()) / 86_400_000);
  if (days <= 0) return "today";
  if (days === 1) return "yesterday";
  if (days < 30) return `${days} days ago`;
  return formatDate(value);
}

const SHORT_DATE = new Intl.DateTimeFormat("en-AU", {
  day: "numeric",
  month: "short",
  timeZone: "Australia/Sydney",
});

/**
 * "3h ago", "2d ago", "1w ago", then "12 Nov" (with the year once it isn't this one): how long ago
 * a job was posted on a job card, as the app's cards say it.
 */
export function shortAgo(value: string | null | undefined, now = Date.now()): string {
  if (!value) return "";
  const then = new Date(value).getTime();
  if (Number.isNaN(then)) return "";
  const hours = Math.max(0, Math.floor((now - then) / 3_600_000));
  if (hours < 1) return "Just now";
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  if (days < 30) return `${Math.floor(days / 7)}w ago`;
  const sameYear = new Date(then).getFullYear() === new Date(now).getFullYear();
  return sameYear ? SHORT_DATE.format(then) : formatDate(value);
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "2022-03" → "Mar 2022"; null → "Present". */
export function formatMonth(month: string | null): string {
  if (!month) return "Present";
  const [year, number] = month.split("-").map(Number);
  return `${MONTHS[(number ?? 1) - 1]} ${year}`;
}

/** "Jane Citizen" → "JC". */
export const initials = (name: string) =>
  name
    .split(/\s+/)
    .map((part) => part[0] ?? "")
    .join("")
    .slice(0, 2)
    .toUpperCase();
