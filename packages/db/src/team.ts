/**
 * A business's team (D-76): owners and managers, which salons each reaches, who can pay, and owners'
 * emailed invites. `businessTeam(db, businessId)` is for the business's own people, `salonTeam(db,
 * salonId)` for who reaches one salon, and `invites(db)` for whoever opens a link. A business always
 * keeps at least one owner.
 *
 * `salon_members` is who reaches which salon, with their role in the business: every access check
 * reads it, and only this file writes it. Owners and all-salons managers have a row for every
 * salon of the business (`syncAccess`); other managers for the salons they were given.
 */
import {
  ApiError,
  CONTACT_LIMITS,
  LIMITS,
  randomToken,
  salonOnAccountDeletion,
  sha256Hex,
} from "@salonstaff/shared";
import { and, asc, eq, gt, inArray, isNull, ne, notInArray, sql } from "drizzle-orm";
import { type Actor, type Executor, recordAudit } from "./audit";
import { codeLimits } from "./code-limits";
import type { Db } from "./index";
import type { Contact } from "./salon";
import {
  type Business,
  businesses,
  businessInvites,
  businessMembers,
  jobs,
  paymentRequests,
  type SalonRole,
  salonMembers,
  salons,
  seekerProfiles,
  users,
} from "./schema";
import type { Salon } from "./visibility";

export type { SalonRole };
export type Invite = typeof businessInvites.$inferSelect;

export const INVITE_DAYS = 7;
const DAY_MS = 24 * 60 * 60 * 1000;

/** What someone on the team may do (D-76). */
export interface Access {
  role: SalonRole;
  /** The salons a manager reaches. Null: all of them, including ones added later. */
  salonIds: string[] | null;
  /** May pay with the business's card. Owners always may, whatever this says. */
  canPay: boolean;
}

export interface TeamMember {
  userId: string;
  name: string;
  /** May be a stand-in address (an account made with a mobile number): check with `isStandInEmail`. */
  email: string;
  phoneNumber: string | null;
  role: SalonRole;
  /** The salons they reach; null: every salon of the business. */
  salonIds: string[] | null;
  canPay: boolean;
  joinedAt: Date;
  /** Their picture: their job seeker profile's photo if they have a profile, else the account's (D-31). */
  photoKey: string | null;
}

/** Someone's place on a business's team. */
export interface Membership {
  businessId: string;
  role: SalonRole;
  allSalons: boolean;
  canPay: boolean;
}

const membershipColumns = {
  businessId: businessMembers.businessId,
  role: businessMembers.role,
  allSalons: businessMembers.allSalons,
  canPay: businessMembers.canPay,
};

/** Someone's place on one business's team, if they're on it. */
export async function membershipOf(
  tx: Executor,
  userId: string,
  businessId: string,
): Promise<Membership | null> {
  const [row] = await tx
    .select(membershipColumns)
    .from(businessMembers)
    .where(and(eq(businessMembers.userId, userId), eq(businessMembers.businessId, businessId)));
  return row ?? null;
}

/** Every business someone is on (D-76: as many as they like), the first they joined first. */
export async function membershipsOf(tx: Executor, userId: string): Promise<Membership[]> {
  return tx
    .select(membershipColumns)
    .from(businessMembers)
    .where(eq(businessMembers.userId, userId))
    .orderBy(asc(businessMembers.createdAt));
}

const salonsOf = (tx: Executor, businessId: string) =>
  tx.select({ id: salons.id }).from(salons).where(eq(salons.businessId, businessId));

/**
 * Brings `salon_members` in line with the business's team: rows for people no longer on it go,
 * owners and all-salons managers reach every salon, and everyone's role is their role in the
 * business. Call after any change to the team or to which salons are the business's.
 */
export async function syncAccess(tx: Executor, businessId: string): Promise<void> {
  const team = tx
    .select({ userId: businessMembers.userId })
    .from(businessMembers)
    .where(eq(businessMembers.businessId, businessId));
  await tx
    .delete(salonMembers)
    .where(
      and(
        inArray(salonMembers.salonId, salonsOf(tx, businessId)),
        notInArray(salonMembers.userId, team),
      ),
    );
  await tx.execute(sql`
    insert into salon_members (salon_id, user_id, role)
    select s.id, bm.user_id, bm.role
    from business_members bm join salons s on s.business_id = bm.business_id
    where bm.business_id = ${businessId} and (bm.all_salons or bm.role = 'owner')
    on conflict (salon_id, user_id) do update set role = excluded.role`);
  await tx.execute(sql`
    update salon_members sm set role = bm.role
    from salons s, business_members bm
    where s.id = sm.salon_id and s.business_id = ${businessId}
      and bm.business_id = s.business_id and bm.user_id = sm.user_id and sm.role <> bm.role`);
}

