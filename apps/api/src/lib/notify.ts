import {
  type Contact,
  codeLimits,
  jobAlerts,
  jobRoles,
  notificationSettings,
  pushDevicesOf,
  unreadOnAppIcon,
} from "@salonstaff/db";
import { type Detail, noticeEmail } from "@salonstaff/email";
import {
  BRAND,
  CLAIM_OWNER_DAYS,
  CONTACT_LIMITS,
  encodeId,
  jobPath,
  labelFor,
  type NotificationTopic,
  plainLine,
} from "@salonstaff/shared";
import type { Context } from "hono";
import type { AppEnv } from "../env";
import { pushSenderFromEnv } from "./push";
import { realEmail } from "./views";

/**
 * What sending a notice needs of a request: its settings and its senders, database and after-work
 * (`c.get`). The email handler, which has no request, stands one in (`inbound-email.ts`).
 */
export type NoticeContext = Pick<Context<AppEnv>, "env" | "get">;

export interface Notice {
  subject: string;
  title: string;
  body: string;
  action: string;
  url: string;
  footer?: string;
  /** Where replies go: an account's own address, never one typed into a form. */
  replyTo?: string;
  /**
   * What it's about, when the person may switch it off (D-15). Without one it always goes:
   * sign-in, security, and salons' notices about their salon.
   */
  topic?: NotificationTopic;
  /**
   * The email's own words, where it says more than the push: `title` and `body` in place of the
   * push's, someone's message as `quote`, and `details` (the job, the salon).
   */
  email?: {
    title?: string | undefined;
    body: string;
    quote?: string | undefined;
    details?: Detail[] | undefined;
  };
}

/**
 * Subjects and headings carry names people typed (a salon, a person, a job): one line each, with
 * no web addresses, so a notice can't be made to carry someone's link (`plainLine`).
 */
const tidy = (notice: Notice): Notice => ({
  ...notice,
  subject: plainLine(notice.subject),
  title: plainLine(notice.title),
  ...(notice.email && {
    email: {
      ...notice.email,
      title: notice.email.title && plainLine(notice.email.title),
      details: notice.email.details?.map((d) => ({ ...d, value: plainLine(d.value) })),
    },
  }),
});

/** The email for a notice: its own words where it has them (`Notice.email`). */
const emailOf = (to: string, { email, ...message }: Omit<Notice, "topic">) =>
  noticeEmail({ to, ...message, ...email, title: email?.title || message.title });

/** Which channels someone wants this topic by, in one read. No topic: both, always. */
async function wantedBy(
  c: NoticeContext,
  userId: string,
  topic: NotificationTopic | undefined,
): Promise<{ push: boolean; email: boolean }> {
  if (!topic) return { push: true, email: true };
  const choices = await notificationSettings(await c.get("db")(), userId).get();
  return { push: choices[topic].push, email: choices[topic].email };
}

/** Whether someone wants this topic by this channel. No topic: always. */
async function wanted(
  c: NoticeContext,
  userId: string,
  topic: NotificationTopic | undefined,
  channel: "push" | "email",
): Promise<boolean> {
  return (await wantedBy(c, userId, topic))[channel];
}

/**
 * Tells someone by email and by a push to their phones with the app (D-15), as their notification
 * settings allow. An account with only a mobile number gets a text instead of the email, but only
 * for notices that always go (no topic: its team, a claim): a topic's notices are push only until
 * they add an email, as the app's Settings say (D-24). Runs after the response; a failure is
 * logged and never fails the request.
 */
export function notify(c: NoticeContext, contact: Contact | null, notice: Notice): void {
  if (!contact) {
    logPush(c, { topic: notice.topic, skipped: "no_account" });
    return;
  }
  const { topic, ...message } = tidy(notice);
  const sender = pushSenderFromEnv(c.env, c.get("email"));
  if (!sender) logPush(c, { topic, skipped: "cannot_send" });
  const email = realEmail(contact.email);
  const phone = contact.phoneNumber;
  if (!sender && !email && !phone) return;
  const task = (async () => {
    // Their settings are read once for both the push and the email.
    const wants = await wantedBy(c, contact.userId, topic);
    if (sender && wants.push) {
      await pushTo(c, sender, contact.userId, topic, {
        title: message.title,
        body: notice.body,
        url: notice.url,
      }).catch((error: unknown) => logFailure(c, error));
    } else if (sender) {
      logPush(c, { topic, skipped: "turned_off" });
    }
    if (!wants.email) return;
    if (email) {
      await c
        .get("email")()
        .send(await emailOf(email, message));
    } else if (phone && !topic) {
      // Texts cost money each: one mobile gets only so many notices an hour and a day.
      const allowed = await codeLimits(await c.get("db")()).allow(`sms-notice:${phone}`, {
        perHour: CONTACT_LIMITS.smsNoticesPerHour,
        perDay: CONTACT_LIMITS.smsNoticesPerDay,
      });
      if (!allowed) return;
      await c
        .get("sms")()
        .send({ to: phone, body: `${message.title} ${notice.url}`.slice(0, 320) });
    }
  })().catch((error: unknown) => logFailure(c, error));
  c.get("background")(task);
}

