import { createRoute, z } from "@hono/zod-openapi";
import { salonConversations, salonScope, seeker, seekerConversations } from "@salonstaff/db";
import {
  APPLICANT_SORT_VALUES,
  ApiError,
  type CatchUpBlocker,
  CONTACT_LIMITS,
  catchUpBlocker,
  conversationMessageSchema,
  encodeId,
  publicName,
  REPORT_REASON_VALUES,
  REPORT_REASONS,
  SALON_APPLICATION_STATUS_VALUES,
} from "@salonstaff/shared";
import type { AppEnv } from "../env";
import { userActor } from "../lib/actor";
import { connectLive, deliver, requireWebSocket } from "../lib/live";
import { appUrl, notify, sendEmail } from "../lib/notify";
import { problemResponse } from "../lib/openapi";
import { createRouter } from "../lib/router";
import {
  CandidateConversationSchema,
  CatchUpSchema,
  errors,
  json,
  jsonBody,
  MessageSchema,
  MyApplicationDetailSchema,
  MyConversationSchema,
  MyConversationThreadSchema,
  pathParam,
  SalonApplicantSchema,
  SalonApplicantsSchema,
  SalonConversationSummarySchema,
  SalonParams,
} from "../lib/schemas";
import { idFrom, jobMarksFor, requireActiveSalon, requireSeeker } from "../lib/session";
import {
  candidateConversationJson,
  catchUpJson,
  conversationApplicationJson,
  messageJson,
  myApplicationJson,
  myConversationJson,
  salonApplicantJson,
  salonConversationSummaryJson,
  sendStateJson,
} from "../lib/views";

/**
 * Conversations (D-19): one between a salon's team and a job seeker, from an application or their
 * profile, live while open (D-18); and the salon's list of everyone who applied.
 */
export const conversationRoutes = createRouter();

/** Why a salon's team is refused someone's details: its salon is suspended, or (for someone who hasn't applied) its ABN isn't verified yet (S-03). */
const salonRefused = problemResponse("Your salon is suspended, or its ABN isn't verified yet");

const SALON_TAGS = ["Messages"];
const APPLICANT_TAGS = ["Applicants"];
const SEEKER_TAGS = ["Your messages"];
const MAX_APPLICANTS = 200;

const applicationHint =
  "Use an application `id` from GET /v1/employer/salons/{salonId}/applicants (salons) or GET /v1/me/applications (applicants).";

const ApplicationParams = SalonParams.extend({
  id: pathParam("id", "app_01k6q2x8h4f7tbn3m9vz5cdr0e"),
});
const MyApplicationParams = z.object({
  id: pathParam("id", "app_01k6q2x8h4f7tbn3m9vz5cdr0e"),
});
const CandidateParams = SalonParams.extend({
  userId: pathParam("userId", "usr_01k6q2x8h4f7tbn3m9vz5cdr0e"),
});
const MyConversationParams = z.object({
  id: pathParam("id", "cnv_01k6q2x8h4f7tbn3m9vz5cdr0e"),
});

const candidateHint =
  "Use a `candidateId` from your applicants, your conversations (GET /v1/employer/salons/{salonId}/conversations) or a shared profile.";
const conversationHint = "List your conversations with GET /v1/me/conversations and use an `id`.";

const flag = z
  .enum(["true", "false"])
  .optional()
  .transform((v) => (v === undefined ? undefined : v === "true"));

export const ApplicantsQuery = z.object({
  jobId: z.string().optional().openapi({
    description: "Only these jobs' applicants: one job ID, or several comma-separated.",
    example: "job_01k6q2x8h4f7tbn3m9vz5cdr0e",
  }),
  status: z.enum(SALON_APPLICATION_STATUS_VALUES).optional(),
  needsAction: flag.openapi({
    description:
      "`true`: only those waiting on you: new or viewed (not yet decided), or with replies your team hasn't read. The response's `needsAction` counts them under the other filters.",
  }),
  unread: flag.openapi({ description: "`true`: only those with replies your team hasn't read." }),
  verified: z.string().optional().openapi({
    description:
      "Checks that must have passed, comma-separated: `identity`, `right_to_work`, `qualification`.",
    example: "identity,right_to_work",
  }),
  openToWork: flag.openapi({ description: "`true`: only those open to work." }),
  minYears: z.coerce.number().int().min(0).max(60).optional(),
  appliedWithin: z.coerce.number().int().min(1).max(365).optional().openapi({
    description: "Only those who applied in the last this many days.",
    example: 7,
  }),
  q: z.string().trim().max(100).optional().openapi({ description: "Part of their name." }),
  sort: z.enum(APPLICANT_SORT_VALUES).default("newest"),
});

