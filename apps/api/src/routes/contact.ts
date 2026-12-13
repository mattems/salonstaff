/**
 * The contact form (D-66): a message to our support inbox from the website or the app. Nothing is
 * stored: it's emailed to support with replies going to the sender's email. Turnstile and the
 * limits keep it from being a way to fill the inbox.
 */
import { createRoute, z } from "@hono/zod-openapi";
import { codeLimits } from "@salonstaff/db";
import { contactEmail } from "@salonstaff/email";
import {
  ApiError,
  BRAND,
  CONTACT_FORM_LIMITS,
  CONTACT_SUBJECTS,
  contactMessageSchema,
  encodeId,
  labelFor,
  plainLine,
} from "@salonstaff/shared";
import type { Context } from "hono";
import type { AppEnv } from "../env";
import { isLocal } from "../lib/local";
import { problemResponse } from "../lib/openapi";
import { createRouter } from "../lib/router";
import { errors, json, jsonBody } from "../lib/schemas";
import { requireHuman } from "../lib/turnstile";

export const contactRoutes = createRouter();

const ContactSentSchema = z
  .object({
    sent: z.boolean().openapi({ description: "False on a dry run: nothing was sent." }),
  })
  .openapi("ContactSent");

const tooMany = () =>
  new ApiError("rate_limited", {
    detail: "You've sent us a few messages already",
    hint: `We'll answer the ones we have. Something urgent? Email ${BRAND.supportEmail}.`,
  });

/**
 * Whether one more message may go, counting it when allowed (not on a dry run): so many from one
 * IP address, and so many from one sender (`CONTACT_FORM_LIMITS`). Counted in `codeLimits`, which
 * keeps only a hash of each.
 */
async function withinContactLimit(c: Context<AppEnv>, sender: string): Promise<boolean> {
  if (isLocal(c.env) && c.env.RATE_LIMITS === "off") return true;
  const limits = codeLimits(await c.get("db")());
  const record = !c.get("dryRun");
  const ip = c.req.header("CF-Connecting-IP");
  const hit = (scope: string) => {
    console.log(JSON.stringify({ level: "warn", event: "contact_limit_hit", scope }));
    return false;
  };
  // Every request has an address deployed; without one (tests), there's nobody to cap by it.
  if (
    ip &&
    !(await limits.allow(
      `contact|ip:${ip}`,
      { perHour: CONTACT_FORM_LIMITS.perIpPerHour, perDay: CONTACT_FORM_LIMITS.perIpPerDay },
      record,
    ))
  ) {
    return hit("ip");
  }
  const perSender = {
    perHour: CONTACT_FORM_LIMITS.perSenderPerHour,
    perDay: CONTACT_FORM_LIMITS.perSenderPerDay,
  };
  if (!(await limits.allow(`contact|from:${sender}`, perSender, record))) return hit("sender");
  return true;
}

/** Who was signed in, for staff: "Salon account usr_… (sam@example.com)". */
function accountLine(user: {
  id: string;
  kind: "seeker" | "salon";
  email: string | null;
  phoneNumber: string | null;
}): string {
  const kind = user.kind === "salon" ? "Salon account" : "Job seeker's account";
  const reach = user.email ?? user.phoneNumber;
  return `${kind} ${encodeId("user", user.id)}${reach ? ` (${reach})` : ""}`;
}

contactRoutes.openapi(
  createRoute({
    method: "post",
    path: "/v1/contact",
    summary: "Write to us",
    description: `The contact form, on the website and in the app (D-66): emailed to ${BRAND.name}'s support inbox, with replies going to \`email\`. Give an email or a phone (or both) and how you'd like us to reply (\`preferredContact\`, one you gave). Nothing is stored, and nothing is sent to the email or phone given. Signed in, the account goes with it. A browser's request signed out needs a Turnstile token (\`X-Turnstile-Token\`); the app sends none. One IP address may send ${CONTACT_FORM_LIMITS.perIpPerHour} an hour and ${CONTACT_FORM_LIMITS.perIpPerDay} a day, and one sender (an account, or else an email or phone) ${CONTACT_FORM_LIMITS.perSenderPerHour} an hour and ${CONTACT_FORM_LIMITS.perSenderPerDay} a day.`,
    tags: ["Site"],
    request: jsonBody(contactMessageSchema),
    responses: {
      200: json(ContactSentSchema, "Sent to our support inbox"),
      400: errors[400],
      403: problemResponse("A browser's request without a good Turnstile token"),
      429: problemResponse("Too many messages from here or from this sender"),
      502: problemResponse("The email couldn't be sent: try again"),
    },
  }),
  async (c) => {
    const input = c.req.valid("json");
    const session = await c.get("session")();
    // Signed in: they've already passed Turnstile to get in, so the cap per account stands in for
    // it, as for changing an email or mobile (D-56).
    if (!session) await requireHuman(c, "contact");
    const sender = session
      ? `user:${session.user.id}`
      : (input.email ?? input.phone ?? "").toLowerCase();
    if (!(await withinContactLimit(c, sender))) throw tooMany();
    if (c.get("dryRun")) return c.json({ sent: false }, 200);

    const topic = labelFor(CONTACT_SUBJECTS, input.subject);
    const account = session ? accountLine(session.user) : undefined;
    try {
      await c
        .get("email")()
        .send(
          await contactEmail({
            to: BRAND.supportEmail,
            topic,
            name: plainLine(input.name),
            email: input.email,
            phone: input.phone,
            preferredContact: input.preferredContact,
            message: input.message,
            page: input.page?.replace(/\s+/g, " "),
            account,
          }),
        );
    } catch (error) {
      console.error(
        JSON.stringify({ level: "error", event: "contact_not_sent", error: String(error) }),
      );
      throw new ApiError("upstream_unavailable", {
        detail: "We couldn't send your message",
        hint: `Try again in a few minutes, or email ${BRAND.supportEmail}.`,
      });
    }
    console.log(
      JSON.stringify({
        level: "info",
        event: "contact_sent",
        subject: input.subject,
        signedIn: !!session,
      }),
    );
    return c.json({ sent: true }, 200);
  },
);