/**
 * A push to each of someone's phones with the app (D-15), when the API can send pushes and they
 * want this topic by push. A phone Apple says is gone is forgotten.
 */
export function push(
  c: NoticeContext,
  userId: string,
  message: { title: string; body: string; url: string },
  topic?: NotificationTopic,
): void {
  const sender = pushSenderFromEnv(c.env, c.get("email"));
  if (!sender) {
    logPush(c, { topic, skipped: "cannot_send" });
    return;
  }
  const task = (async () => {
    if (!(await wantedBy(c, userId, topic)).push) {
      logPush(c, { topic, skipped: "turned_off" });
      return;
    }
    await pushTo(c, sender, userId, topic, message);
  })().catch((error: unknown) => logFailure(c, error));
  c.get("background")(task);
}

/**
 * The push itself, to each of their phones, once it's decided they want it. Every push carries the
 * number for the app's icon, so it's right while the app is closed; the app keeps it right after.
 */
async function pushTo(
  c: NoticeContext,
  sender: NonNullable<ReturnType<typeof pushSenderFromEnv>>,
  userId: string,
  topic: NotificationTopic | undefined,
  message: { title: string; body: string; url: string },
): Promise<void> {
  const body =
    message.body.length > 180 ? `${message.body.slice(0, 179).trimEnd()}…` : message.body;
  const db = await c.get("db")();
  const devices = pushDevicesOf(db);
  const phones = await devices.forUser(userId);
  if (!phones.length) {
    logPush(c, { topic, phones: [] });
    return;
  }
  // Without the count the push still goes, leaving the icon's number as it was.
  const badge = await unreadOnAppIcon(db, userId).catch((error: unknown) => {
    logFailure(c, error);
    return undefined;
  });
  const outcomes: PushOutcome[] = [];
  for (const device of phones) {
    let outcome: PushOutcome["outcome"] = "sent";
    const delivered = await sender
      .send(device, {
        userId,
        title: message.title,
        body,
        url: message.url,
        ...(badge === undefined ? {} : { badge }),
      })
      .catch((error: unknown) => {
        logFailure(c, error);
        outcome = "failed";
        return true;
      });
    if (!delivered) {
      outcome = "forgotten";
      await devices.forget(device.token);
    }
    outcomes.push({ platform: device.platform, sandbox: device.sandbox, outcome });
  }
  logPush(c, { topic, phones: outcomes });
}

/** Pushes sent at once when one job goes to many people. */
const PUSHES_AT_ONCE = 20;

/**
 * Tells job seekers nearby that a job has just gone live (D-48), by push only: those
 * `jobAlerts.forNewJob` finds (open to work, the role is one of theirs, within their travel
 * distance, "New jobs near you" pushes on). Call it once, when a job is first published. The push
 * links to the job's public page, which the app opens as its own job screen. Runs after the
 * response, a few phones at a time; a failure is logged and never fails the request.
 */
export function announceJob(c: NoticeContext, jobId: string): void {
  const topic = "new_jobs" as const;
  const sender = pushSenderFromEnv(c.env, c.get("email"));
  if (!sender) {
    logPush(c, { topic, skipped: "cannot_send" });
    return;
  }
  const task = (async () => {
    const db = await c.get("db")();
    const alert = await jobAlerts(db).forNewJob(jobId);
    if (!alert) return;
    const { job, salon, people } = alert;
    const message = {
      title: plainLine(`New job: ${job.title}`),
      body: `${labelFor(await jobRoles(db).list(), job.role)} at ${plainLine(salon.name)} in ${job.suburb} ${job.state}. Tap to see the job.`,
      url: appUrl(c, jobPath(job)),
    };
    const sends = people.flatMap(({ userId, devices }) =>
      devices.map((device) => ({ userId, device })),
    );
    const devices = pushDevicesOf(db);
    const tally = { sent: 0, failed: 0, forgotten: 0 };
    for (let i = 0; i < sends.length; i += PUSHES_AT_ONCE) {
      await Promise.all(
        sends.slice(i, i + PUSHES_AT_ONCE).map(async ({ userId, device }) => {
          try {
            // No icon number: it's left as it was (counting it would be a read per person).
            if (await sender.send(device, { userId, ...message })) {
              tally.sent++;
            } else {
              tally.forgotten++;
              await devices.forget(device.token);
            }
          } catch (error) {
            tally.failed++;
            logFailure(c, error);
          }
        }),
      );
    }
    console.log(
      JSON.stringify({
        level: "info",
        event: "push_new_job",
        request_id: c.get("requestId"),
        job: encodeId("job", job.id),
        people: people.length,
        ...tally,
      }),
    );
  })().catch((error: unknown) => logFailure(c, error));
  c.get("background")(task);
}

