import { Heading, Text } from "@react-email/components";
import { render } from "@react-email/render";
import { BRAND } from "@salonstaff/shared";
import type { EmailMessage } from "../sender";
import { Layout } from "./layout";
import { type Detail, Message, text, textParts } from "./message";

export type { Detail } from "./message";

const heading = { color: "#18181b", fontSize: "20px", fontWeight: 600, margin: "0 0 12px" };
const code = {
  color: "#18181b",
  fontSize: "32px",
  fontWeight: 700,
  letterSpacing: "8px",
  margin: "8px 0 20px",
};
const paragraph = { color: "#3f3f46", fontSize: "14px", lineHeight: "22px", margin: "0 0 12px" };

/**
 * The six-digit sign-in (or sign-up) code, or with `purpose: "change-email"` the code that makes
 * this the account's new address.
 */
export async function signInCodeEmail(props: {
  to: string;
  code: string;
  expiresInMinutes: number;
  purpose?: "sign-in" | "change-email";
}): Promise<EmailMessage> {
  const changing = props.purpose === "change-email";
  const title = changing ? `Confirm your new ${BRAND.name} email` : `Your ${BRAND.name} code`;
  const body = changing
    ? `Enter this code to make this your ${BRAND.name} email address. It expires in ${props.expiresInMinutes} minutes.`
    : `Enter this code to sign in. It expires in ${props.expiresInMinutes} minutes.`;
  const footer = changing
    ? "If you didn't ask for this, ignore this email: nothing changes without the code."
    : "If you didn't ask for this code, ignore this email: nobody can sign in without it.";
  return {
    to: props.to,
    subject: `${props.code} is your ${BRAND.name} code`,
    html: await render(
      <Layout preview={`${props.code} is your code`} footer={footer}>
        <Heading style={heading}>{title}</Heading>
        <Text style={paragraph}>{body}</Text>
        <Text style={code}>{props.code}</Text>
      </Layout>,
    ),
    text: text([title, "", body, "", props.code, "", footer]),
  };
}

/**
 * A notice with one button: applications, claims, status changes, checks, messages. A message
 * comes as `quote`, with `details` saying what it's about (the job, the salon).
 */
export async function noticeEmail(props: {
  to: string;
  subject: string;
  title: string;
  body: string;
  quote?: string | undefined;
  details?: Detail[] | undefined;
  action: string;
  url: string;
  footer?: string | undefined;
  /** Where replies go (D-13: a salon's message goes back to the person who sent it). */
  replyTo?: string | undefined;
}): Promise<EmailMessage> {
  const footer = props.footer ?? `You received this because you have a ${BRAND.name} account.`;
  return {
    to: props.to,
    ...(props.replyTo ? { replyTo: props.replyTo } : {}),
    subject: props.subject,
    html: await render(
      <Message
        preview={props.quote ? props.quote.slice(0, 120) : props.title}
        title={props.title}
        body={props.body}
        quote={props.quote}
        details={props.details}
        action={props.action}
        url={props.url}
        footer={footer}
      />,
    ),
    text: text([
      props.title,
      "",
      ...(props.body ? [props.body, ""] : []),
      ...textParts(props),
      `${props.action}: ${props.url}`,
      "",
      footer,
    ]),
  };
}

const label = { color: "#71717a", fontSize: "12px", lineHeight: "18px", margin: "0" };
const value = { color: "#18181b", fontSize: "14px", lineHeight: "20px", margin: "0 0 10px" };
const message = { ...paragraph, margin: "16px 0 0", whiteSpace: "pre-wrap" as const };

/**
 * A message from the contact form (D-66), to our support inbox. Replies go to the email they gave,
 * if they gave one. Everything in it is what they typed, apart from the account (when signed in),
 * which the API adds.
 */
export async function contactEmail(props: {
  to: string;
  /** The subject they chose, as its label ("Billing and payments"). */
  topic: string;
  name: string;
  email?: string | undefined;
  phone?: string | undefined;
  preferredContact: "email" | "phone";
  message: string;
  page?: string | undefined;
  /** Who was signed in: "Salon account usr_… (sam@example.com)". */
  account?: string | undefined;
}): Promise<EmailMessage> {
  const rows: [string, string][] = [
    ["About", props.topic],
    ["Name", props.name],
    ...(props.email ? [["Email", props.email] as [string, string]] : []),
    ...(props.phone ? [["Phone", props.phone] as [string, string]] : []),
    ["Reply by", props.preferredContact === "phone" ? "Phone" : "Email"],
    ["Account", props.account ?? "Not signed in"],
    ...(props.page ? [["Sent from", props.page] as [string, string]] : []),
  ];
  const footer = `Sent with the contact form on ${BRAND.name}. Check who they are before acting on anything they ask.`;
  const title = `${props.topic}: ${props.name}`;
  return {
    to: props.to,
    ...(props.email ? { replyTo: props.email } : {}),
    subject: `Contact form: ${title}`,
    html: await render(
      <Layout preview={props.message.slice(0, 120)} footer={footer}>
        <Heading style={heading}>{title}</Heading>
        {rows.map(([name, text]) => (
          <div key={name}>
            <Text style={label}>{name}</Text>
            <Text style={value}>{text}</Text>
          </div>
        ))}
        <Text style={message}>{props.message}</Text>
      </Layout>,
    ),
    text: text([
      title,
      "",
      ...rows.map(([name, text]) => `${name}: ${text}`),
      "",
      props.message,
      "",
      footer,
    ]),
  };
}

/**
 * Local development only: an SMS delivered to Mailpit as an email to `sms+<number>@local.test`,
 * so every code (email or SMS) is in one inbox.
 */
export function smsAsEmail(props: { phoneNumber: string; body: string }): EmailMessage {
  return {
    to: `sms+${props.phoneNumber.replace(/[^\d]/g, "")}@local.test`,
    subject: `SMS to ${props.phoneNumber}`,
    html: `<pre>${props.body.replace(/</g, "&lt;")}</pre>`,
    text: props.body,
  };
}

/**
 * Local development only: a push notification delivered to Mailpit as an email to
 * `push+<userId>@local.test`, when the API has no APNs key.
 */
export function pushAsEmail(props: {
  userId: string;
  title: string;
  body: string;
  url: string;
  /** The number on the app's icon, when the push sets it. */
  badge?: number;
}): EmailMessage {
  const badge = props.badge === undefined ? "" : `\nIcon: ${props.badge}`;
  const text = `${props.title}\n${props.body}\n\nOpens: ${props.url}${badge}`;
  return {
    to: `push+${props.userId}@local.test`,
    subject: `Push: ${props.title}`,
    html: `<pre>${text.replace(/</g, "&lt;")}</pre>`,
    text,
  };
}
