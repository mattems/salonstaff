import { createRoute, z } from "@hono/zod-openapi";
import {
  type BusinessTeam,
  businessesFor,
  businessScope,
  type ClaimForOwners,
  claims,
  INVITE_DAYS,
  invites,
  type Membership,
  membershipsOf,
  salonsFor,
  waitingRequestCount,
} from "@salonstaff/db";
import { ApiError, BRAND, encodeId, isStandInEmail, plainLine } from "@salonstaff/shared";
import type { Context } from "hono";
import type { AppEnv } from "../env";
import { userActor } from "../lib/actor";
import { appUrl, notify, sendEmail, tellOwnersAboutClaim } from "../lib/notify";
import { problemResponse } from "../lib/openapi";
import { createRouter } from "../lib/router";
import {
  BusinessSchema,
  errors,
  json,
  jsonBody,
  MySalonSchema,
  OwnerClaimSchema,
  pathParam,
  SalonParams,
  SalonRoleSchema,
  TeamInviteSchema,
  TeamSchema,
} from "../lib/schemas";
import { idFrom, requireBusiness, requireSalon, requireSalonAccount } from "../lib/session";
import {
  freeListingsOf,
  mySalonJson,
  realEmail,
  teamInviteJson,
  teamMemberJson,
} from "../lib/views";

/**
 * Your businesses (D-76): an account can be on several, each with its own team, salons and bill.
 * A business's team is its owners and managers, the salons each reaches, who can pay, and owners'
 * emailed invites. Everyone on the team can see it; owners change it and rename the business.
 * Anyone can leave, except a business's last owner.
 *
 * The per-salon routes (`/v1/employer/salons/{salonId}/team…`, D-11) stay for app builds already
 * out there, and act on the salon's business.
 */
export const teamRoutes = createRouter();

const TAGS = ["Salon"];
const BUSINESS = "/v1/employer/businesses/{businessId}";
const TEAM = `${BUSINESS}/team`;
const SALON_TEAM = "/v1/employer/salons/{salonId}/team";

const userParam = pathParam("userId", "usr_01k6q2x8h4f7tbn3m9vz5cdr0e");
const inviteParam = pathParam("inviteId", "inv_01k6q2x8h4f7tbn3m9vz5cdr0e");
const claimParam = pathParam("claimId", "clm_01k6q2x8h4f7tbn3m9vz5cdr0e");
const TokenParams = z.object({ token: pathParam("token", "q2f…") });
const BusinessParams = z.object({
  businessId: pathParam("businessId", "biz_01k6q2x8h4f7tbn3m9vz5cdr0e"),
});

const TEAM_HINT = "List the team with GET /v1/employer/businesses/{businessId}/team.";
const memberIdFrom = (value: string) => idFrom("user", value, "team member", TEAM_HINT);

const roleLabel = (role: "owner" | "manager") => (role === "owner" ? "an owner" : "a manager");

/** Someone's place on a business's team, from either kind of route. */
interface OnTeam {
  session: { user: { id: string; name: string } };
  membership: Pick<Membership, "businessId" | "role">;
  team: BusinessTeam;
  actor: ReturnType<typeof userActor>;
}

/** The business's team, through one of its salons (the routes for older app builds). */
async function viaSalon(
  c: Context<AppEnv>,
  salonId: string,
  need: "manager" | "owner" = "manager",
): Promise<OnTeam & { salonId: string }> {
  const found = await requireSalon(c, salonId, need);
  return {
    session: found.session,
    membership: { businessId: found.businessRow.id, role: found.role },
    team: found.businessTeam,
    actor: found.actor,
    salonId: found.salon.id,
  };
}

/** A claim waiting for the business's owners (D-62), as the team page shows it. */
const ownerClaimJson = ({ claim, claimant, salon }: ClaimForOwners) => ({
  id: encodeId("claim", claim.id),
  name: claim.contactName || claimant.name,
  email: realEmail(claimant.email),
  phone: claim.phone,
  salon: { id: encodeId("salon", salon.id), name: salon.name },
  createdAt: claim.createdAt.toISOString(),
});

/**
 * The team as `TeamSchema` has it: claims waiting for owners only for an owner. With `salonId`
 * (the routes for older app builds), only the people who reach that salon and its claims.
 */
