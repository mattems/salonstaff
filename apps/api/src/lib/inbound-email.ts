/**
 * Email to our domain that Cloudflare Email Routing hands to the Worker (docs/runbooks/my-vevo-email.md).
 * The only mail we take is a visa holder's work rights, sent from Home Affairs' VEVO to their own
 * My VEVO address (D-08): it is filed in the private bucket for staff, and everything else is
 * turned away. Nothing in an email is trusted until Cloudflare's checks say Home Affairs sent it.
 * If everything in its PDF passes it approves itself, and staff double-check it (D-78).
 */
import { checks, type Db } from "@salonstaff/db";
import type { EmailSender } from "@salonstaff/email";
import {
  homeAffairsEmail,
  myVevoTokenOf,
  randomBase62,
  type VevoDetails,
  vevoDetailsOf,
} from "@salonstaff/shared";
import PostalMime, { type Email } from "postal-mime";
import type { Env, Variables } from "../env";
import { emailSenderFromEnv } from "./auth-config";
import { checkDecidedNotice } from "./check-notices";
import { type NoticeContext, notify } from "./notify";
import { pdfTextLines } from "./pdf-text";
import { smsSenderFromEnv } from "./sms";

/** The largest email we take. A VEVO email is a page or two. */
export const MAX_EMAIL_BYTES = 10 * 1024 * 1024;

/** What the handler uses of Cloudflare's `ForwardableEmailMessage`. */
export interface InboundEmail {
  /** The envelope's recipient: the address it was sent to. */
  readonly to: string;
  readonly rawSize: number;
  readonly raw: ReadableStream<Uint8Array>;
  setReject(reason: string): void;
}

/** What happened to an email, for the logs and the tests. */
export type InboundOutcome =
  | "filed"
  /** Filed, and everything in its PDF passed: verified now, for staff to double-check (D-78). */
  | "approved"
  | "unknown_address"
  | "too_large"
  | "not_home_affairs"
  | "empty"
  | "closed";

/**
 * What every refused sender is told, whatever the reason. Saying why ("only Home Affairs", "no
 * longer in use") would tell anyone probing which addresses are real and what gets in. The reason
 * is in our logs (`inbound_email_refused`). A genuine VEVO email's bounce goes to Home Affairs,
 * never to the visa holder, so it would help no one anyway.
 */
export const REFUSAL = "No such address.";

/**
 * Files a VEVO email for staff, or refuses it: the sender gets a bounce saying only "No such
 * address.", and nothing is kept.
 * The email's evidence (its PDF, else the email itself as HTML or text) goes to the PRIVATE bucket
 * until staff decide (D-03).
 */
export async function receiveEmail(
  message: InboundEmail,
  env: Env,
  db: Db,
  /** Tests catch the notices here instead of sending them. */
  options: { emailSender?: EmailSender } = {},
): Promise<InboundOutcome> {
  const refuse = (outcome: Exclude<InboundOutcome, "filed" | "approved">, extra: object = {}) => {
    message.setReject(REFUSAL);
    log("warn", "inbound_email_refused", { outcome, ...extra });
    return outcome;
  };

  const token = myVevoTokenOf(message.to, env.INBOUND_EMAIL_DOMAIN);
  if (!token) return refuse("unknown_address");
  if (message.rawSize > MAX_EMAIL_BYTES) return refuse("too_large", { bytes: message.rawSize });

  const email = await PostalMime.parse(message.raw, { attachmentEncoding: "arraybuffer" });
  // The first `Authentication-Results` is the one Cloudflare puts on top. Any below it came with
  // the message, written by whoever sent it.
  const verdict = homeAffairsEmail({
    authenticationResults: email.headers.find((h) => h.key === "authentication-results")?.value,
    from: email.from?.address,
  });
  if (!verdict.genuine) {
    // The sender's domain helps tell a wrong setting from someone trying it on; never the address.
    return refuse("not_home_affairs", {
      reason: verdict.reason,
      fromDomain: email.from?.address?.split("@").pop() ?? null,
    });
  }

  const evidence = evidenceOf(email);
  if (!evidence) return refuse("empty");
  // What the PDF says, so staff see at once whether it passes (D-08). Not read, staff read it.
  const vevo = evidence.type === "application/pdf" ? await readVevo(evidence.bytes) : null;
  const key = `${randomBase62(18)}.${evidence.ext}`;
  await env.PRIVATE.put(key, evidence.bytes, {
    httpMetadata: { contentType: evidence.type, cacheControl: "private, no-store" },
  });
  let receipt: Awaited<ReturnType<ReturnType<typeof checks>["receiveMyVevo"]>>;
  try {
    receipt = await checks(db).receiveMyVevo(
      token,
      {
        documentKey: key,
        from: email.from?.address ?? "",
        subject: email.subject?.trim() || null,
        vevo,
      },
      { type: "system" },
    );
  } catch (error) {
    await env.PRIVATE.delete(key);
    throw error;
  }
  if (receipt.outcome !== "filed") {
    await env.PRIVATE.delete(key);
    return refuse(receipt.outcome === "unknown" ? "unknown_address" : "closed");
  }
  if (receipt.replacedKey) await env.PRIVATE.delete(receipt.replacedKey);
  log("info", "my_vevo_received", {
    check: receipt.check.id,
    via: verdict.via,
    read: Boolean(vevo),
    approved: receipt.approved,
  });
  if (!receipt.approved) return "filed";
  // Told as when staff verify it, before the handler returns and the database closes.
  const notices = noticeContext(env, db, options.emailSender);
  notify(
    notices.c,
    await checks(db).contactOf(receipt.check.userId),
    checkDecidedNotice(notices.c, receipt.check.kind, "verified"),
  );
  await notices.settled();
  return "approved";
}

