/**
 * The rows behind conversations (D-19): one per salon and job seeker. Shared by the salon's and the
 * job seeker's scopes (`conversations.ts`) and the salon's number looks (`salon.ts`).
 */
import { ApiError, CONTACT_LIMITS, type MessageKind, noteBody } from "@salonstaff/shared";
import { and, asc, count, eq, gt, isNull, type SQL, sql } from "drizzle-orm";
import type { Executor } from "./audit";
import {
  applications,
  conversationMessages,
  conversations,
  jobs,
  salonMembers,
  seekerProfiles,
  users,
} from "./schema";

export type Side = "salon" | "seeker";

export type ConversationMessage = typeof conversationMessages.$inferSelect & {
  /** Who wrote it, as the other side sees them: a first name. Null once their account is gone. */
  senderName: string | null;
  /**
   * The writer's picture (D-31): a job seeker's profile photo, or a team member's account picture.
   * Null when they haven't one, or once their account is gone.
   */
  senderPhotoKey: string | null;
  /** The job of the application it's about, if any. */
  aboutJob: string | null;
};

export const EPOCH = sql`'epoch'::timestamptz`;

export const firstName = (name: string | null) => name?.trim().split(/\s+/)[0] || null;

/** The salon's notes only its team sees (D-51) don't count for the job seeker. */
const seenByReader = (from: Side) => (from === "salon" ? sql`and m.seeker_sees` : sql``);

/** Messages from `from` in a conversation (`conversations` in the query) the other side hasn't read. */
export const unreadIn = (from: Side) => {
  const readAt = from === "seeker" ? conversations.salonReadAt : conversations.seekerReadAt;
  return sql<number>`(select count(*)::int from ${conversationMessages} m
    where m.conversation_id = ${conversations.id} and m."from" = ${from}
    and m.created_at > coalesce(${readAt}, ${EPOCH}) ${seenByReader(from)})`;
};

/**
 * For a query over applications joined to their jobs: the unread messages from `from` in the
 * conversation between the job's salon and the applicant.
 */
export const unreadForApplication = (from: Side) => {
  const readAt = from === "seeker" ? sql`c.salon_read_at` : sql`c.seeker_read_at`;
  return sql<number>`(select count(*)::int from ${conversationMessages} m
    join ${conversations} c on c.id = m.conversation_id
    where c.salon_id = ${jobs.salonId} and c.seeker_id = ${applications.seekerId}
    and m."from" = ${from} and m.created_at > coalesce(${readAt}, ${EPOCH}) ${seenByReader(from)})`;
};

/** For a query over applications joined to their jobs: when the salon and applicant last wrote. */
export const lastMessageForApplication = sql<Date | null>`(select c.last_message_at
  from ${conversations} c
  where c.salon_id = ${jobs.salonId} and c.seeker_id = ${applications.seekerId})`;

/** The conversation between a salon and a job seeker, if there is one. */
export async function findConversation(tx: Executor, salonId: string, seekerId: string) {
  const [row] = await tx
    .select()
    .from(conversations)
    .where(and(eq(conversations.salonId, salonId), eq(conversations.seekerId, seekerId)));
  return row ?? null;
}

/** The conversation between a salon and a job seeker, made if there isn't one yet. */
export async function conversationFor(
  tx: Executor,
  salonId: string,
  seekerId: string,
): Promise<string> {
  const [row] = await tx
    .insert(conversations)
    .values({ salonId, seekerId })
    .onConflictDoUpdate({
      target: [conversations.salonId, conversations.seekerId],
      set: { salonId: sql`excluded.salon_id` },
    })
    .returning({ id: conversations.id });
  if (!row) throw new Error("No conversation returned");
  return row.id;
}

/** What a message is read with: select these, joined with `withMessageDetails`. */
export const messageColumns = {
  message: conversationMessages,
  name: users.name,
  accountPhotoKey: users.photoKey,
  profileUserId: seekerProfiles.userId,
  profilePhotoKey: seekerProfiles.photoKey,
  job: jobs.title,
};

/** The writer, their profile (for the picture) and the job a message is about. */
export const messageJoins = {
  users: eq(users.id, conversationMessages.senderId),
  seekerProfiles: eq(seekerProfiles.userId, conversationMessages.senderId),
  applications: eq(applications.id, conversationMessages.applicationId),
  jobs: eq(jobs.id, applications.jobId),
};

const messageQuery = (tx: Executor) =>
  tx
    .select(messageColumns)
    .from(conversationMessages)
    .leftJoin(users, messageJoins.users)
    .leftJoin(seekerProfiles, messageJoins.seekerProfiles)
    .leftJoin(applications, messageJoins.applications)
    .leftJoin(jobs, messageJoins.jobs);

type MessageRow = Awaited<ReturnType<ReturnType<typeof messageQuery>["where"]>>[number];

export const toMessage = (r: MessageRow): ConversationMessage => ({
  ...r.message,
  senderName: firstName(r.name),
  senderPhotoKey: r.profileUserId ? r.profilePhotoKey : r.accountPhotoKey,
  aboutJob: r.job,
});

/** What `reader` may see of a conversation's messages: the job seeker never sees the team's own notes. */
export const visibleTo = (reader: Side): SQL | undefined =>
  reader === "seeker" ? eq(conversationMessages.seekerSees, true) : undefined;