async function teamJson(c: Context<AppEnv>, found: OnTeam, salonId?: string) {
  const { team, session, membership } = found;
  const data = claims(await c.get("db")());
  const [members, pending, asking] = await Promise.all([
    team.members(),
    team.invites(),
    membership.role !== "owner"
      ? []
      : salonId
        ? data.waitingForOwners(salonId)
        : data.waitingForBusiness(membership.businessId),
  ]);
  const shown = salonId
    ? members.filter((m) => m.salonIds === null || m.salonIds.includes(salonId))
    : members;
  return {
    members: shown.map((m) => teamMemberJson(c.env, m, session.user.id)),
    invites: pending.map(teamInviteJson),
    claims: asking.map(ownerClaimJson),
  };
}

/** Salon IDs from the request, decoded. Null stays null (every salon). */
function salonIdsFrom(values: string[] | null | undefined): string[] | null | undefined {
  if (values === undefined || values === null) return values;
  return values.map((value) =>
    idFrom("salon", value, "salon", "Use salon IDs from GET /v1/employer/salons."),
  );
}

const SalonIdsBody = z
  .array(z.string())
  .max(500)
  .nullable()
  .openapi({
    description:
      "For a manager: the salons they'll reach (IDs from GET /v1/employer/salons). Null: every salon, including ones added later. Owners always reach every salon.",
    example: ["sln_01k6q2x8h4f7tbn3m9vz5cdr0e"],
  });

const CanPayBody = z.boolean().openapi({
  description:
    "For a manager: they can pay with the business's card. Owners always can. Without it they ask an owner to pay.",
});

// ---------------------------------------------------------------------------
// The business
// ---------------------------------------------------------------------------

async function businessJson(
  c: Context<AppEnv>,
  found: Awaited<ReturnType<typeof requireBusiness>>,
) {
  const { membership, business, canPay, session } = found;
  const db = await c.get("db")();
  const [row, theirSalons, waiting, mine] = await Promise.all([
    business.get(),
    business.salons(),
    canPay ? waitingRequestCount(db, membership.businessId) : Promise.resolve(0),
    canPay ? Promise.resolve([]) : business.waitingRequests(),
  ]);
  const reach =
    membership.allSalons || membership.role === "owner"
      ? null
      : (await salonsFor(db).ofUser(session.user.id))
          .filter((m) => m.salon.businessId === membership.businessId)
          .map((m) => encodeId("salon", m.salon.id));
  return {
    id: encodeId("business", row.id),
    name: row.name,
    role: membership.role,
    canPay,
    salonIds: reach,
    salons: theirSalons.length,
    listingCredits: row.listingCredits,
    freeUntil: row.freeUntil?.toISOString() ?? null,
    waitingRequests: canPay
      ? waiting
      : mine.filter((r) => r.requestedBy?.userId === session.user.id).length,
  };
}

teamRoutes.openapi(
  createRoute({
    method: "get",
    path: "/v1/employer/businesses",
    summary: "Your businesses",
    description:
      "Every business you're on the team of (D-76), the first you joined first: an account can be on several, each with its own salons, team and bill. Each has your role in it and whether you can pay, the salons you reach, its listings left and free period, and how many requests to pay are waiting. Empty before you add or claim a salon, or join a team.",
    tags: TAGS,
    responses: {
      200: json(
        z.object({ items: z.array(BusinessSchema) }).openapi("Businesses"),
        "Your businesses",
      ),
      401: errors[401],
    },
  }),
  async (c) => {
    const session = await requireSalonAccount(c);
    const db = await c.get("db")();
    const mine = await membershipsOf(db, session.user.id);
    const items = await Promise.all(
      mine.map(async (m) =>
        businessJson(c, await requireBusiness(c, encodeId("business", m.businessId))),
      ),
    );
    return c.json({ items }, 200);
  },
);

teamRoutes.openapi(
  createRoute({
    method: "get",
    path: BUSINESS,
    summary: "One of your businesses",
    description:
      "Its name, your role in it and whether you can pay, the salons you reach, its listings left and free period, and how many requests to pay are waiting (D-76).",
    tags: TAGS,
    request: { params: BusinessParams },
    responses: {
      200: json(BusinessSchema, "The business"),
      401: errors[401],
      404: problemResponse("You're not on a business with that ID"),
    },
  }),
  async (c) =>
    c.json(await businessJson(c, await requireBusiness(c, c.req.valid("param").businessId)), 200),
);