const CHECKS = ["identity", "right_to_work", "qualification"] as const;

/** The search an applicants query asks for (its `jobId` is the caller's to check). */
/** A comma-separated list in a query: its values, trimmed, without blanks. */
export const listOf = (value: string | undefined) =>
  (value ?? "")
    .split(",")
    .map((v) => v.trim())
    .filter(Boolean);

export function applicantFilters(query: z.infer<typeof ApplicantsQuery>) {
  const verified = listOf(query.verified);
  const unknown = verified.filter((v) => !(CHECKS as readonly string[]).includes(v));
  if (unknown.length) {
    throw new ApiError("validation_failed", {
      detail: `Unknown check: ${unknown.join(", ")}`,
      hint: "Use `identity`, `right_to_work` or `qualification`, comma-separated.",
      errors: [{ path: "verified", message: "Not a check" }],
    });
  }
  const jobIds = listOf(query.jobId).map((id) =>
    idFrom("job", id, "job", "List your jobs with GET /v1/employer/jobs."),
  );
  return {
    jobIds,
    status: query.status,
    needsAction: query.needsAction,
    appliedWithinDays: query.appliedWithin,
    unread: query.unread,
    verified: verified as (typeof CHECKS)[number][],
    openToWork: query.openToWork,
    minYears: query.minYears,
    q: query.q,
    sort: query.sort,
    limit: MAX_APPLICANTS + 1,
  };
}

/** The response for a search's rows (one more than shown says there are more). */
export const applicantsJson = (
  env: AppEnv["Bindings"],
  result: Awaited<ReturnType<ReturnType<typeof salonConversations>["search"]>>,
) => ({
  items: result.items.slice(0, MAX_APPLICANTS).map((row) => salonApplicantJson(env, row)),
  counts: result.counts,
  total: result.total,
  needsAction: result.needsAction,
  truncated: result.items.length > MAX_APPLICANTS,
});

const liveDescription = (who: string) =>
  `Opens a WebSocket for this conversation while it's on screen (D-18); there's one per salon and job seeker (D-19), whatever it's about. Each new message arrives as \`{"type":"message","message":{...}}\` (the same message as in the conversation; ignore one you already have) and ${who} typing as \`{"type":"typing","from":"salon"|"seeker","name":"..."}\`. Send \`{"type":"typing"}\` every few seconds while your person types, and \`ping\` (answered \`pong\`) every 30 seconds or so. Close it when the conversation leaves the screen: while it's open, new messages aren't also sent to you by push or email. After a dropped connection, read the conversation again before reconnecting.`;

const liveResponses = {
  101: { description: "Switching to the WebSocket" },
  400: errors[400],
  401: errors[401],
  403: errors[403],
  404: errors[404],
};

// ---------- The salon's side ----------

conversationRoutes.openapi(
  createRoute({
    method: "get",
    path: "/v1/employer/salons/{salonId}/applicants",
    summary: "Everyone who applied",
    description: `Applicants for all your salon's jobs (or one, with \`jobId\`), filtered and sorted, with how many of each status match the other filters (\`counts\`). Up to ${MAX_APPLICANTS}; narrow the filters for more. New applications shown become viewed.`,
    tags: APPLICANT_TAGS,
    request: { params: SalonParams, query: ApplicantsQuery },
    responses: {
      200: json(SalonApplicantsSchema, "The applicants"),
      400: errors[400],
      401: errors[401],
      403: salonRefused,
      404: errors[404],
    },
  }),
  async (c) => {
    const { salon, actor } = await requireActiveSalon(c, c.req.valid("param").salonId);
    const filters = applicantFilters(c.req.valid("query"));
    const db = await c.get("db")();
    const result = await salonConversations(db, salon.id).search(filters, actor);
    return c.json(applicantsJson(c.env, result), 200);
  },
);

/** The application ID in a message, decoded; undefined when there's none. */
function aboutId(applicationId: string | undefined) {
  return applicationId
    ? idFrom(
        "application",
        applicationId,
        "applicationId",
        "Use an application listed in the conversation.",
      )
    : undefined;
}

/** A dry run's message: what would be sent, without opening or changing the conversation. */
const dryRunMessage = (from: "salon" | "seeker", senderName: string, body: string) => ({
  id: encodeId("message", crypto.randomUUID()),
  from,
  kind: "text" as const,
  senderName: senderName.split(" ")[0] ?? null,
  senderPhotoUrl: null,
  body,
  fromStatus: null,
  toStatus: null,
  teamOnly: false,
  about: null,
  createdAt: new Date().toISOString(),
});