const noSalons = () =>
  new ApiError("validation_failed", {
    detail: "Pick at least one salon, or all of them",
    hint: "Send `salonIds: null` for every salon, or IDs from GET /v1/employer/salons.",
    errors: [{ path: "salonIds", message: "Pick at least one" }],
  });

/** A manager's salons, checked: each one the business's. Null stays null (all of them). */
async function checkedSalons(
  tx: Executor,
  businessId: string,
  salonIds: string[] | null,
): Promise<string[] | null> {
  if (salonIds === null) return null;
  const wanted = [...new Set(salonIds)];
  if (wanted.length === 0) throw noSalons();
  const found = await tx
    .select({ id: salons.id })
    .from(salons)
    .where(and(eq(salons.businessId, businessId), inArray(salons.id, wanted)));
  if (found.length !== wanted.length) {
    throw new ApiError("not_found", {
      detail: "One of those salons isn't part of the business",
      hint: "Use salon IDs from GET /v1/employer/salons.",
      errors: [{ path: "salonIds", message: "Not one of the business's salons" }],
    });
  }
  return wanted;
}

/** Writes someone's place on the team and the salons it gives them. */
async function writeAccess(
  tx: Executor,
  businessId: string,
  userId: string,
  access: Access,
): Promise<void> {
  const allSalons = access.role === "owner" || access.salonIds === null;
  await tx
    .insert(businessMembers)
    .values({ businessId, userId, role: access.role, allSalons, canPay: access.canPay })
    .onConflictDoUpdate({
      target: [businessMembers.businessId, businessMembers.userId],
      set: { role: access.role, allSalons, canPay: access.canPay },
    });
  if (!allSalons && access.salonIds) {
    const chosen = access.salonIds;
    await tx
      .delete(salonMembers)
      .where(
        and(
          eq(salonMembers.userId, userId),
          inArray(salonMembers.salonId, salonsOf(tx, businessId)),
          notInArray(salonMembers.salonId, chosen),
        ),
      );
    await tx
      .insert(salonMembers)
      .values(chosen.map((salonId) => ({ salonId, userId, role: access.role })))
      .onConflictDoUpdate({
        target: [salonMembers.salonId, salonMembers.userId],
        set: { role: access.role },
      });
  }
  await syncAccess(tx, businessId);
}

/** Someone's access as it is now, for the audit log and for merging an invite into it. */
async function accessOf(tx: Executor, businessId: string, userId: string): Promise<Access | null> {
  const [member] = await tx
    .select()
    .from(businessMembers)
    .where(and(eq(businessMembers.businessId, businessId), eq(businessMembers.userId, userId)));
  if (!member) return null;
  const salonIds = member.allSalons
    ? null
    : (
        await tx
          .select({ id: salonMembers.salonId })
          .from(salonMembers)
          .where(
            and(
              eq(salonMembers.userId, userId),
              inArray(salonMembers.salonId, salonsOf(tx, businessId)),
            ),
          )
      ).map((r) => r.id);
  return { role: member.role, salonIds, canPay: member.canPay };
}

/**
 * Puts someone on a business's team with this access, or changes theirs, recording it. Only a
 * salon's account can be on a team (D-61): the API checks first, and this is the last word on it.
 * An account can be on any number of businesses' teams (D-76).
 */
export async function joinBusiness(
  tx: Executor,
  businessId: string,
  userId: string,
  wanted: Access,
  actor: Actor,
): Promise<void> {
  const before = await accessOf(tx, businessId, userId);
  if (!before) {
    const [person] = await tx.select({ kind: users.kind }).from(users).where(eq(users.id, userId));
    if (person?.kind !== "salon") throw new Error("Only a salon's account can join a team");
  }
  const access = { ...wanted, salonIds: await checkedSalons(tx, businessId, wanted.salonIds) };
  await writeAccess(tx, businessId, userId, access);
  await recordAudit(tx, actor, {
    action: before ? "business.member_changed" : "business.member_added",
    targetType: "business",
    targetId: businessId,
    before: before ? { userId, ...before } : undefined,
    after: { userId, ...access },
  });
}