teamRoutes.openapi(
  createRoute({
    method: "patch",
    path: BUSINESS,
    summary: "Rename your business",
    description:
      "Owners only. What invoices and invites are made out to. A business named after its only salon follows that salon's name until it's renamed here.",
    tags: TAGS,
    request: {
      params: BusinessParams,
      ...jsonBody(z.object({ name: z.string().trim().min(2).max(120) }).openapi("BusinessChanges")),
    },
    responses: {
      200: json(BusinessSchema, "The business"),
      400: errors[400],
      401: errors[401],
      403: problemResponse("Only owners rename the business"),
      404: problemResponse("You're not on a business with that ID"),
    },
  }),
  async (c) => {
    const found = await requireBusiness(c, c.req.valid("param").businessId, "owner");
    const { name } = c.req.valid("json");
    if (c.get("dryRun")) return c.json({ ...(await businessJson(c, found)), name }, 200);
    await found.business.rename(name, found.actor);
    return c.json(await businessJson(c, found), 200);
  },
);

// ---------------------------------------------------------------------------
// The team: handlers shared by the business's routes and the per-salon ones
// ---------------------------------------------------------------------------

async function invite(
  c: Context<AppEnv>,
  found: OnTeam,
  input: { email: string; role: "owner" | "manager"; salonIds: string[] | null; canPay: boolean },
) {
  const { team, session, actor, membership } = found;
  const { invite: made, token } = await team.invite(
    { ...input, invitedBy: session.user.id },
    actor,
    c.get("dryRun"),
  );
  // A dry run makes every check, and sends and saves nothing.
  if (c.get("dryRun")) return teamInviteJson(made);
  const db = await c.get("db")();
  const business = await businessesFor(db).byId(membership.businessId);
  const name = business?.name ?? "a business";
  const theirSalons = await businessScope(db, membership.businessId).salons();
  const reach =
    made.salonIds && theirSalons.length > 1
      ? ` at ${theirSalons
          .filter((s) => made.salonIds?.includes(s.id))
          .map((s) => plainLine(s.name))
          .join(", ")}`
      : "";
  const url = new URL(appUrl(c, "/invite"));
  url.searchParams.set("token", token);
  const from = session.user.name || "The owner";
  sendEmail(c, made.email, {
    subject: `Join ${name} on ${BRAND.name}`,
    title: `${from} invited you to ${name}`,
    body: `Join ${plainLine(name)} on ${BRAND.name} as ${roleLabel(made.role)}${reach} to post jobs and look after applicants${made.role === "owner" ? ", and run its salons, team and billing" : made.canPay ? ", and pay for jobs" : ""}. The link lasts ${INVITE_DAYS} days.`,
    action: "Accept the invite",
    url: url.toString(),
    footer: "If you didn't expect this, ignore this email: nothing changes.",
  });
  return teamInviteJson(made);
}

async function answerClaim(
  c: Context<AppEnv>,
  found: OnTeam,
  claimParam: string,
  answer: "approve" | "decline",
  salonId?: string,
) {
  const { session, actor, membership } = found;
  const claimId = idFrom("claim", claimParam, "claim", TEAM_HINT);
  const data = claims(await c.get("db")());
  const waiting = salonId
    ? await data.waitingForOwners(salonId)
    : await data.waitingForBusiness(membership.businessId);
  const asked = waiting.find((w) => w.claim.id === claimId);
  if (!asked) {
    throw new ApiError("not_found", {
      detail: "Nobody is asking to be an owner with that claim ID",
      hint: TEAM_HINT,
    });
  }
  const answered = ownerClaimJson(asked);
  if (c.get("dryRun")) return answered;
  const decision = await data.ownersDecide(claimId, session.user.id, answer === "approve", actor);
  const salon = decision.salon;
  const name = plainLine(salon.name);
  if (answer === "approve") {
    notify(c, decision.contact, {
      subject: `You're now an owner of ${name} on ${BRAND.name}`,
      title: `Your claim for ${name} was approved`,
      body: "One of its owners said yes. You can now run the salon on Salon Staff.",
      action: "Open your salon",
      url: appUrl(c, `/employer/${encodeId("salon", salon.id)}`),
    });
    tellOwnersAboutClaim(
      c,
      decision.otherOwners.filter((owner) => owner.userId !== session.user.id),
      salon,
      decision.claim.contactName,
    );
  } else {
    notify(c, decision.contact, {
      subject: `Your claim for ${name} wasn't approved`,
      title: `Your claim for ${name} wasn't approved`,
      body: "One of the salon's owners said no. If you think that's wrong, contact support@salonstaff.com.au.",
      action: "Add your salon",
      url: appUrl(c, "/employer/onboarding"),
    });
  }
  return answered;
}