/**
 * Stands in for a request's context, so the email handler sends notices as the API does: the same
 * email and SMS senders, its own database connection, and after-work it waits for (`settled`).
 */
function noticeContext(env: Env, db: Db, emailSender?: EmailSender) {
  const tasks: Promise<unknown>[] = [];
  let email = emailSender;
  const sender = () => {
    email ??= emailSenderFromEnv(env);
    return email;
  };
  const variables: Partial<Variables> = {
    requestId: `email-${crypto.randomUUID()}`,
    db: async () => db,
    background: (task) => {
      tasks.push(task);
    },
    email: sender,
    sms: () => smsSenderFromEnv(env, sender),
  };
  const c = {
    env,
    get: (key: keyof Variables) => {
      if (!(key in variables)) throw new Error(`The email handler has no ${key}`);
      return variables[key];
    },
  } as NoticeContext;
  return {
    c,
    settled: async () => {
      await Promise.allSettled(tasks);
    },
  };
}

/**
 * What a VEVO email's PDF says (`vevoDetailsOf`), or null if it can't be read: if VEVO changes its
 * PDF, emails still file and staff read them, and the log says so (`my_vevo_unread`).
 */
async function readVevo(pdf: Uint8Array): Promise<VevoDetails | null> {
  try {
    const details = vevoDetailsOf(await pdfTextLines(pdf));
    if (!details) log("warn", "my_vevo_unread", { bytes: pdf.length });
    return details;
  } catch (error) {
    log("warn", "my_vevo_unread", { bytes: pdf.length, error: String(error) });
    return null;
  }
}

/**
 * What staff read: the email's PDF if it has one (VEVO's own record of the visa), else the email
 * itself. The admin portal shows it sandboxed, so nothing in it can run or load.
 */
function evidenceOf(email: Email): { bytes: Uint8Array; type: string; ext: string } | null {
  for (const attachment of email.attachments) {
    const bytes =
      typeof attachment.content === "string"
        ? new TextEncoder().encode(attachment.content)
        : new Uint8Array(attachment.content);
    const isPdf = bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46; // %PDF
    if (isPdf) return { bytes, type: "application/pdf", ext: "pdf" };
  }
  if (email.html?.trim()) {
    return {
      bytes: new TextEncoder().encode(email.html),
      type: "text/html; charset=utf-8",
      ext: "html",
    };
  }
  if (email.text?.trim()) {
    return {
      bytes: new TextEncoder().encode(email.text),
      type: "text/plain; charset=utf-8",
      ext: "txt",
    };
  }
  return null;
}

function log(level: "info" | "warn", event: string, fields: object) {
  console[level === "warn" ? "warn" : "log"](JSON.stringify({ level, event, ...fields }));
}