/** Every message in a conversation that `reader` may see, oldest first. */
export async function messagesOf(
  tx: Executor,
  conversationId: string,
  reader: Side,
): Promise<ConversationMessage[]> {
  const rows = await messageQuery(tx)
    .where(and(eq(conversationMessages.conversationId, conversationId), visibleTo(reader)))
    .orderBy(asc(conversationMessages.createdAt));
  return rows.map(toMessage);
}

/** Whether the salon has written (not just looked at their number). */
export async function salonHasWritten(tx: Executor, conversationId: string) {
  const [row] = await tx
    .select({ id: conversationMessages.id })
    .from(conversationMessages)
    .where(
      and(
        eq(conversationMessages.conversationId, conversationId),
        eq(conversationMessages.from, "salon"),
        eq(conversationMessages.kind, "text"),
      ),
    )
    .limit(1);
  return Boolean(row);
}

/**
 * Adds a message (or a note) to a conversation. The sender's side has read everything up to it. A
 * note only the salon's team sees leaves the conversation where it is in the job seeker's list.
 */
export async function addMessage(
  tx: Executor,
  input: {
    conversationId: string;
    from: Side;
    kind?: MessageKind;
    senderId: string;
    body?: string;
    applicationId?: string | null;
    fromStatus?: ConversationMessage["fromStatus"];
    toStatus?: ConversationMessage["toStatus"];
    seekerSees?: boolean;
  },
): Promise<ConversationMessage> {
  const now = new Date();
  if ((input.kind ?? "text") === "text") {
    // Each message notifies someone (an email, a push, sometimes a text): only so many an hour.
    const [recent] = await tx
      .select({ n: count() })
      .from(conversationMessages)
      .where(
        and(
          eq(conversationMessages.senderId, input.senderId),
          eq(conversationMessages.kind, "text"),
          gt(conversationMessages.createdAt, new Date(now.getTime() - 60 * 60_000)),
        ),
      );
    if ((recent?.n ?? 0) >= CONTACT_LIMITS.messagesPerHour) {
      throw new ApiError("rate_limited", {
        detail: `You can send up to ${CONTACT_LIMITS.messagesPerHour} messages an hour`,
        hint: "Wait a while and try again.",
      });
    }
  }
  const [inserted] = await tx
    .insert(conversationMessages)
    .values({
      conversationId: input.conversationId,
      from: input.from,
      kind: input.kind ?? "text",
      senderId: input.senderId,
      body: input.body ?? "",
      applicationId: input.applicationId ?? null,
      fromStatus: input.fromStatus ?? null,
      toStatus: input.toStatus ?? null,
      seekerSees: input.seekerSees ?? true,
      createdAt: now,
    })
    .returning({ id: conversationMessages.id });
  await tx
    .update(conversations)
    .set({
      ...(input.seekerSees === false ? {} : { lastMessageAt: now }),
      ...(input.from === "salon" ? { salonReadAt: now } : { seekerReadAt: now }),
    })
    .where(eq(conversations.id, input.conversationId));
  const [row] = await messageQuery(tx).where(eq(conversationMessages.id, inserted?.id ?? ""));
  if (!row) throw new Error("Message not saved");
  return toMessage(row);
}

/**
 * Closes or reopens a conversation (D-51), with a note both sides see. `by` is who did it: someone on
 * the salon's team, or the job seeker when applying again reopens it. Returns the note, or null if
 * it was already so.
 */
export async function setConversationClosed(
  tx: Executor,
  input: { conversationId: string; closed: boolean; from: Side; by: string },
): Promise<ConversationMessage | null> {
  const [row] = await tx
    .select({ closedAt: conversations.closedAt })
    .from(conversations)
    .where(eq(conversations.id, input.conversationId))
    .for("update");
  if (!row || (row.closedAt !== null) === input.closed) return null;
  await tx
    .update(conversations)
    .set(
      input.closed
        ? { closedAt: new Date(), closedBy: input.by }
        : { closedAt: null, closedBy: null },
    )
    .where(eq(conversations.id, input.conversationId));
  const kind = input.closed ? "closed" : "reopened";
  return addMessage(tx, {
    conversationId: input.conversationId,
    from: input.from,
    kind,
    senderId: input.by,
    body: noteBody(kind),
  });
}

/** The live room for a salon and job seeker (D-18): one per pair, made or not. */
export const roomOf = (salonId: string, seekerId: string) => `${salonId}:${seekerId}`;

/**
 * Who may have a room open right now: the salon's team and the job seeker, none of them banned.
 * Checked each time something is sent to the room, so someone taken off the team (or banned)
 * since they opened the conversation stops hearing it.
 */
export async function roomAudience(db: Executor, room: string): Promise<string[]> {
  const [salonId = "", seekerId = ""] = room.split(":");
  const [team, seeker] = await Promise.all([
    db
      .select({ id: salonMembers.userId })
      .from(salonMembers)
      .innerJoin(users, eq(users.id, salonMembers.userId))
      .where(and(eq(salonMembers.salonId, salonId), isNull(users.suspendedAt))),
    db
      .select({ id: users.id })
      .from(users)
      .where(and(eq(users.id, seekerId), isNull(users.suspendedAt))),
  ]);
  return [...team, ...seeker].map((row) => row.id);
}
