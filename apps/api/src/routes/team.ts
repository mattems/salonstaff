import { createRoute, z } from "@hono/zod-openapi";
import { type ClaimForOwners, claims, INVITE_DAYS, invites } from "@salonstaff/db";
import { ApiError, BRAND, encodeId, isStandInEmail, plainLine } from "@salonstaff/shared";
import type { Context } from "hono";
import type { AppEnv } from "../env";
import { userActor } from "../lib/actor";
import { appUrl, notify, sendEmail, tellOwnersAboutClaim } from "../lib/notify";
import { problemResponse } from "../lib/openapi";
import { createRouter } from "../lib/router";
import {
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
import { idFrom, requireSalon, requireSalonAccount } from "../lib/session";
import {
  freeListingsOf,
  mySalonJson,
  realEmail,
  teamInviteJson,
  teamMemberJson,
} from "../lib/views";

/**
 * A salon's team (D-11): owners and managers, and owners' emailed invites. Everyone on the team can
 * see it; owners change it. Anyone can leave, except a salon's last owner.
 */
export const teamRoutes = createRouter();

const TAGS = ["Salon"];
const TEAM = "/v1/employer/salons/{salonId}/team";

const MemberParams = SalonParams.extend({
  userId: pathParam("userId", "usr_01k6q2x8h4f7tbn3m9vz5cdr0e"),
});
const InviteParams = SalonParams.extend({
  inviteId: pathParam("inviteId", "inv_01k6q2x8h4f7tbn3m9vz5cdr0e"),
});
const TokenParams = z.object({ token: pathParam("token", "q2f…") });
const ClaimParams = SalonParams.extend({
  claimId: pathParam("claimId", "clm_01k6q2x8h4f7tbn3m9vz5cdr0e"),
});

const TEAM_HINT = `List the team with GET ${TEAM}.`;
const memberIdFrom = (value: string) => idFrom("user", value, "team member", TEAM_HINT);

const roleLabel = (role: "owner" | "manager") => (role === "owner" ? "an owner" : "a manager");

/** A claim waiting for the salon's owners (D-62), as the team page shows it. */
const ownerClaimJson = ({ claim, claimant }: ClaimForOwners) => ({
  id: encodeId("claim", claim.id),
  name: claim.contactName || claimant.name,
  email: realEmail(claimant.email),
  phone: claim.phone,
  createdAt: claim.createdAt.toISOString(),
});

/** The team as `TeamSchema` has it: claims waiting for owners only for an owner. */
async function teamJson(c: Context<AppEnv>, found: Awaited<ReturnType<typeof requireSalon>>) {
  const { team, session, salon, role } = found;
  const [members, pending, asking] = await Promise.all([
    team.members(),
    team.invites(),
    role === "owner" ? claims(await c.get("db")()).waitingForOwners(salon.id) : [],
  ]);
  return {
    members: members.map((m) => teamMemberJson(c.env, m, session.user.id)),
    invites: pending.map(teamInviteJson),
    claims: asking.map(ownerClaimJson),
  };
}

teamRoutes.openapi(
  createRoute({
    method: "get",
    path: TEAM,
    summary: "A salon's team",
    description:
      "Its owners and managers, invites not yet accepted, and (for owners) people asking to be owners (D-62). Owners change the salon's details, billing and team; managers handle jobs and applicants.",
    tags: TAGS,
    request: { params: SalonParams },
    responses: { 200: json(TeamSchema, "The team"), 401: errors[401], 404: errors[404] },
  }),
  async (c) => {
    const found = await requireSalon(c, c.req.valid("param").salonId);
    return c.json(await teamJson(c, found), 200);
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
          ? "Owners only (D-62). They become an owner of the salon, and are told, as are its other owners."
          : "Owners only (D-62). They're told one of the salon's owners said no.",
      tags: TAGS,
      request: { params: ClaimParams },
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
      const { salon, session, actor } = await requireSalon(c, params.salonId, "owner");
      const claimId = idFrom("claim", params.claimId, "claim", TEAM_HINT);
      const data = claims(await c.get("db")());
      const found = (await data.waitingForOwners(salon.id)).find((w) => w.claim.id === claimId);
      if (!found) {
        throw new ApiError("not_found", {
          detail: "Nobody is asking to be an owner with that claim ID",
          hint: TEAM_HINT,
        });
      }
      const answered = ownerClaimJson(found);
      if (c.get("dryRun")) return c.json(answered, 200);
      const decision = await data.ownersDecide(
        claimId,
        session.user.id,
        answer === "approve",
        actor,
      );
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
      return c.json(answered, 200);
    },
  );
}