/** The owners of a business (not banned), e.g. to ask them to pay. */
export async function businessOwnerContacts(
  tx: Executor,
  businessId: string,
  except?: string,
): Promise<Contact[]> {
  return tx
    .select({ userId: users.id, email: users.email, phoneNumber: users.phoneNumber })
    .from(businessMembers)
    .innerJoin(users, eq(users.id, businessMembers.userId))
    .where(
      and(
        eq(businessMembers.businessId, businessId),
        eq(businessMembers.role, "owner"),
        isNull(users.suspendedAt),
        except ? ne(businessMembers.userId, except) : undefined,
      ),
    );
}

/** A salon's owners (its business's), not banned, e.g. to tell them someone else joined. */
export async function ownerContacts(
  tx: Executor,
  salonId: string,
  except?: string,
): Promise<Contact[]> {
  return tx
    .select({ userId: users.id, email: users.email, phoneNumber: users.phoneNumber })
    .from(salonMembers)
    .innerJoin(users, eq(users.id, salonMembers.userId))
    .where(
      and(
        eq(salonMembers.salonId, salonId),
        eq(salonMembers.role, "owner"),
        isNull(users.suspendedAt),
        except ? ne(salonMembers.userId, except) : undefined,
      ),
    );
}

/** Requests to pay for the salon's jobs that are waiting: withdrawn, as nobody there can answer them. */
async function withdrawRequestsFor(tx: Executor, salonId: string): Promise<void> {
  await tx
    .update(paymentRequests)
    .set({ status: "withdrawn", decidedAt: new Date() })
    .where(
      and(
        eq(paymentRequests.status, "pending"),
        inArray(
          paymentRequests.jobId,
          tx.select({ id: jobs.id }).from(jobs).where(eq(jobs.salonId, salonId)),
        ),
      ),
    );
}

/**
 * Takes a person off every business's team, as when their account is deleted. Where they were a
 * business's last owner it goes: a salon it made is deleted, and a claimed listing goes back to
 * being unclaimed, without its team (D-11, D-76).
 */
export async function releaseSalonsOf(
  tx: Executor,
  userId: string,
  actor: Actor,
  reason: string,
): Promise<{ deleted: Salon[]; unclaimed: Salon[] }> {
  const deleted: Salon[] = [];
  const unclaimed: Salon[] = [];
  for (const member of await membershipsOf(tx, userId)) {
    const released = await leaveBusiness(tx, member, userId, actor, reason);
    deleted.push(...released.deleted);
    unclaimed.push(...released.unclaimed);
  }
  await tx.delete(salonMembers).where(eq(salonMembers.userId, userId));
  return { deleted, unclaimed };
}

/** One business's part of `releaseSalonsOf`. */
async function leaveBusiness(
  tx: Executor,
  member: Membership,
  userId: string,
  actor: Actor,
  reason: string,
): Promise<{ deleted: Salon[]; unclaimed: Salon[] }> {
  const deleted: Salon[] = [];
  const unclaimed: Salon[] = [];
  const { businessId } = member;
  await tx
    .select({ id: businesses.id })
    .from(businesses)
    .where(eq(businesses.id, businessId))
    .for("update");
  const [others] = await tx
    .select({ n: sql<number>`count(*)::int` })
    .from(businessMembers)
    .where(
      and(
        eq(businessMembers.businessId, businessId),
        eq(businessMembers.role, "owner"),
        ne(businessMembers.userId, userId),
      ),
    );
  const otherOwners = others?.n ?? 0;
  if (member.role === "owner" && otherOwners === 0) {
    const owned = await tx
      .select()
      .from(salons)
      .where(eq(salons.businessId, businessId))
      .for("update");
    for (const salon of owned) {
      // The same rule GET /v1/me shows each salon's `onAccountDeletion` by.
      const outcome = salonOnAccountDeletion({ role: "owner", source: salon.source, otherOwners });
      if (outcome === "deleted") {
        await tx.delete(salons).where(eq(salons.id, salon.id));
        await recordAudit(tx, actor, {
          action: "salon.deleted",
          targetType: "salon",
          targetId: salon.id,
          before: { name: salon.name },
          reason,
        });
        deleted.push(salon);
      } else {
        await unclaimSalon(tx, salon.id);
        await recordAudit(tx, actor, {
          action: "salon.unclaimed",
          targetType: "salon",
          targetId: salon.id,
          reason,
        });
        unclaimed.push(salon);
      }
    }
    await tx.delete(businesses).where(eq(businesses.id, businessId));
    await recordAudit(tx, actor, {
      action: "business.deleted",
      targetType: "business",
      targetId: businessId,
      reason,
    });
  } else {
    await tx
      .delete(businessMembers)
      .where(and(eq(businessMembers.businessId, businessId), eq(businessMembers.userId, userId)));
  }
  return { deleted, unclaimed };
}