async function removeMember(c: Context<AppEnv>, found: OnTeam, userParam: string) {
  const { team, session, membership, actor } = found;
  const userId = memberIdFrom(userParam);
  if (userId !== session.user.id && membership.role !== "owner") {
    throw new ApiError("forbidden", {
      detail: "Only the business's owners can take other people off the team",
      hint: "You can leave yourself: use your own `userId`.",
    });
  }
  await team.remove(userId, actor, c.get("dryRun"));
}

const NewInviteBody = z
  .object({
    email: z.string().trim().toLowerCase().email().max(254),
    role: SalonRoleSchema,
    salonIds: SalonIdsBody.default(null),
    canPay: CanPayBody.default(false),
  })
  .openapi("NewInvite");

const MemberChangesBody = z
  .object({
    role: SalonRoleSchema.optional(),
    salonIds: SalonIdsBody.optional(),
    canPay: CanPayBody.optional(),
  })
  .openapi("MemberChanges");

// ---------------------------------------------------------------------------
// The team
// ---------------------------------------------------------------------------

teamRoutes.openapi(
  createRoute({
    method: "get",
    path: TEAM,
    summary: "A business's team",
    description:
      "Its owners and managers (with the salons each reaches and whether they can pay), invites not yet accepted, and (for owners) people asking to be owners of one of its salons (D-62). Owners run the salons' details, the team and billing, and can always pay; managers handle jobs and applicants at the salons they reach.",
    tags: TAGS,
    request: { params: BusinessParams },
    responses: {
      200: json(TeamSchema, "The team"),
      401: errors[401],
      404: problemResponse("You're not on a business with that ID"),
    },
  }),
  async (c) =>
    c.json(await teamJson(c, await requireBusiness(c, c.req.valid("param").businessId)), 200),
);

teamRoutes.openapi(
  createRoute({
    method: "post",
    path: `${TEAM}/invites`,
    summary: "Invite someone to the team",
    description: `Owners only. Emails them a link that lasts ${INVITE_DAYS} days; they sign in or sign up with a salon's account and accept it. A manager reaches the salons in \`salonIds\` (null: all of them) and pays only with \`canPay\`. Inviting the same address again replaces the earlier invite. Someone on other businesses' teams can join this one too.`,
    tags: TAGS,
    request: { params: BusinessParams, ...jsonBody(NewInviteBody) },
    responses: {
      201: json(TeamInviteSchema, "The invite"),
      400: errors[400],
      401: errors[401],
      403: problemResponse("Only owners invite people"),
      404: problemResponse("Not one of your business's salons"),
      409: problemResponse("They're already on the team"),
    },
  }),
  async (c) => {
    const found = await requireBusiness(c, c.req.valid("param").businessId, "owner");
    const input = c.req.valid("json");
    const salonIds = salonIdsFrom(input.salonIds) ?? null;
    return c.json(await invite(c, found, { ...input, salonIds }), 201);
  },
);

teamRoutes.openapi(
  createRoute({
    method: "delete",
    path: `${TEAM}/invites/{inviteId}`,
    summary: "Cancel an invite",
    description: "Owners only. The emailed link stops working.",
    tags: TAGS,
    request: { params: BusinessParams.extend({ inviteId: inviteParam }) },
    responses: {
      200: json(z.object({ cancelled: z.literal(true) }).openapi("InviteCancelled"), "Gone"),
      401: errors[401],
      403: problemResponse("Only owners cancel invites"),
      404: errors[404],
    },
  }),
  async (c) => {
    const { team, actor } = await requireBusiness(c, c.req.valid("param").businessId, "owner");
    const id = idFrom("invite", c.req.valid("param").inviteId, "invite", TEAM_HINT);
    await team.cancelInvite(id, actor, c.get("dryRun"));
    return c.json({ cancelled: true as const }, 200);
  },
);