// ---------- The salon's side ----------

conversationRoutes.openapi(
  createRoute({
    method: "get",
    path: "/v1/employer/salons/{salonId}/conversations",
    summary: "Your salon's conversations",
    description:
      "Everyone your salon is talking to, from applications or their profiles, latest message first (the last 200), with how many of their messages your team hasn't read.",
    tags: SALON_TAGS,
    request: { params: SalonParams },
    responses: {
      200: json(
        z.object({ items: z.array(SalonConversationSummarySchema) }).openapi("SalonConversations"),
        "The conversations",
      ),
      401: errors[401],
      403: salonRefused,
      404: errors[404],
    },
  }),
  async (c) => {
    const { salon } = await requireActiveSalon(c, c.req.valid("param").salonId);
    const rows = await salonConversations(await c.get("db")(), salon.id).list();
    return c.json({ items: rows.map((row) => salonConversationSummaryJson(c.env, row)) }, 200);
  },
);

conversationRoutes.openapi(
  createRoute({
    method: "get",
    path: "/v1/employer/salons/{salonId}/candidates/{userId}/conversation",
    summary: "Your conversation with someone",
    description:
      "Every message between your salon and this person, oldest first, their applications to you, and your team's catch-ups written with AI. It may have no messages yet. Opening it marks their messages read.",
    tags: SALON_TAGS,
    request: { params: CandidateParams },
    responses: {
      200: json(CandidateConversationSchema, "The conversation"),
      401: errors[401],
      403: salonRefused,
      404: errors[404],
    },
  }),
  async (c) => {
    const { salonId, userId } = c.req.valid("param");
    const { salon, session } = await requireActiveSalon(c, salonId);
    const seekerId = idFrom("user", userId, "candidate", candidateHint);
    const thread = await salonConversations(await c.get("db")(), salon.id).thread(
      seekerId,
      session.user.id,
    );
    return c.json(candidateConversationJson(c.env, thread), 200);
  },
);

conversationRoutes.openapi(
  createRoute({
    method: "get",
    path: "/v1/employer/salons/{salonId}/candidates/{userId}/live",
    summary: "Your conversation with someone, live",
    description: liveDescription("the job seeker"),
    tags: SALON_TAGS,
    request: { params: CandidateParams },
    responses: liveResponses,
  }),
  async (c) => {
    requireWebSocket(c);
    const { salonId, userId } = c.req.valid("param");
    const { salon, session } = await requireActiveSalon(c, salonId);
    const seekerId = idFrom("user", userId, "candidate", candidateHint);
    const { room, name } = await salonConversations(await c.get("db")(), salon.id).live(seekerId);
    return connectLive(c, room, { side: "salon", userId: session.user.id, name });
  },
);

conversationRoutes.openapi(
  createRoute({
    method: "post",
    path: "/v1/employer/salons/{salonId}/candidates/{userId}/messages",
    summary: "Message someone",
    description: `Writes in your conversation with them, starting it if there isn't one: someone who applied to your salon, or (once your salon's ABN is verified) whose profile you can see and who takes messages (their \`contact.message\`). Say which application it's about with \`applicationId\`. They're told by push and email (as their notification settings allow) and reply on Salon Staff; neither of you sees the other's email. Until they've applied or replied, your salon can start conversations with 25 new people a day, and write to each once a day.`,
    tags: SALON_TAGS,
    request: { params: CandidateParams, ...jsonBody(conversationMessageSchema) },
    responses: {
      201: json(MessageSchema, "Sent"),
      400: errors[400],
      401: errors[401],
      403: problemResponse(
        "Your salon can't send messages now, or its ABN isn't verified for people who haven't applied",
      ),
      404: errors[404],
      409: problemResponse("They don't take messages"),
      429: problemResponse("Today's limit for people who haven't applied or replied"),
    },
  }),
  async (c) => {
    const { salonId, userId } = c.req.valid("param");
    const { salon, session, actor } = await requireActiveSalon(c, salonId);
    const seekerId = idFrom("user", userId, "candidate", candidateHint);
    const input = c.req.valid("json");
    const applicationId = aboutId(input.applicationId);
    const conversations = salonConversations(await c.get("db")(), salon.id);
    if (c.get("dryRun")) {
      // Every check the message would face (who, the salon, what it's about, today's limits).
      await conversations.checkSend(seekerId, { senderId: session.user.id, applicationId });
      return c.json(dryRunMessage("salon", session.user.name, input.body), 201);
    }
    const sent = await conversations.send(
      seekerId,
      { senderId: session.user.id, body: input.body, applicationId },
      actor,
    );
    if (sent.reopened) await deliver(c, sent.room, sent.reopened);
    const { message, present } = await deliver(c, sent.room, sent.message);
    const sender = sent.message.senderName ?? "Someone";
    // Someone with the conversation open has just seen it.
    if (!present.has(sent.contact.userId)) {
      notify(c, sent.contact, {
        topic: "messages",
        subject: sent.message.aboutJob
          ? `${salon.name} sent you a message about ${sent.message.aboutJob}`
          : `${salon.name} sent you a message`,
        title: `${sender} from ${salon.name}`,
        body: input.body,
        action: "Reply",
        url: appUrl(c, `/inbox?c=${encodeId("conversation", sent.conversationId)}`),
        footer: `Reply on Salon Staff, in your inbox. Replying to this email won't reach the salon. To stop ${salon.name} contacting you, hide your profile from them in your inbox.`,
      });
    }
    return c.json(message, 201);
  },
);