/**
 * Makes a listing unclaimed: out of its business, so nobody reaches it, and requests to pay for its
 * jobs withdrawn. The business keeps its listings and card (D-76).
 */
export async function unclaimSalon(tx: Executor, salonId: string): Promise<Salon> {
  await tx.delete(salonMembers).where(eq(salonMembers.salonId, salonId));
  await withdrawRequestsFor(tx, salonId);
  const [row] = await tx
    .update(salons)
    .set({ claimedAt: null, source: "directory", businessId: null })
    .where(eq(salons.id, salonId))
    .returning();
  return row as Salon;
}

/**
 * Moves a salon into a business (D-76): staff, for a salon that changed hands, or one they're
 * adding to a chain. Its jobs, applicants and messages go with it; who reaches it is now the new
 * business's team; its jobs tell everyone there about applicants until someone picks; requests to
 * pay for its jobs are withdrawn. A listing nobody had claimed is claimed by the move.
 */
export async function moveSalon(
  tx: Executor,
  salonId: string,
  toBusinessId: string,
  actor: Actor,
  reason?: string,
): Promise<Salon> {
  const [salon] = await tx.select().from(salons).where(eq(salons.id, salonId)).for("update");
  if (!salon) {
    throw new ApiError("not_found", {
      detail: "No salon with that ID",
      hint: "Search the salons.",
    });
  }
  if (salon.businessId === toBusinessId) return salon;
  await tx.delete(salonMembers).where(eq(salonMembers.salonId, salonId));
  await withdrawRequestsFor(tx, salonId);
  await tx.update(jobs).set({ notifyUserIds: null }).where(eq(jobs.salonId, salonId));
  const [row] = await tx
    .update(salons)
    .set({ businessId: toBusinessId, claimedAt: salon.claimedAt ?? new Date() })
    .where(eq(salons.id, salonId))
    .returning();
  await syncAccess(tx, toBusinessId);
  await recordAudit(tx, actor, {
    action: "salon.moved",
    targetType: "salon",
    targetId: salonId,
    before: { businessId: salon.businessId },
    after: { businessId: toBusinessId },
    reason,
  });
  return row as Salon;
}

/**
 * Where a salon someone adds or claims goes (D-76): `"new"` for a business of its own, or the ID
 * of a business they own. Left out, the one business they own, or a new one if they own none; one
 * who owns several has to say which.
 */
export type BusinessChoice = string | "new" | undefined;

/**
 * Checks where a salon someone adds or claims would go (D-76), making nothing: the ID of a business
 * they own, or null for a new one (within `LIMITS.businessesPerAccount`). A manager can't add salons
 * to a business, but can always start one.
 */
export async function businessFor(
  tx: Executor,
  userId: string,
  choice: BusinessChoice = undefined,
): Promise<string | null> {
  if (choice !== undefined && choice !== "new") {
    const member = await membershipOf(tx, userId, choice);
    if (!member) {
      throw new ApiError("not_found", {
        detail: "You're not on a business with that ID",
        hint: "List your businesses with GET /v1/employer/businesses, or send `new`.",
      });
    }
    if (member.role !== "owner") {
      throw new ApiError("forbidden", {
        detail: "Only the business's owners can add salons to it",
        hint: "Ask an owner to add it, or start a business of your own with `new`.",
      });
    }
    return member.businessId;
  }
  if (choice === undefined) {
    const owned = (await membershipsOf(tx, userId)).filter((m) => m.role === "owner");
    if (owned.length === 1) return (owned[0] as Membership).businessId;
    if (owned.length > 1) {
      throw new ApiError("conflict", {
        detail: "You own several businesses: say which one the salon is for",
        hint: "Send `businessId`: one from GET /v1/employer/businesses, or `new`. In an older app, add it on the website.",
      });
    }
  }
  const [started] = await tx
    .select({ n: sql<number>`count(*)::int` })
    .from(businesses)
    .where(eq(businesses.createdBy, userId));
  if ((started?.n ?? 0) >= LIMITS.businessesPerAccount) {
    throw new ApiError("conflict", {
      detail: `An account can start up to ${LIMITS.businessesPerAccount} businesses`,
      hint: "Add the salon to one of your businesses, or contact support@salonstaff.com.au for more.",
    });
  }
  return null;
}