teamRoutes.openapi(
  createRoute({
    method: "patch",
    path: `${TEAM}/{userId}`,
    summary: "Change what someone can do",
    description:
      "Owners only. Their role, the salons a manager reaches (`salonIds`, null for all) and whether they can pay (`canPay`). Left out keeps it. A business keeps at least one owner.",
    tags: TAGS,
    request: {
      params: BusinessParams.extend({ userId: userParam }),
      ...jsonBody(MemberChangesBody),
    },
    responses: {
      200: json(TeamSchema, "The team"),
      400: errors[400],
      401: errors[401],
      403: problemResponse("Only owners change what people can do"),
      404: errors[404],
      409: problemResponse("That would leave the business without an owner"),
    },
  }),
  async (c) => {
    const found = await requireBusiness(c, c.req.valid("param").businessId, "owner");
    const userId = memberIdFrom(c.req.valid("param").userId);
    const { role, salonIds, canPay } = c.req.valid("json");
    const changes = {
      ...(role ? { role } : {}),
      ...(salonIds !== undefined ? { salonIds: salonIdsFrom(salonIds) ?? null } : {}),
      ...(canPay !== undefined ? { canPay } : {}),
    };
    await found.team.update(userId, changes, found.actor, c.get("dryRun"));
    return c.json(await teamJson(c, found), 200);
  },
);

teamRoutes.openapi(
  createRoute({
    method: "delete",
    path: `${TEAM}/{userId}`,
    summary: "Take someone off the team, or leave",
    description:
      "Owners can take anyone off; anyone can take themselves off (leave). A business's last owner can't go: make someone else an owner first.",
    tags: TAGS,
    request: { params: BusinessParams.extend({ userId: userParam }) },
    responses: {
      200: json(z.object({ removed: z.literal(true) }).openapi("MemberRemoved"), "Gone"),
      401: errors[401],
      403: problemResponse("Only owners take other people off"),
      404: errors[404],
      409: problemResponse("That would leave the business without an owner"),
    },
  }),
  async (c) => {
    const { businessId, userId } = c.req.valid("param");
    await removeMember(c, await requireBusiness(c, businessId), userId);
    return c.json({ removed: true as const }, 200);
  },
);

for (const answer of ["approve", "decline"] as const) {
  teamRoutes.openapi(
    createRoute({
      method: "post",
      path: `${TEAM}/claims/{claimId}/${answer}`,
      summary: answer === "approve" ? "Approve someone asking to be an owner" : "Decline a claim",
      description:
        answer === "approve"
          ? "Owners only (D-62). They become an owner of the business (every salon, the team and billing, D-76), and are told, as are its other owners."
          : "Owners only (D-62). They're told one of the salon's owners said no.",
      tags: TAGS,
      request: { params: BusinessParams.extend({ claimId: claimParam }) },
      responses: {
        200: json(OwnerClaimSchema, "The claim, answered"),
        401: errors[401],
        403: problemResponse("Only owners answer claims"),
        404: errors[404],
        409: problemResponse("It isn't waiting for an answer any more"),
      },
    }),
    async (c) => {
      const { businessId, claimId } = c.req.valid("param");
      const found = await requireBusiness(c, businessId, "owner");
      return c.json(await answerClaim(c, found, claimId, answer), 200);
    },
  );
}

// ---------------------------------------------------------------------------
// The same, through one salon: for app builds from before D-76
// ---------------------------------------------------------------------------

const OLD =
  "Kept for app builds from before D-76; use the matching /v1/employer/businesses/{businessId}/team route.";

teamRoutes.openapi(
  createRoute({
    method: "get",
    path: SALON_TEAM,
    summary: "Who reaches a salon",
    description:
      "The people of its business who reach the salon (D-76): who a job's `notifyUserIds` can name. Also the business's invites, and (for owners) claims on the salon, for app builds from before D-76; the whole team is GET /v1/employer/businesses/{businessId}/team.",
    tags: TAGS,
    request: { params: SalonParams },
    responses: { 200: json(TeamSchema, "The team"), 401: errors[401], 404: errors[404] },
  }),
  async (c) => {
    const found = await viaSalon(c, c.req.valid("param").salonId);
    return c.json(await teamJson(c, found, found.salonId), 200);
  },
);