for (const closed of [true, false]) {
  conversationRoutes.openapi(
    createRoute({
      method: "post",
      path: `/v1/employer/salons/{salonId}/candidates/{userId}/conversation/${closed ? "close" : "reopen"}`,
      summary: closed
        ? "Close your conversation with someone"
        : "Reopen your conversation with someone",
      description: closed
        ? "Closed, they can't write to your salon until it's reopened (D-51): by you, by writing to them, or by them applying for another of your jobs. Both sides see a note in the conversation. Closing it twice is fine."
        : "They can write to your salon again (D-51). Both sides see a note in the conversation. Reopening an open one is fine.",
      tags: SALON_TAGS,
      request: { params: CandidateParams },
      responses: {
        200: json(
          z.object({ closed: z.boolean() }).openapi("ConversationClosed"),
          "Whether it's closed now",
        ),
        401: errors[401],
        403: salonRefused,
        404: errors[404],
      },
    }),
    async (c) => {
      const { salonId, userId } = c.req.valid("param");
      const { scope, session, actor } = await requireActiveSalon(c, salonId);
      const seekerId = idFrom("user", userId, "candidate", candidateHint);
      if (c.get("dryRun")) {
        await scope.access(seekerId);
        return c.json({ closed }, 200);
      }
      const { note, room } = await scope.setConversationClosed(
        seekerId,
        closed,
        session.user.id,
        actor,
      );
      if (note) await deliver(c, room, note);
      return c.json({ closed }, 200);
    },
  );
}

// ---------- A catch-up written with AI, for the salon's team ----------

const CATCH_UP_HINTS: Record<CatchUpBlocker, string> = {
  too_short: `A catch-up needs ${CONTACT_LIMITS.catchUpFirstAfterMessages} messages. Read the conversation instead.`,
  one_sided: "A catch-up needs both of you to have written. Read the conversation instead.",
  nothing_new: `Another catch-up needs ${CONTACT_LIMITS.catchUpAgainAfterMessages} new messages since the last one. Read the last one and what came after.`,
};

const ConversationSummarySchema = CatchUpSchema.extend({
  remainingToday: z
    .number()
    .int()
    .openapi({ description: "How many more you can have written in the next 24 hours." }),
}).openapi("ConversationSummary");

const CatchUpParams = CandidateParams.extend({
  id: pathParam("id", "cup_01k6q2x8h4f7tbn3m9vz5cdr0e"),
});

const catchUpIdFrom = (id: string) =>
  idFrom("catchUp", id, "catch-up", "Use an `id` from the conversation's `catchUps`.");