interface PushOutcome {
  platform: string;
  sandbox: boolean;
  /** Apple or Google took it; it threw (logged as `notification_failed`); or the token is gone. */
  outcome: "sent" | "failed" | "forgotten";
}

/**
 * One line per push: the phones it went to and what became of each, or why it didn't go (the API
 * has no key to send with, the person turned this topic's pushes off, or the account is gone).
 * Otherwise a phone that stops getting pushes leaves no trace.
 */
function logPush(
  c: NoticeContext,
  push: {
    topic: NotificationTopic | undefined;
    phones?: PushOutcome[];
    skipped?: "cannot_send" | "turned_off" | "no_account";
  },
) {
  const phones = push.phones ?? [];
  const quiet = !push.skipped && phones.length > 0 && phones.every((p) => p.outcome === "sent");
  const line = JSON.stringify({
    level: quiet || push.skipped === "turned_off" ? "info" : "warn",
    event: "push",
    request_id: c.get("requestId"),
    topic: push.topic ?? null,
    ...(push.skipped ? { skipped: push.skipped } : { phones }),
  });
  if (quiet || push.skipped === "turned_off") console.log(line);
  else console.warn(line);
}

/**
 * An email to an address. With `to.userId`, it's an account's, and goes only if their
 * notification settings allow the notice's topic; without, it's not an account's (a listing's
 * business email).
 */
export function sendEmail(
  c: NoticeContext,
  to: string | { email: string; userId: string },
  notice: Notice,
): void {
  const { topic, ...message } = tidy(notice);
  const address = typeof to === "string" ? to : to.email;
  const task = (async () => {
    if (typeof to !== "string" && !(await wanted(c, to.userId, topic, "email"))) return;
    await c
      .get("email")()
      .send(await emailOf(address, message));
  })().catch((error: unknown) => logFailure(c, error));
  c.get("background")(task);
}

/** A text to a number that may no longer be an account's (the old mobile, after a change). */
export function sendSms(c: NoticeContext, to: string, body: string): void {
  const task = (async () => {
    await c
      .get("sms")()
      .send({ to, body: body.slice(0, 320) });
  })().catch((error: unknown) => logFailure(c, error));
  c.get("background")(task);
}

/** A phone call that reads out `say` (a claim code to a salon's landline, D-22). */
export function placeCall(c: NoticeContext, to: string, say: string): void {
  const task = (async () => {
    await c
      .get("sms")()
      .call({ to, say: say.slice(0, 400) });
  })().catch((error: unknown) => logFailure(c, error));
  c.get("background")(task);
}

function logFailure(c: NoticeContext, error: unknown) {
  console.error(
    JSON.stringify({
      level: "error",
      event: "notification_failed",
      request_id: c.get("requestId"),
      message: error instanceof Error ? error.message : String(error),
    }),
  );
}

/** A link into the website. */
export const appUrl = (c: NoticeContext, path: string) => `${c.env.APP_ORIGIN}${path}`;

/**
 * Asks a salon's owners to answer a claim on it (D-62): someone proved control with a code to the
 * listing's details, or asked for a check, and only an owner's yes adds them.
 */
export function askOwnersAboutClaim(
  c: NoticeContext,
  owners: Contact[],
  salon: { id: string; name: string },
  claimant: string,
) {
  for (const owner of owners) {
    notify(c, owner, {
      subject: `${claimant} asked to be an owner of ${salon.name}`,
      title: `${claimant} wants to manage ${salon.name}`,
      body: `${claimant} asked to manage ${salon.name} on ${BRAND.name} as one of its owners. If they should be, approve it on your team page. If you don't know them, decline. If no owner answers in ${CLAIM_OWNER_DAYS} days, ${BRAND.name} decides.`,
      action: "Answer on your team page",
      url: appUrl(c, `/employer/${encodeId("salon", salon.id)}/team`),
    });
  }
}

/** Tells a claimed salon's other owners that someone else became an owner too (D-11). */
export function tellOwnersAboutClaim(
  c: NoticeContext,
  owners: Contact[],
  salon: { id: string; name: string },
  claimant: string,
) {
  for (const owner of owners) {
    notify(c, owner, {
      subject: `${claimant} is now an owner of ${salon.name}`,
      title: `${salon.name} has a new owner`,
      body: `${claimant} is now one of the owners of ${salon.name} on ${BRAND.name}. If that's wrong, take them off the team and contact support@salonstaff.com.au.`,
      action: "See the team",
      url: appUrl(c, `/employer/${encodeId("salon", salon.id)}/team`),
    });
  }
}