for (const answer of ["approve", "decline"] as const) {
  teamRoutes.openapi(
    createRoute({
      method: "post",
      path: `${SALON_TEAM}/claims/{claimId}/${answer}`,
      summary: answer === "approve" ? "Approve someone asking to be an owner" : "Decline a claim",
      description: `Owners only. ${OLD}`,
      tags: TAGS,
      deprecated: true,
      request: { params: SalonParams.extend({ claimId: claimParam }) },
      responses: {
        200: json(OwnerClaimSchema, "The claim, answered"),
        401: errors[401],
        403: problemResponse("Only owners answer claims"),
        404: errors[404],
        409: problemResponse("It isn't waiting for an answer any more"),
      },
    }),
    async (c) => {
      const params = c.req.valid("param");
      const found = await viaSalon(c, params.salonId, "owner");
      return c.json(await answerClaim(c, found, params.claimId, answer, found.salonId), 200);
    },
  );
}

teamRoutes.openapi(
  createRoute({
    method: "post",
    path: `${SALON_TEAM}/invites`,
    summary: "Invite someone to the team",
    description: `Owners only. An owner reaches every salon of the business; a manager this salon (every salon when the business has one), and can't pay. ${OLD}`,
    tags: TAGS,
    deprecated: true,
    request: {
      params: SalonParams,
      ...jsonBody(
        z
          .object({
            email: z.string().trim().toLowerCase().email().max(254),
            role: SalonRoleSchema,
          })
          .openapi("NewSalonInvite"),
      ),
    },
    responses: {
      201: json(TeamInviteSchema, "The invite"),
      400: errors[400],
      401: errors[401],
      403: problemResponse("Only owners invite people"),
      404: errors[404],
      409: problemResponse("They're already on the team"),
    },
  }),
  async (c) => {
    const found = await viaSalon(c, c.req.valid("param").salonId, "owner");
    const { email, role } = c.req.valid("json");
    const theirSalons = await businessScope(
      await c.get("db")(),
      found.membership.businessId,
    ).salons();
    const salonIds = role === "owner" || theirSalons.length === 1 ? null : [found.salonId];
    return c.json(await invite(c, found, { email, role, salonIds, canPay: false }), 201);
  },
);

teamRoutes.openapi(
  createRoute({
    method: "delete",
    path: `${SALON_TEAM}/invites/{inviteId}`,
    summary: "Cancel an invite",
    description: `Owners only. ${OLD}`,
    tags: TAGS,
    deprecated: true,
    request: { params: SalonParams.extend({ inviteId: inviteParam }) },
    responses: {
      200: json(z.object({ cancelled: z.literal(true) }), "Gone"),
      401: errors[401],
      403: problemResponse("Only owners cancel invites"),
      404: errors[404],
    },
  }),
  async (c) => {
    const params = c.req.valid("param");
    const { team, actor } = await viaSalon(c, params.salonId, "owner");
    const id = idFrom("invite", params.inviteId, "invite", TEAM_HINT);
    await team.cancelInvite(id, actor, c.get("dryRun"));
    return c.json({ cancelled: true as const }, 200);
  },
);

teamRoutes.openapi(
  createRoute({
    method: "patch",
    path: `${SALON_TEAM}/{userId}`,
    summary: "Change someone's role",
    description: `Owners only. Their role in the business. ${OLD}`,
    tags: TAGS,
    deprecated: true,
    request: {
      params: SalonParams.extend({ userId: userParam }),
      ...jsonBody(z.object({ role: SalonRoleSchema }).openapi("RoleChange")),
    },
    responses: {
      200: json(TeamSchema, "The team"),
      400: errors[400],
      401: errors[401],
      403: problemResponse("Only owners change roles"),
      404: errors[404],
      409: problemResponse("That would leave the business without an owner"),
    },
  }),
  async (c) => {
    const params = c.req.valid("param");
    const found = await viaSalon(c, params.salonId, "owner");
    const userId = memberIdFrom(params.userId);
    await found.team.update(
      userId,
      { role: c.req.valid("json").role },
      found.actor,
      c.get("dryRun"),
    );
    return c.json(await teamJson(c, found, found.salonId), 200);
  },
);

teamRoutes.openapi(
  createRoute({
    method: "delete",
    path: `${SALON_TEAM}/{userId}`,
    summary: "Take someone off the team, or leave",
    description: `Off the business's team. ${OLD}`,
    tags: TAGS,
    deprecated: true,
    request: { params: SalonParams.extend({ userId: userParam }) },
    responses: {
      200: json(z.object({ removed: z.literal(true) }), "Gone"),
      401: errors[401],
      403: problemResponse("Only owners take other people off"),
      404: errors[404],
      409: problemResponse("That would leave the business without an owner"),
    },
  }),
  async (c) => {
    const params = c.req.valid("param");
    await removeMember(c, await viaSalon(c, params.salonId), params.userId);
    return c.json({ removed: true as const }, 200);
  },
);