conversationRoutes.openapi(
  createRoute({
    method: "post",
    path: "/v1/employer/salons/{salonId}/candidates/{userId}/summary",
    summary: "Catch up on a conversation with AI",
    description: `Claude reads your conversation with this person and says where things stand: what's agreed, what's still open and the next step. It's kept in the conversation for your salon's team (\`catchUps\`), after the messages it covers; the job seeker never sees it. It doesn't mark their messages read. Needs ${CONTACT_LIMITS.catchUpFirstAfterMessages} messages with both sides writing, and ${CONTACT_LIMITS.catchUpAgainAfterMessages} new ones since the last catch-up. ${CONTACT_LIMITS.conversationSummariesPerDay} a day per person, and ${CONTACT_LIMITS.conversationSummariesPerSalonPerDay} a day for the salon's whole team. Very long conversations are cut to their newest messages. Only the conversation goes to Anthropic: the salon's name, first names, the jobs it's about and the messages, never anyone's last name or verification details.`,
    tags: SALON_TAGS,
    request: { params: CandidateParams },
    responses: {
      200: json(ConversationSummarySchema, "The catch-up"),
      401: errors[401],
      403: salonRefused,
      404: errors[404],
      409: problemResponse("Not enough to catch up on yet"),
      429: problemResponse("Today's catch-ups are used up"),
      502: problemResponse("The writer didn't answer"),
      503: problemResponse("Not set up on this server"),
    },
  }),
  async (c) => {
    const { salonId, userId } = c.req.valid("param");
    const { salon, session, actor } = await requireActiveSalon(c, salonId);
    const seekerId = idFrom("user", userId, "candidate", candidateHint);
    const conversations = salonConversations(await c.get("db")(), salon.id);
    const source = await conversations.forSummary(seekerId);
    const blocker = source.conversationId
      ? catchUpBlocker({ messages: source.messages, lastCovered: source.lastCovered })
      : "too_short";
    if (blocker || !source.conversationId) {
      throw new ApiError("conflict", {
        detail:
          blocker === "nothing_new"
            ? "Not much has been said since the last catch-up"
            : "There isn't enough to catch up on yet",
        hint: CATCH_UP_HINTS[blocker ?? "too_short"],
      });
    }
    const [used, salonUsed] = await Promise.all([
      conversations.summariesToday(session.user.id),
      conversations.salonSummariesToday(),
    ]);
    const limit = CONTACT_LIMITS.conversationSummariesPerDay;
    if (used >= limit) {
      throw new ApiError("rate_limited", {
        detail: `AI can catch you up on conversations ${limit} times a day`,
        hint: "Try again tomorrow, or read the conversation.",
      });
    }
    const salonLimit = CONTACT_LIMITS.conversationSummariesPerSalonPerDay;
    if (salonUsed >= salonLimit) {
      throw new ApiError("rate_limited", {
        detail: `Your salon's team can have ${salonLimit} catch-ups written a day`,
        hint: "Try again tomorrow, or read the conversation.",
      });
    }
    const summariser = c.get("summariser")();
    if (!summariser) {
      throw new ApiError("not_configured", {
        detail: "Catching up with AI isn't set up on this server",
        hint: "Read the conversation instead. (Set ANTHROPIC_API_KEY to turn it on.)",
      });
    }
    // A dry run checks it could be written, without writing (or counting) one.
    if (c.get("dryRun")) {
      return c.json(
        {
          id: encodeId("catchUp", "00000000-0000-7000-8000-000000000000"),
          summary: "",
          points: [],
          messagesSummarised: source.messages.length,
          askedBy: session.user.name,
          hidden: false,
          createdAt: new Date().toISOString(),
          remainingToday: Math.min(limit - used, salonLimit - salonUsed),
        },
        200,
      );
    }
    const written = await summariser.summarise(source);
    const saved = await conversations.saveCatchUp(actor, {
      conversationId: source.conversationId,
      seekerId,
      askedBy: session.user.id,
      summary: written.summary,
      points: written.points,
      messagesSummarised: source.messages.length,
      model: summariser.model,
    });
    c.header("Cache-Control", "private, no-store");
    return c.json(
      { ...catchUpJson(saved), remainingToday: Math.min(limit - used, salonLimit - salonUsed) - 1 },
      200,
    );
  },
);

conversationRoutes.openapi(
  createRoute({
    method: "patch",
    path: "/v1/employer/salons/{salonId}/candidates/{userId}/catch-ups/{id}",
    summary: "Fold a catch-up away, or open it",
    description:
      "`hidden: true` folds the catch-up to one line for you only; the rest of your team still sees it open. `false` opens it again.",
    tags: SALON_TAGS,
    request: {
      params: CatchUpParams,
      ...jsonBody(
        z.object({ hidden: z.boolean().openapi({ description: "Fold it away for you." }) }),
      ),
    },
    responses: {
      200: json(CatchUpSchema, "The catch-up"),
      400: errors[400],
      401: errors[401],
      403: salonRefused,
      404: errors[404],
    },
  }),
  async (c) => {
    const { salonId, userId, id } = c.req.valid("param");
    const { salon, session, actor } = await requireActiveSalon(c, salonId);
    const seekerId = idFrom("user", userId, "candidate", candidateHint);
    const catchUpId = catchUpIdFrom(id);
    const { hidden } = c.req.valid("json");
    const conversations = salonConversations(await c.get("db")(), salon.id);
    if (c.get("dryRun")) {
      const found = await conversations.catchUp(seekerId, catchUpId, session.user.id);
      return c.json(catchUpJson({ ...found, hidden }), 200);
    }
    const updated = await conversations.setCatchUpHidden(
      seekerId,
      catchUpId,
      hidden,
      session.user.id,
      actor,
    );
    return c.json(catchUpJson(updated), 200);
  },
);