/**
 * The business a salon is added to (D-76), as `businessFor` says: one they own, or a new one named
 * after the salon, made here with them as its owner.
 */
export async function businessToAddTo(
  tx: Executor,
  userId: string,
  name: string,
  actor: Actor,
  choice: BusinessChoice = undefined,
): Promise<string> {
  const existing = await businessFor(tx, userId, choice);
  return existing ?? startBusiness(tx, userId, name, actor, userId);
}

/**
 * Makes a business with this person as its owner (D-76). `startedBy` is who it counts against in
 * `LIMITS.businessesPerAccount`: them, or null when staff made it for them.
 */
export async function startBusiness(
  tx: Executor,
  ownerId: string,
  name: string,
  actor: Actor,
  startedBy: string | null,
): Promise<string> {
  const [row] = await tx
    .insert(businesses)
    .values({ name, createdBy: startedBy })
    .returning({ id: businesses.id });
  const businessId = (row as { id: string }).id;
  await recordAudit(tx, actor, {
    action: "business.created",
    targetType: "business",
    targetId: businessId,
    after: { name, ownerId },
  });
  await joinBusiness(
    tx,
    businessId,
    ownerId,
    { role: "owner", salonIds: null, canPay: true },
    actor,
  );
  return businessId;
}

const lastOwner = () =>
  new ApiError("conflict", {
    detail: "A business needs at least one owner",
    hint: "Make someone else an owner first (PATCH /v1/employer/businesses/{businessId}/team/{userId}).",
  });

const noInvite = () =>
  new ApiError("not_found", {
    detail: "Your business has no invite with that ID",
    hint: "List pending invites with GET /v1/employer/businesses/{businessId}/team.",
  });

/** The ID a dry run's invite shows: it isn't saved. */
const NIL_INVITE = "00000000-0000-0000-0000-000000000000";

const notOnTeam = () =>
  new ApiError("not_found", {
    detail: "Nobody with that ID is on your business's team",
    hint: "List the team with GET /v1/employer/businesses/{businessId}/team.",
  });

const photoOf = (row: {
  accountPhotoKey: string | null;
  profileUserId: string | null;
  profilePhotoKey: string | null;
}) => (row.profileUserId ? row.profilePhotoKey : row.accountPhotoKey);

/** Each limited manager's salons, by person. */
async function chosenSalons(tx: Executor, businessId: string, userIds: string[]) {
  const chosen = new Map<string, string[]>();
  if (userIds.length === 0) return chosen;
  const rows = await tx
    .select({ userId: salonMembers.userId, salonId: salonMembers.salonId })
    .from(salonMembers)
    .innerJoin(salons, eq(salons.id, salonMembers.salonId))
    .where(and(eq(salons.businessId, businessId), inArray(salonMembers.userId, userIds)))
    .orderBy(asc(salons.name));
  for (const row of rows) chosen.set(row.userId, [...(chosen.get(row.userId) ?? []), row.salonId]);
  return chosen;
}