teamRoutes.openapi(
  createRoute({
    method: "post",
    path: `${TEAM}/invites`,
    summary: "Invite someone to the team",
    description: `Owners only. Emails them a link that lasts ${INVITE_DAYS} days; they sign in or sign up however they like and accept it. Inviting the same address again replaces the earlier invite.`,
    tags: TAGS,
    request: {
      params: SalonParams,
      ...jsonBody(
        z
          .object({
            email: z.string().trim().toLowerCase().email().max(254),
            role: SalonRoleSchema,
          })
          .openapi("NewInvite"),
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
    const { team, salon, session, actor } = await requireSalon(
      c,
      c.req.valid("param").salonId,
      "owner",
    );
    const input = c.req.valid("json");
    const { invite, token } = await team.invite(
      { email: input.email, role: input.role, invitedBy: session.user.id },
      actor,
      c.get("dryRun"),
    );
    // A dry run makes every check, and sends and saves nothing.
    if (c.get("dryRun")) return c.json(teamInviteJson(invite), 201);
    const url = new URL(appUrl(c, "/invite"));
    url.searchParams.set("token", token);
    const from = session.user.name || "The owner";
    sendEmail(c, invite.email, {
      subject: `Join ${salon.name} on ${BRAND.name}`,
      title: `${from} invited you to ${salon.name}`,
      body: `Join ${plainLine(salon.name)} on ${BRAND.name} as ${roleLabel(invite.role)} to post jobs and look after applicants${invite.role === "owner" ? ", and run the salon's details, billing and team" : ""}. The link lasts ${INVITE_DAYS} days.`,
      action: "Accept the invite",
      url: url.toString(),
      footer: "If you didn't expect this, ignore this email: nothing changes.",
    });
    return c.json(teamInviteJson(invite), 201);
  },
);

teamRoutes.openapi(
  createRoute({
    method: "delete",
    path: `${TEAM}/invites/{inviteId}`,
    summary: "Cancel an invite",
    description: "Owners only. The emailed link stops working.",
    tags: TAGS,
    request: { params: InviteParams },
    responses: {
      200: json(z.object({ cancelled: z.literal(true) }).openapi("InviteCancelled"), "Gone"),
      401: errors[401],
      403: problemResponse("Only owners cancel invites"),
      404: errors[404],
    },
  }),
  async (c) => {
    const params = c.req.valid("param");
    const { team, actor } = await requireSalon(c, params.salonId, "owner");
    const id = idFrom("invite", params.inviteId, "invite", TEAM_HINT);
    await team.cancelInvite(id, actor, c.get("dryRun"));
    return c.json({ cancelled: true as const }, 200);
  },
);

teamRoutes.openapi(
  createRoute({
    method: "patch",
    path: `${TEAM}/{userId}`,
    summary: "Change someone's role",
    description: "Owners only. A salon keeps at least one owner.",
    tags: TAGS,
    request: {
      params: MemberParams,
      ...jsonBody(z.object({ role: SalonRoleSchema }).openapi("RoleChange")),
    },
    responses: {
      200: json(TeamSchema, "The team"),
      400: errors[400],
      401: errors[401],
      403: problemResponse("Only owners change roles"),
      404: errors[404],
      409: problemResponse("That would leave the salon without an owner"),
    },
  }),
  async (c) => {
    const params = c.req.valid("param");
    const found = await requireSalon(c, params.salonId, "owner");
    const userId = memberIdFrom(params.userId);
    await found.team.setRole(userId, c.req.valid("json").role, found.actor, c.get("dryRun"));
    return c.json(await teamJson(c, found), 200);
  },
);

teamRoutes.openapi(
  createRoute({
    method: "delete",
    path: `${TEAM}/{userId}`,
    summary: "Take someone off the team, or leave",
    description:
      "Owners can take anyone off; anyone can take themselves off (leave). A salon's last owner can't go: make someone else an owner first.",
    tags: TAGS,
    request: { params: MemberParams },
    responses: {
      200: json(z.object({ removed: z.literal(true) }).openapi("MemberRemoved"), "Gone"),
      401: errors[401],
      403: problemResponse("Only owners take other people off"),
      404: errors[404],
      409: problemResponse("That would leave the salon without an owner"),
    },
  }),
  async (c) => {
    const params = c.req.valid("param");
    const { team, session, role, actor } = await requireSalon(c, params.salonId);
    const userId = memberIdFrom(params.userId);
    if (userId !== session.user.id && role !== "owner") {
      throw new ApiError("forbidden", {
        detail: "Only the salon's owners can take other people off the team",
        hint: "You can leave yourself: use your own `userId`.",
      });
    }
    await team.remove(userId, actor, c.get("dryRun"));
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
    description: "The salon and role an emailed invite link offers, to show before accepting.",
    tags: TAGS,
    request: { params: TokenParams },
    responses: {
      200: json(
        z
          .object({
            salon: z.object({ name: z.string(), suburb: z.string(), state: z.string() }),
            role: SalonRoleSchema,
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
    return c.json(
      {
        salon: { name: row.salon.name, suburb: row.salon.suburb, state: row.salon.state },
        role: row.invite.role,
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
      "Sign in first, with a salon's account (D-61): a job seeker's account is refused, as job seekers have their own. You join the salon's team (a manager invited as an owner becomes one). The link is then used up.",
    tags: TAGS,
    request: { params: TokenParams },
    responses: {
      200: json(MySalonSchema, "The salon you joined"),
      400: problemResponse("The link is invalid or has expired"),
      401: errors[401],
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
    const { salon, role, otherEmail } = await invites(db).accept(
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
          subject: `Someone joined ${salon.name} with a different email`,
          title: `${otherEmail.invited}'s invite was accepted by ${joined}`,
          body: `The invite to ${plainLine(salon.name)} you sent to ${otherEmail.invited} was accepted by ${joined}, as ${roleLabel(role)}. Invite links work with whichever account opens them. If that isn't who you meant, take them off the team.`,
          action: "See your team",
          url: appUrl(c, `/employer/${encodeId("salon", salon.id)}/team`),
        });
      }
    }
    return c.json(mySalonJson(c.env, await freeListingsOf(c), salon, role), 200);
  },
);