conversationRoutes.openapi(
  createRoute({
    method: "delete",
    path: "/v1/employer/salons/{salonId}/candidates/{userId}/catch-ups/{id}",
    summary: "Delete a catch-up",
    description: "Deletes the catch-up for your whole team. It can't be undone.",
    tags: SALON_TAGS,
    request: { params: CatchUpParams },
    responses: {
      204: { description: "Deleted" },
      401: errors[401],
      403: salonRefused,
      404: errors[404],
    },
  }),
  async (c) => {
    const { salonId, userId, id } = c.req.valid("param");
    const { salon, session, actor } = await requireActiveSalon(c, salonId);
    const seekerId = idFrom("user", userId, "candidate", candidateHint);
    const catchUpId = catchUpIdFrom(id);
    const conversations = salonConversations(await c.get("db")(), salon.id);
    if (c.get("dryRun")) {
      await conversations.catchUp(seekerId, catchUpId, session.user.id);
      return c.body(null, 204);
    }
    await conversations.deleteCatchUp(seekerId, catchUpId, session.user.id, actor);
    return c.body(null, 204);
  },
);

conversationRoutes.openapi(
  createRoute({
    method: "get",
    path: "/v1/employer/salons/{salonId}/applications/{id}",
    summary: "One application",
    description:
      "The applicant, the job, where it's up to and how many of their messages your team hasn't read (`unreadMessages`). Opening it makes a new application viewed. The conversation with them is GET …/candidates/{candidateId}/conversation (D-19).",
    tags: APPLICANT_TAGS,
    request: { params: ApplicationParams },
    responses: {
      200: json(SalonApplicantSchema, "The application"),
      401: errors[401],
      403: salonRefused,
      404: errors[404],
    },
  }),
  async (c) => {
    const { salonId, id } = c.req.valid("param");
    const { salon, actor } = await requireActiveSalon(c, salonId);
    const applicationId = idFrom("application", id, "application", applicationHint);
    const applicant = await salonConversations(await c.get("db")(), salon.id).application(
      applicationId,
      actor,
    );
    return c.json(salonApplicantJson(c.env, applicant), 200);
  },
);

// ---------- The job seeker's side ----------

conversationRoutes.openapi(
  createRoute({
    method: "get",
    path: "/v1/me/conversations",
    summary: "Your conversations with salons",
    description:
      "Every salon that has written to you or looked at your number, latest first (the last 200), with how many of their messages you haven't read.",
    tags: SEEKER_TAGS,
    responses: {
      200: json(
        z.object({ items: z.array(MyConversationSchema) }).openapi("MyConversations"),
        "Your conversations",
      ),
      401: errors[401],
      403: errors[403],
    },
  }),
  async (c) => {
    const session = await requireSeeker(c);
    const rows = await seekerConversations(await c.get("db")(), session.user.id).list();
    return c.json({ items: rows.map((row) => myConversationJson(c.env, row)) }, 200);
  },
);

conversationRoutes.openapi(
  createRoute({
    method: "get",
    path: "/v1/me/conversations/{id}",
    summary: "One of your conversations",
    description:
      "Every message with the salon, oldest first, and your applications to it. Opening it marks the salon's messages read.",
    tags: SEEKER_TAGS,
    request: { params: MyConversationParams },
    responses: {
      200: json(MyConversationThreadSchema, "The conversation"),
      401: errors[401],
      403: errors[403],
      404: errors[404],
    },
  }),
  async (c) => {
    const session = await requireSeeker(c);
    const id = idFrom("conversation", c.req.valid("param").id, "conversation", conversationHint);
    const thread = await seekerConversations(await c.get("db")(), session.user.id).thread(id);
    return c.json(
      {
        ...myConversationJson(c.env, thread),
        applications: thread.applications.map(conversationApplicationJson),
        messages: thread.messages.map((m) => messageJson(c.env, m)),
        ...sendStateJson(thread.blocker),
      },
      200,
    );
  },
);

conversationRoutes.openapi(
  createRoute({
    method: "get",
    path: "/v1/me/conversations/{id}/live",
    summary: "One of your conversations, live",
    description: liveDescription("the salon's team"),
    tags: SEEKER_TAGS,
    request: { params: MyConversationParams },
    responses: liveResponses,
  }),
  async (c) => {
    requireWebSocket(c);
    const session = await requireSeeker(c);
    const id = idFrom("conversation", c.req.valid("param").id, "conversation", conversationHint);
    const { room, name } = await seekerConversations(await c.get("db")(), session.user.id).live(id);
    return connectLive(c, room, { side: "seeker", userId: session.user.id, name });
  },
);