export function businessTeam(db: Db, businessId: string) {
  /** Locks the business so two changes can't both remove its last owners. */
  const lockBusiness = (tx: Executor) =>
    tx
      .select({ id: businesses.id })
      .from(businesses)
      .where(eq(businesses.id, businessId))
      .for("update");

  const ownerCount = async (tx: Executor) => {
    const [row] = await tx
      .select({ n: sql<number>`count(*)::int` })
      .from(businessMembers)
      .where(and(eq(businessMembers.businessId, businessId), eq(businessMembers.role, "owner")));
    return row?.n ?? 0;
  };

  return {
    /** Owners first, then by when they joined. */
    async members(): Promise<TeamMember[]> {
      const rows = await db
        .select({
          userId: businessMembers.userId,
          name: users.name,
          email: users.email,
          phoneNumber: users.phoneNumber,
          role: businessMembers.role,
          allSalons: businessMembers.allSalons,
          canPay: businessMembers.canPay,
          joinedAt: businessMembers.createdAt,
          accountPhotoKey: users.photoKey,
          profileUserId: seekerProfiles.userId,
          profilePhotoKey: seekerProfiles.photoKey,
        })
        .from(businessMembers)
        .innerJoin(users, eq(users.id, businessMembers.userId))
        .leftJoin(seekerProfiles, eq(seekerProfiles.userId, businessMembers.userId))
        .where(eq(businessMembers.businessId, businessId))
        .orderBy(sql`${businessMembers.role} = 'owner' desc`, asc(businessMembers.createdAt));
      const limited = rows.filter((r) => !r.allSalons && r.role !== "owner").map((r) => r.userId);
      const chosen = await chosenSalons(db, businessId, limited);
      return rows.map(
        ({ allSalons, accountPhotoKey, profileUserId, profilePhotoKey, ...member }) => ({
          ...member,
          salonIds: allSalons || member.role === "owner" ? null : (chosen.get(member.userId) ?? []),
          photoKey: photoOf({ accountPhotoKey, profileUserId, profilePhotoKey }),
        }),
      );
    },

    /** Invites not yet accepted or expired, newest first. */
    async invites(): Promise<Invite[]> {
      return db
        .select()
        .from(businessInvites)
        .where(
          and(
            eq(businessInvites.businessId, businessId),
            gt(businessInvites.expiresAt, sql`now()`),
          ),
        )
        .orderBy(sql`${businessInvites.createdAt} desc`);
    },

    /**
     * Invites someone by email, with the access they'll have. Replaces an earlier invite to the same
     * address. Returns the one-time `token` for the link the caller emails; only its hash is stored.
     * A dry run makes every check (already on the team, the salons, the day's invites) and returns
     * the invite unsaved, with no token.
     */
    async invite(
      input: { email: string; invitedBy: string } & Access,
      actor: Actor,
      dryRun = false,
    ): Promise<{ invite: Invite; token: string }> {
      const email = input.email.trim().toLowerCase();
      return db.transaction(async (tx) => {
        const [already] = await tx
          .select({ id: users.id })
          .from(businessMembers)
          .innerJoin(users, eq(users.id, businessMembers.userId))
          .where(
            and(eq(businessMembers.businessId, businessId), sql`lower(${users.email}) = ${email}`),
          );
        if (already) {
          throw new ApiError("conflict", {
            detail: "Someone with that email is already on the team",
            hint: "Change what they can do with PATCH /v1/employer/businesses/{businessId}/team/{userId}.",
          });
        }
        const salonIds =
          input.role === "owner" ? null : await checkedSalons(tx, businessId, input.salonIds);
        // Each invite emails someone: a business gets only so many a day. Counted apart from the
        // invites themselves, which go when they're accepted or cancelled.
        const allowed = await codeLimits(tx).allow(
          `invite:${businessId}`,
          { perHour: CONTACT_LIMITS.invitesPerDay, perDay: CONTACT_LIMITS.invitesPerDay },
          !dryRun,
        );
        if (!allowed) {
          throw new ApiError("rate_limited", {
            detail: `A business can invite up to ${CONTACT_LIMITS.invitesPerDay} people a day`,
            hint: "Try again tomorrow.",
          });
        }
        const token = randomToken(24);
        const values = {
          businessId,
          email,
          role: input.role,
          salonIds,
          canPay: input.role === "owner" ? true : input.canPay,
          tokenHash: await sha256Hex(token),
          expiresAt: new Date(Date.now() + INVITE_DAYS * DAY_MS),
          invitedBy: input.invitedBy,
        };
        if (dryRun) {
          return {
            invite: { ...values, id: NIL_INVITE, tokenHash: "", createdAt: new Date() },
            token: "",
          };
        }
        const [row] = await tx
          .insert(businessInvites)
          .values(values)
          .onConflictDoUpdate({
            target: [businessInvites.businessId, businessInvites.email],
            set: { ...values, createdAt: new Date() },
          })
          .returning();
        const invite = row as Invite;
        await recordAudit(tx, actor, {
          action: "business.invite_sent",
          targetType: "business",
          targetId: businessId,
          after: { email, role: input.role, salonIds, canPay: values.canPay },
        });
        return { invite, token };
      });
    },

    /** Cancels an invite. A dry run only checks the business has it. */
    async cancelInvite(inviteId: string, actor: Actor, dryRun = false): Promise<void> {
      if (dryRun) {
        const [found] = await db
          .select({ id: businessInvites.id })
          .from(businessInvites)
          .where(and(eq(businessInvites.id, inviteId), eq(businessInvites.businessId, businessId)));
        if (!found) throw noInvite();
        return;
      }
      await db.transaction(async (tx) => {
        const [row] = await tx
          .delete(businessInvites)
          .where(and(eq(businessInvites.id, inviteId), eq(businessInvites.businessId, businessId)))
          .returning();
        if (!row) throw noInvite();
        await recordAudit(tx, actor, {
          action: "business.invite_cancelled",
          targetType: "business",
          targetId: businessId,
          before: { email: row.email, role: row.role },
        });
      });
    },

    /**
     * Changes what someone can do: their role, the salons they reach, whether they can pay. Left
     * out keeps it. The last owner can't become a manager. A dry run makes the same checks and
     * changes nothing.
     */
    async update(
      userId: string,
      changes: Partial<Access>,
      actor: Actor,
      dryRun = false,
    ): Promise<void> {
      await db.transaction(async (tx) => {
        await lockBusiness(tx);
        const before = await accessOf(tx, businessId, userId);
        if (!before) throw notOnTeam();
        const role = changes.role ?? before.role;
        if (before.role === "owner" && role === "manager" && (await ownerCount(tx)) <= 1) {
          throw lastOwner();
        }
        const next: Access = {
          role,
          salonIds:
            role === "owner"
              ? null
              : changes.salonIds !== undefined
                ? changes.salonIds
                : before.salonIds,
          canPay: role === "owner" ? true : (changes.canPay ?? before.canPay),
        };
        const salonIds = await checkedSalons(tx, businessId, next.salonIds);
        if (dryRun) return;
        await joinBusiness(tx, businessId, userId, { ...next, salonIds }, actor);
      });
    },

    /**
     * Takes someone off the team (or they leave). The last owner can't go. A dry run makes the
     * same checks and changes nothing.
     */
    async remove(userId: string, actor: Actor, dryRun = false): Promise<void> {
      await db.transaction(async (tx) => {
        await lockBusiness(tx);
        const before = await accessOf(tx, businessId, userId);
        if (!before) throw notOnTeam();
        if (before.role === "owner" && (await ownerCount(tx)) <= 1) throw lastOwner();
        if (dryRun) return;
        await tx
          .delete(businessMembers)
          .where(
            and(eq(businessMembers.businessId, businessId), eq(businessMembers.userId, userId)),
          );
        await syncAccess(tx, businessId);
        await recordAudit(tx, actor, {
          action: "business.member_removed",
          targetType: "business",
          targetId: businessId,
          before: { userId, ...before },
        });
      });
    },
  };
}

