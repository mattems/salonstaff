import type { VerificationStatus } from '@salonstaff/shared';

/** timeAgo inside a sentence: "Applied just now", "Applied 3d ago". */
export const timeAgoInline = (iso: string) => timeAgo(iso).replace('Just now', 'just now');

export function timeAgo(iso: string, now = Date.now()): string {
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return '';
  const seconds = Math.max(0, Math.round((now - then) / 1000));
  if (seconds < 60) return 'Just now';
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days < 7) return `${days}d ago`;
  const weeks = Math.round(days / 7);
  if (days < 30) return `${weeks}w ago`;
  // Past a month it is a date, with the year once it isn't this one.
  const date = new Date(iso);
  return date.toLocaleDateString('en-AU', {
    day: 'numeric',
    month: 'short',
    ...(date.getFullYear() === new Date(now).getFullYear() ? {} : { year: 'numeric' }),
  });
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/**
 * When a message was sent, for a conversation: "2:41 pm" today, "Tue 2:41 pm" in the last week,
 * then "3 Dec, 2:41 pm", with the year once it isn't this one.
 */
export function messageTime(iso: string, now = Date.now()): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const today = new Date(now);
  const time = `${d.getHours() % 12 || 12}:${String(d.getMinutes()).padStart(2, '0')} ${d.getHours() < 12 ? 'am' : 'pm'}`;
  const startOfDay = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const daysAgo = Math.round((startOfDay(today) - startOfDay(d)) / 86_400_000);
  if (daysAgo <= 0) return time;
  if (daysAgo < 7) return `${WEEKDAYS[d.getDay()]} ${time}`;
  const year = d.getFullYear() === today.getFullYear() ? '' : ` ${d.getFullYear()}`;
  return `${d.getDate()} ${MONTHS[d.getMonth()]}${year}, ${time}`;
}

export function formatDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: 'numeric' });
}

/** Where someone is on the two checks that make them work-ready: their ID, then their right to work. */
export const VERIFICATION_LEVELS = {
  0: { label: 'Not verified yet' },
  1: { label: 'ID verified' },
  2: { label: 'Work-ready' },
} as const;

export const VERIFICATION_STATUS_LABELS: Record<VerificationStatus, string> = {
  not_started: 'Not started',
  pending: 'In review',
  requires_input: 'Action needed',
  verified: 'Verified',
  failed: 'Failed',
  expired: 'Verify again',
};

/**
 * The account's name when it's a person's (Apple and Google give one), not the email or number an
 * account made by code may carry instead.
 */
export function givenName(name: string | null | undefined): string {
  const n = name?.trim() ?? '';
  return /[@\d]/.test(n) ? '' : n;
}

/** "Jane Mary Citizen" → first "Jane", last "Citizen": for initials from a whole name. */
export function splitName(name: string): { firstName: string; lastName: string } {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return { firstName: parts[0] ?? '', lastName: parts.length > 1 ? (parts.at(-1) ?? '') : '' };
}

export function initials(first?: string | null, last?: string | null, fallback = '?') {
  const s = `${first?.[0] ?? ''}${last?.[0] ?? ''}`.toUpperCase();
  return s || fallback.slice(0, 1).toUpperCase();
}

/** `+61412345678` → `0412 345 678` (anything else is returned unchanged). */
export function formatAuMobile(e164: string): string {
  const m = e164.match(/^\+61(4\d{2})(\d{3})(\d{3})$/);
  return m ? `0${m[1]} ${m[2]} ${m[3]}` : e164;
}

/** As `formatAuMobile`, and New Zealand's too: `+64211234567` → `021 123 4567`. */
export function formatMobile(e164: string): string {
  const nz = e164.match(/^\+64(2\d)(\d{3})(\d{3,5})$/);
  return nz ? `0${nz[1]} ${nz[2]} ${nz[3]}` : formatAuMobile(e164);
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** `2021-03` → `Mar 2021` */
export function formatMonth(ym: string | null | undefined): string {
  const m = ym?.match(/^(\d{4})-(\d{2})$/);
  if (!m) return '';
  return `${MONTHS[Number(m[2]) - 1] ?? ''} ${m[1]}`;
}

export function currentMonth(now = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

/** Inclusive month count, e.g. Mar 2021 → Oct 2024 is "3 yrs 8 mos". */
export function formatDuration(start: string, end: string | null, now = new Date()): string {
  const [sy, sm] = start.split('-').map(Number);
  const [ey, em] = (end ?? currentMonth(now)).split('-').map(Number);
  if (!sy || !sm || !ey || !em) return '';
  const total = Math.max(1, (ey - sy) * 12 + (em - sm) + 1);
  const years = Math.floor(total / 12);
  const months = total % 12;
  const parts: string[] = [];
  if (years) parts.push(`${years} ${years === 1 ? 'yr' : 'yrs'}`);
  if (months) parts.push(`${months} ${months === 1 ? 'mo' : 'mos'}`);
  return parts.join(' ');
}

/** `Mar 2021 – Present · 3 yrs 8 mos` */
export function formatPeriod(start: string, end: string | null): string {
  const range = `${formatMonth(start)} – ${end ? formatMonth(end) : 'Present'}`;
  const duration = formatDuration(start, end);
  return duration ? `${range} · ${duration}` : range;
}