conversationRoutes.openapi(
  createRoute({
    method: "post",
    path: "/v1/me/conversations/{id}/messages",
    summary: "Reply to a salon",
    description:
      "Once the salon has written. Say which of your applications it's about with `applicationId`; without one it follows the salon's last message. The salon's team is told by push and email.",
    tags: SEEKER_TAGS,
    request: { params: MyConversationParams, ...jsonBody(conversationMessageSchema) },
    responses: {
      201: json(MessageSchema, "Sent"),
      400: errors[400],
      401: errors[401],
      403: errors[403],
      404: errors[404],
      409: problemResponse("The salon hasn't written yet"),
    },
  }),
  async (c) => {
    const session = await requireSeeker(c);
    const id = idFrom("conversation", c.req.valid("param").id, "conversation", conversationHint);
    const input = c.req.valid("json");
    const applicationId = aboutId(input.applicationId);
    if (c.get("dryRun")) {
      // Every check the message would face, without sending it.
      await seekerConversations(await c.get("db")(), session.user.id).checkSend(id, applicationId);
      return c.json(dryRunMessage("seeker", session.user.name, input.body), 201);
    }
    const sent = await seekerConversations(await c.get("db")(), session.user.id).send(
      id,
      { body: input.body, applicationId },
      userActor(c, session.user.id),
    );
    const { message, present } = await deliver(c, sent.room, sent.message);
    const about = sent.message.aboutJob;
    // Someone on the team with the conversation open has just seen it.
    for (const contact of sent.team.filter((t) => !present.has(t.userId))) {
      notify(c, contact, {
        topic: "replies",
        subject: about ? `${sent.senderName} replied about ${about}` : `${sent.senderName} replied`,
        title: `${sent.senderName} replied`,
        body: input.body,
        action: "Read and reply",
        url: appUrl(
          c,
          `/employer/messages?salon=${encodeId("salon", sent.salon.id)}&with=${encodeId("user", session.user.id)}`,
        ),
        footer: `${sent.senderName} is talking to ${sent.salon.name} on Salon Staff. Reply there; replying to this email won't reach them.`,
      });
    }
    return c.json(message, 201);
  },
);

const ReportBody = z
  .object({
    reason: z.enum(REPORT_REASON_VALUES).openapi({
      description:
        "Why, from REPORT_REASONS: spam, scam, harassment, discrimination, not_a_job or other.",
    }),
    note: z.string().trim().max(1000).default("").openapi({
      description: "What happened, in your words. Needed for `other`.",
    }),
    block: z.boolean().default(true).openapi({
      description:
        "Also block the salon: it can't message you or see your number, even if you applied. Default true.",
    }),
  })
  .refine((b) => b.reason !== "other" || b.note.length >= 3, {
    path: ["note"],
    message: "Say what happened when the reason is other",
  })
  .openapi("ReportSalon");

conversationRoutes.openapi(
  createRoute({
    method: "post",
    path: "/v1/me/conversations/{id}/report",
    summary: "Report a salon's messages",
    description:
      "Sends the report to Salon Staff's staff with a copy of the conversation's last 20 messages (D-28), and emails the staff who review reports, and blocks the salon unless `block` is false. 10 reports a day.",
    tags: SEEKER_TAGS,
    request: { params: MyConversationParams, ...jsonBody(ReportBody) },
    responses: {
      201: json(
        z
          .object({
            id: z.string().openapi({ example: "rpt_01k6q2x8h4f7tbn3m9vz5cdr0e" }),
            blocked: z.boolean().openapi({ description: "Whether the salon is now blocked." }),
          })
          .openapi("SalonReported"),
        "Reported",
      ),
      400: errors[400],
      401: errors[401],
      403: errors[403],
      404: errors[404],
      429: problemResponse("Too many reports today"),
    },
  }),
  async (c) => {
    const session = await requireSeeker(c);
    const id = idFrom("conversation", c.req.valid("param").id, "conversation", conversationHint);
    const input = c.req.valid("json");
    const scope = seekerConversations(await c.get("db")(), session.user.id);
    if (c.get("dryRun")) {
      const found = await scope.summary(id);
      return c.json(
        {
          id: encodeId("report", "00000000-0000-7000-8000-000000000000"),
          blocked: input.block || found.blocked,
        },
        201,
      );
    }
    const report = await scope.report(id, input, userActor(c, session.user.id));
    // Staff are told straight away, so it's looked at within 24 hours (D-28, the terms).
    for (const reviewer of report.reviewers) {
      sendEmail(c, reviewer, {
        subject: `New report about ${report.salonName}`,
        title: `A job seeker reported ${report.salonName}`,
        body: `Reason: ${REPORT_REASONS.find((r) => r.value === input.reason)?.label ?? input.reason}. The report and the conversation's last messages are in the Reports queue. Look at it within 24 hours.`,
        action: "Open the Reports queue",
        url: `${c.env.ADMIN_ORIGIN}/reports`,
      });
    }
    return c.json({ id: encodeId("report", report.id), blocked: report.blocked }, 201);
  },
);