export type BusinessTeam = ReturnType<typeof businessTeam>;

/** Who reaches one salon: for its jobs' "who hears about applicants" (D-11). */
export function salonTeam(db: Db, salonId: string) {
  return {
    /** Owners first, then by when they joined. */
    async members(): Promise<TeamMember[]> {
      const rows = await db
        .select({
          userId: salonMembers.userId,
          name: users.name,
          email: users.email,
          phoneNumber: users.phoneNumber,
          role: salonMembers.role,
          allSalons: businessMembers.allSalons,
          canPay: businessMembers.canPay,
          joinedAt: salonMembers.createdAt,
          accountPhotoKey: users.photoKey,
          profileUserId: seekerProfiles.userId,
          profilePhotoKey: seekerProfiles.photoKey,
        })
        .from(salonMembers)
        .innerJoin(users, eq(users.id, salonMembers.userId))
        .innerJoin(salons, eq(salons.id, salonMembers.salonId))
        .leftJoin(
          businessMembers,
          and(
            eq(businessMembers.userId, salonMembers.userId),
            eq(businessMembers.businessId, salons.businessId),
          ),
        )
        .leftJoin(seekerProfiles, eq(seekerProfiles.userId, salonMembers.userId))
        .where(eq(salonMembers.salonId, salonId))
        .orderBy(sql`${salonMembers.role} = 'owner' desc`, asc(salonMembers.createdAt));
      return rows.map(
        ({ allSalons, accountPhotoKey, profileUserId, profilePhotoKey, ...member }) => ({
          ...member,
          canPay: member.canPay ?? false,
          salonIds: allSalons === false && member.role !== "owner" ? [salonId] : null,
          photoKey: photoOf({ accountPhotoKey, profileUserId, profilePhotoKey }),
        }),
      );
    },

    /** Of these people, the ones who reach the salon. */
    async onTeam(userIds: string[]): Promise<string[]> {
      if (userIds.length === 0) return [];
      const rows = await db
        .select({ userId: salonMembers.userId })
        .from(salonMembers)
        .where(and(eq(salonMembers.salonId, salonId), inArray(salonMembers.userId, userIds)));
      return rows.map((r) => r.userId);
    },
  };
}

export type SalonTeam = ReturnType<typeof salonTeam>;