// ---------------------------------------------------------------------------
// Opening an invite link
// ---------------------------------------------------------------------------

teamRoutes.openapi(
  createRoute({
    method: "get",
    path: "/v1/invites/{token}",
    summary: "What an invite is for",
    description:
      "The business, the salons and the role an emailed invite link offers, to show before accepting. `salon` is the first of `salons`.",
    tags: TAGS,
    request: { params: TokenParams },
    responses: {
      200: json(
        z
          .object({
            business: z.object({ name: z.string() }),
            salon: z.object({ name: z.string(), suburb: z.string(), state: z.string() }),
            salons: z
              .array(z.object({ name: z.string(), suburb: z.string(), state: z.string() }))
              .openapi({ description: "The salons they'll reach." }),
            allSalons: z
              .boolean()
              .openapi({ description: "Every salon of the business, including ones added later." }),
            role: SalonRoleSchema,
            canPay: z.boolean(),
            invitedBy: z.string().nullable(),
            email: z.string(),
            expiresAt: z.string(),
          })
          .openapi("InvitePreview"),
        "The invite",
      ),
      400: problemResponse("The link is invalid or has expired"),
    },
  }),
  async (c) => {
    const row = await invites(await c.get("db")()).preview(c.req.valid("param").token);
    const place = (s: { name: string; suburb: string; state: string }) => ({
      name: s.name,
      suburb: s.suburb,
      state: s.state,
    });
    const first = row.salons[0];
    return c.json(
      {
        business: { name: row.business.name },
        salon: first ? place(first) : { name: row.business.name, suburb: "", state: "" },
        salons: row.salons.map(place),
        allSalons: row.invite.role === "owner" || row.invite.salonIds === null,
        role: row.invite.role,
        canPay: row.invite.role === "owner" || row.invite.canPay,
        invitedBy: row.invitedBy || null,
        email: row.invite.email,
        expiresAt: row.invite.expiresAt.toISOString(),
      },
      200,
    );
  },
);

teamRoutes.openapi(
  createRoute({
    method: "post",
    path: "/v1/invites/{token}/accept",
    summary: "Accept an invite",
    description:
      "Sign in first, with a salon's account (D-61): a job seeker's account is refused, as job seekers have their own. You join the business's team with what the invite gives, added to anything you had there (D-76), alongside any other businesses you're on. The link is then used up. Returns the first salon it gives you.",
    tags: TAGS,
    request: { params: TokenParams },
    responses: {
      200: json(MySalonSchema, "The first salon you reach"),
      400: problemResponse("The link is invalid or has expired"),
      401: errors[401],
      409: problemResponse("The salons it was for aren't the business's any more"),
    },
  }),
  async (c) => {
    const session = await requireSalonAccount(c);
    if (c.get("dryRun")) {
      throw new ApiError("validation_failed", {
        detail: "An invite link can't be tried out",
        hint: "Send the request without dry_run to accept the invite.",
      });
    }
    const db = await c.get("db")();
    const { business, salon, role, otherEmail } = await invites(db).accept(
      c.req.valid("param").token,
      session.user.id,
      userActor(c, session.user.id),
    );
    // Anyone with the link may accept it; when it wasn't the address invited, the owners hear so.
    if (otherEmail) {
      const joined = isStandInEmail(otherEmail.acceptedBy)
        ? "an account with no email address"
        : otherEmail.acceptedBy;
      for (const owner of otherEmail.owners) {
        notify(c, owner, {
          subject: `Someone joined ${business.name} with a different email`,
          title: `${otherEmail.invited}'s invite was accepted by ${joined}`,
          body: `The invite to ${plainLine(business.name)} you sent to ${otherEmail.invited} was accepted by ${joined}, as ${roleLabel(role)}. Invite links work with whichever account opens them. If that isn't who you meant, take them off the team.`,
          action: "See your team",
          url: appUrl(c, `/employer/team?business=${encodeId("business", business.id)}`),
        });
      }
    }
    const mine = await salonsFor(db).membership(session.user.id, salon.id);
    if (!mine) throw new Error("An accepted invite reaches its first salon");
    return c.json(mySalonJson(c.env, await freeListingsOf(c), mine), 200);
  },
);