conversationRoutes.openapi(
  createRoute({
    method: "get",
    path: "/v1/me/applications/{id}",
    summary: "One of your applications",
    description:
      "Where it's up to, and your conversation with the salon (`conversationId`, once they've written) with how many of its messages you haven't read. Read and reply with GET and POST /v1/me/conversations/{conversationId}.",
    tags: ["Your applications"],
    request: { params: MyApplicationParams },
    responses: {
      200: json(MyApplicationDetailSchema, "Your application"),
      401: errors[401],
      403: errors[403],
      404: errors[404],
    },
  }),
  async (c) => {
    const session = await requireSeeker(c);
    const applicationId = idFrom(
      "application",
      c.req.valid("param").id,
      "application",
      applicationHint,
    );
    const found = await seekerConversations(await c.get("db")(), session.user.id).application(
      applicationId,
    );
    return c.json(
      {
        ...myApplicationJson(c.env, found, await jobMarksFor(c, [found])),
        conversationId: found.conversationId
          ? encodeId("conversation", found.conversationId)
          : null,
      },
      200,
    );
  },
);

conversationRoutes.openapi(
  createRoute({
    method: "post",
    path: "/v1/me/applications/{id}/withdraw",
    summary: "Withdraw an application",
    description:
      "Takes your application back (D-27): its status becomes `withdrawn`, the salon no longer sees it (or your profile, unless it's open to them anyway) and the people who hear about the job's applicants are told. Only while it's undecided: not once you're hired or the salon isn't progressing it. You can apply for the same job again while it's open (POST /v1/jobs/{id}/apply): the same application comes back as new. Your conversation with the salon stays. Withdrawing twice is fine.",
    tags: ["Your applications"],
    request: { params: MyApplicationParams },
    responses: {
      200: json(MyApplicationDetailSchema, "Your application, withdrawn"),
      401: errors[401],
      403: errors[403],
      404: errors[404],
      409: problemResponse("Already decided (hired or not progressing)"),
    },
  }),
  async (c) => {
    const session = await requireSeeker(c);
    const applicationId = idFrom(
      "application",
      c.req.valid("param").id,
      "application",
      applicationHint,
    );
    const db = await c.get("db")();
    const mine = seekerConversations(db, session.user.id);
    const current = await mine.application(applicationId);
    if (c.get("dryRun")) {
      if (current.application.status !== "withdrawn") {
        // The same checks, without changing anything: a decided one is refused.
        if (["hired", "declined"].includes(current.application.status)) {
          throw new ApiError("conflict", {
            detail: "The salon has already decided on this application",
            hint: "Message the salon from your inbox instead.",
          });
        }
      }
      return c.json(
        {
          ...myApplicationJson(c.env, {
            ...current,
            application: { ...current.application, status: "withdrawn" as const },
          }),
          conversationId: current.conversationId
            ? encodeId("conversation", current.conversationId)
            : null,
        },
        200,
      );
    }
    const wasWithdrawn = current.application.status === "withdrawn";
    const { job, note, room } = await seeker(db, session.user.id).withdraw(
      applicationId,
      userActor(c, session.user.id),
    );
    if (note) await deliver(c, room, note);
    if (!wasWithdrawn) {
      const profile = await seeker(db, session.user.id).profile();
      const who = profile ? publicName(profile.firstName, profile.lastName) : "An applicant";
      for (const contact of await salonScope(db, job.salonId).applicationContacts(job)) {
        notify(c, contact, {
          topic: "applicants",
          subject: `${who} withdrew their application for ${job.title}`,
          title: `Application withdrawn: ${job.title}`,
          body: `${who} withdrew their application for "${job.title}". It's no longer in your applicants. Close your conversation with them, or keep talking.`,
          action: "Open the conversation",
          url: appUrl(
            c,
            `/employer/messages?salon=${encodeId("salon", job.salonId)}&with=${encodeId("user", session.user.id)}`,
          ),
        });
      }
    }
    const found = await mine.application(applicationId);
    return c.json(
      {
        ...myApplicationJson(c.env, found),
        conversationId: found.conversationId
          ? encodeId("conversation", found.conversationId)
          : null,
      },
      200,
    );
  },
);