const expiredInvite = () =>
  new ApiError("link_expired", {
    detail: "This invite is invalid or has expired",
    hint: "Ask the business's owner to invite you again.",
  });

export function invites(db: Db) {
  const findByToken = async (tx: Executor, token: string, lock = false) => {
    const query = tx
      .select({ invite: businessInvites, business: businesses, invitedBy: users.name })
      .from(businessInvites)
      .innerJoin(businesses, eq(businesses.id, businessInvites.businessId))
      .leftJoin(users, eq(users.id, businessInvites.invitedBy))
      .where(
        and(
          eq(businessInvites.tokenHash, await sha256Hex(token)),
          gt(businessInvites.expiresAt, sql`now()`),
        ),
      );
    const [row] = lock ? await query.for("update", { of: businessInvites }) : await query;
    return row ?? null;
  };

  /** The salons an invite gives, as names, in order: all the business's when it names none. */
  const salonsOfInvite = async (tx: Executor, invite: Invite) =>
    tx
      .select()
      .from(salons)
      .where(
        and(
          eq(salons.businessId, invite.businessId),
          invite.salonIds ? inArray(salons.id, invite.salonIds) : undefined,
        ),
      )
      .orderBy(asc(salons.createdAt));

  return {
    /** What an invite link is for, to show before accepting. */
    async preview(token: string): Promise<{
      invite: Invite;
      business: Business;
      invitedBy: string | null;
      salons: Salon[];
    }> {
      const row = await findByToken(db, token);
      if (!row) throw expiredInvite();
      return { ...row, salons: (await salonsOfInvite(db, row.invite)) as Salon[] };
    },

    /**
     * Accepts an invite as the signed-in salon account: they join the team, with the invite's
     * access added to any they already have (never a step down). The link is used up. Any salon
     * account may accept (the link is what was sent); when its email isn't the one invited, the
     * audit says both and `otherEmail` gives the owners to tell (E-5). An account on another
     * business's team can't (D-76).
     */
    async accept(
      token: string,
      userId: string,
      actor: Actor,
    ): Promise<{
      business: Business;
      /** The first salon it gives them: where to take them. */
      salon: Salon;
      role: SalonRole;
      canPay: boolean;
      /** Set when the account's email isn't the one invited: both, and the owners. */
      otherEmail: { invited: string; acceptedBy: string; owners: Contact[] } | null;
    }> {
      return db.transaction(async (tx) => {
        const row = await findByToken(tx, token, true);
        if (!row) throw expiredInvite();
        const { invite, business } = row;
        const given = (await salonsOfInvite(tx, invite)) as Salon[];
        const first = given[0];
        if (!first) {
          throw new ApiError("conflict", {
            detail: "The salons this invite was for aren't part of the business any more",
            hint: "Ask the business's owner to invite you again.",
          });
        }
        const current = await accessOf(tx, business.id, userId);
        const offered: Access = {
          role: invite.role,
          salonIds: invite.salonIds ? given.map((s) => s.id) : null,
          canPay: invite.canPay,
        };
        // Never a step down: what they had and what the invite gives, whichever is more.
        const role: SalonRole = current?.role === "owner" ? "owner" : offered.role;
        const access: Access = current
          ? {
              role,
              salonIds:
                current.salonIds === null || offered.salonIds === null
                  ? null
                  : [...new Set([...current.salonIds, ...offered.salonIds])],
              canPay: current.canPay || offered.canPay,
            }
          : offered;
        const [account] = await tx
          .select({ email: users.email })
          .from(users)
          .where(eq(users.id, userId));
        const acceptedBy = account?.email ?? "";
        const sameEmail = acceptedBy.trim().toLowerCase() === invite.email;
        await joinBusiness(tx, business.id, userId, access, actor);
        await tx.delete(businessInvites).where(eq(businessInvites.id, invite.id));
        await recordAudit(tx, actor, {
          action: "business.invite_accepted",
          targetType: "business",
          targetId: business.id,
          after: { userId, role, email: invite.email, acceptedBy, sameEmail },
          ...(sameEmail ? {} : { reason: `Accepted by ${acceptedBy}, invited ${invite.email}` }),
        });
        return {
          business,
          salon: first,
          role,
          canPay: role === "owner" || access.canPay,
          otherEmail: sameEmail
            ? null
            : {
                invited: invite.email,
                acceptedBy,
                owners: await businessOwnerContacts(tx, business.id, userId),
              },
        };
      });
    },
  };
}
