import { createRoute, z } from "@hono/zod-openapi";
import { type Endorsement, jobRoles, seeker } from "@salonstaff/db";
import {
  ABOUT_STYLE_VALUES,
  ApiError,
  aboutDraftReadiness,
  aboutDraftRequestSchema,
  BRAND,
  CONTACT_LIMITS,
  encodeId,
  endorsementRequestSchema,
  endorsePath,
  profileSettingsSchema,
  publicName,
  randomToken,
  salonPath,
  sha256Hex,
} from "@salonstaff/shared";
import type { Context } from "hono";
import type { AppEnv } from "../env";
import { userActor } from "../lib/actor";
import { appUrl, sendEmail } from "../lib/notify";
import { problemResponse } from "../lib/openapi";
import { createRouter } from "../lib/router";
import {
  AuStateSchema,
  Deleted,
  EndorsementRelationshipSchema,
  errors,
  json,
  jsonBody,
  ProfileSettingsSchema,
  pathParam,
  Timestamp,
} from "../lib/schemas";
import { idFrom, requireSeeker } from "../lib/session";
import { myEndorsementJson, profileSettingsJson } from "../lib/views";

/**
 * A job seeker's control over their profile (D-13): who sees it, their share link, salons they
 * hide from, and endorsements. Who contacted them is in their conversations (D-19).
 */
export const myProfileRoutes = createRouter();

const TAGS = ["Me"];

const noProfile = () =>
  new ApiError("not_found", {
    detail: "You haven't made a profile yet",
    hint: "Send your basic details with PUT /v1/me/profile first.",
  });

// ---------- Visibility, contact and the share link ----------

myProfileRoutes.openapi(
  createRoute({
    method: "patch",
    path: "/v1/me/profile/settings",
    summary: "Choose who sees your profile, how salons contact you and how your share page looks",
    description:
      "`visibility`: `public` (salons can find you and your share link works), `salons` (salons can find you) or `hidden` (only salons you apply to). `contactBy`: `email` (Messages: salons can write to you in a conversation on Salon Staff, D-19; neither sees the other's email), `phone` (they can see your mobile), or `both`. `shareStyle`: how your share page looks (D-60): `editorial`, `card` or `lookbook`. Salons you applied to always see your profile. Going public the first time makes your share link.",
    tags: TAGS,
    request: jsonBody(profileSettingsSchema),
    responses: {
      200: json(ProfileSettingsSchema, "Your settings"),
      400: errors[400],
      401: errors[401],
      403: errors[403],
      404: problemResponse("No profile yet"),
    },
  }),
  async (c) => {
    const session = await requireSeeker(c);
    const input = c.req.valid("json");
    const me = seeker(await c.get("db")(), session.user.id);
    const profile = await me.profile();
    if (!profile) throw noProfile();
    if (input.contactBy && input.contactBy !== "email" && !session.user.phoneNumber) {
      throw new ApiError("validation_failed", {
        detail: "Add a mobile to your account first",
        hint: "Salons see your verified mobile. Add one with POST /v1/me/mobile, or choose `email` (messages).",
        errors: [{ path: "contactBy", message: "Add a mobile to your account first" }],
      });
    }
    if (c.get("dryRun")) {
      return c.json(
        profileSettingsJson({
          ...profile,
          visibility: input.visibility ?? profile.visibility,
          contactBy: input.contactBy ?? profile.contactBy,
          shareStyle: input.shareStyle ?? profile.shareStyle,
        }),
        200,
      );
    }
    const saved = await me.saveSettings(input, userActor(c, session.user.id));
    return c.json(profileSettingsJson(saved), 200);
  },
);

myProfileRoutes.openapi(
  createRoute({
    method: "post",
    path: "/v1/me/profile/share-code",
    summary: "Get a new share link",
    description:
      "Replaces your share code: the old link stops working at once. Use it if your link went somewhere you didn't want it to.",
    tags: TAGS,
    responses: {
      200: json(ProfileSettingsSchema, "Your settings, with the new code"),
      401: errors[401],
      403: errors[403],
      404: problemResponse("No profile yet"),
    },
  }),
  async (c) => {
    const session = await requireSeeker(c);
    const me = seeker(await c.get("db")(), session.user.id);
    const profile = await me.profile();
    if (!profile) throw noProfile();
    if (c.get("dryRun")) return c.json(profileSettingsJson(profile), 200);
    return c.json(profileSettingsJson(await me.renewShareCode(userActor(c, session.user.id))), 200);
  },
);

// ---------- Salons they hide from ----------

const HiddenSalonSchema = z
  .object({
    id: z.string().openapi({ example: "sln_01k6q2x8h4f7tbn3m9vz5cdr0e" }),
    name: z.string(),
    path: z.string(),
    suburb: z.string(),
    state: AuStateSchema,
    blocked: z.boolean().openapi({
      description:
        "You also blocked it (D-28): no messages or number, even if you applied. Showing your profile to it again unblocks it too.",
    }),
  })
  .openapi("HiddenSalon");

myProfileRoutes.openapi(
  createRoute({
    method: "get",
    path: "/v1/me/hidden-salons",
    summary: "Salons you've hidden your profile from, or blocked",
    description:
      "They can't see or contact you, wherever your profile is visible, unless you apply to one of their jobs. Ones you blocked can't contact you even then.",
    tags: TAGS,
    responses: {
      200: json(
        z.object({ items: z.array(HiddenSalonSchema) }).openapi("HiddenSalons"),
        "The salons",
      ),
      401: errors[401],
      403: errors[403],
    },
  }),
  async (c) => {
    const session = await requireSeeker(c);
    const salons = await seeker(await c.get("db")(), session.user.id).hiddenSalons();
    return c.json(
      {
        items: salons.map(({ salon, blocked }) => ({
          id: encodeId("salon", salon.id),
          name: salon.name,
          path: salonPath(salon),
          suburb: salon.suburb,
          state: salon.state,
          blocked,
        })),
      },
      200,
    );
  },
);

const SalonParam = z.object({ salonId: pathParam("salonId", "sln_01k6q2x8h4f7tbn3m9vz5cdr0e") });
const HiddenSchema = z.object({ hidden: z.boolean() }).openapi("HiddenFromSalon");

for (const hidden of [true, false]) {
  myProfileRoutes.openapi(
    createRoute({
      method: hidden ? "put" : "delete",
      path: "/v1/me/hidden-salons/{salonId}",
      summary: hidden ? "Hide your profile from a salon" : "Stop hiding your profile from a salon",
      description: hidden
        ? "Find the salon with GET /v1/salons?q=… Hiding from a salon twice is fine."
        : "Your profile shows to them again, as your visibility allows. If you'd blocked it, that's undone too.",
      tags: TAGS,
      request: { params: SalonParam },
      responses: {
        200: json(HiddenSchema, hidden ? "Hidden" : "Shown again"),
        401: errors[401],
        403: errors[403],
        404: errors[404],
      },
    }),
    async (c) => {
      const session = await requireSeeker(c);
      const salonId = idFrom(
        "salon",
        c.req.valid("param").salonId,
        "salon",
        "Find the salon with GET /v1/salons?q=… and use its `id`.",
      );
      const me = seeker(await c.get("db")(), session.user.id);
      if (!(await me.profile())) throw noProfile();
      const found = c.get("dryRun")
        ? true
        : await me.hideFrom(salonId, hidden, userActor(c, session.user.id));
      if (!found) {
        throw new ApiError("not_found", {
          detail: "No salon with that ID",
          hint: "Find the salon with GET /v1/salons?q=… and use its `id`.",
        });
      }
      return c.json({ hidden }, 200);
    },
  );
}

const BlockedSchema = z.object({ blocked: z.boolean() }).openapi("BlockedSalon");

for (const blocked of [true, false]) {
  myProfileRoutes.openapi(
    createRoute({
      method: blocked ? "put" : "delete",
      path: "/v1/me/blocked-salons/{salonId}",
      summary: blocked ? "Block a salon" : "Unblock a salon",
      description: blocked
        ? "It can't see your profile, message you or see your number, even if you applied to it (D-28). It sees only the applications you sent. Blocking twice is fine. To report its messages too, use POST /v1/me/conversations/{id}/report."
        : "It can message you again if you applied to it. Your profile stays hidden from it until you show it again with DELETE /v1/me/hidden-salons/{salonId}.",
      tags: TAGS,
      request: { params: SalonParam },
      responses: {
        200: json(BlockedSchema, blocked ? "Blocked" : "Unblocked"),
        401: errors[401],
        403: errors[403],
        404: errors[404],
      },
    }),
    async (c) => {
      const session = await requireSeeker(c);
      const salonId = idFrom(
        "salon",
        c.req.valid("param").salonId,
        "salon",
        "Find the salon with GET /v1/salons?q=… and use its `id`.",
      );
      const me = seeker(await c.get("db")(), session.user.id);
      if (!(await me.profile())) throw noProfile();
      const found = c.get("dryRun")
        ? true
        : await me.block(salonId, blocked, userActor(c, session.user.id));
      if (!found) {
        throw new ApiError("not_found", {
          detail: "No salon with that ID",
          hint: "Find the salon with GET /v1/salons?q=… and use its `id`.",
        });
      }
      return c.json({ blocked }, 200);
    },
  );
}

// ---------- Endorsements ----------

const MyEndorsementSchema = z
  .object({
    id: z.string().openapi({ example: "end_01k6q2x8h4f7tbn3m9vz5cdr0e" }),
    status: z.enum(["requested", "received", "shown", "hidden"]).openapi({
      description:
        "`requested`: waiting for them to write it. `received`: written, waiting for you to show it. `shown` on your profile, or `hidden`.",
    }),
    refereeName: z.string(),
    refereeEmail: z.string(),
    note: z.string().nullable(),
    linkExpiresAt: Timestamp.nullable(),
    refereeTitle: z.string().nullable(),
    salonName: z.string().nullable(),
    relationship: EndorsementRelationshipSchema.nullable(),
    body: z.string().nullable(),
    contactOk: z.boolean().openapi({
      description: "They agreed that salons you apply to may contact them.",
    }),
    refereePhone: z.string().nullable(),
    onSalonStaff: z.boolean().openapi({
      description: "Their address is on a salon's team here: shown as such on your profile.",
    }),
    writtenAt: Timestamp.nullable(),
    createdAt: Timestamp,
  })
  .openapi("MyEndorsement");

myProfileRoutes.openapi(
  createRoute({
    method: "get",
    path: "/v1/me/endorsements",
    summary: "Your endorsements and requests",
    tags: TAGS,
    responses: {
      200: json(
        z.object({ items: z.array(MyEndorsementSchema) }).openapi("MyEndorsements"),
        "Newest first",
      ),
      401: errors[401],
      403: errors[403],
    },
  }),
  async (c) => {
    const session = await requireSeeker(c);
    const rows = await seeker(await c.get("db")(), session.user.id).endorsements();
    return c.json({ items: rows.map(myEndorsementJson) }, 200);
  },
);

/** The email to a referee with their link: the same one for the first request and a resend. */
function emailReferee(
  c: Context<AppEnv>,
  profile: { firstName: string; lastName: string },
  endorsement: Endorsement,
  token: string,
) {
  const name = `${profile.firstName} ${profile.lastName}`;
  sendEmail(c, endorsement.refereeEmail, {
    subject: `${name} asked you for an endorsement`,
    title: `Would you endorse ${name}?`,
    body: [
      `Hi ${endorsement.refereeName}, ${name} is looking for work in hair and beauty on ${BRAND.name} and asked you to write a few words about working with them. It takes a couple of minutes, and you don't need an account.`,
      endorsement.note ? `They said: "${endorsement.note}"` : null,
      `The link works once, for ${CONTACT_LIMITS.endorsementLinkDays} days.`,
    ]
      .filter(Boolean)
      .join("\n\n"),
    action: "Write an endorsement",
    url: appUrl(c, endorsePath(token)),
    footer: `You received this because ${publicName(profile.firstName, profile.lastName)} entered your address on ${BRAND.name}. If you don't know them, ignore this email.`,
  });
}

myProfileRoutes.openapi(
  createRoute({
    method: "post",
    path: "/v1/me/endorsements",
    summary: "Ask someone for an endorsement",
    description: `Emails them a link to write it (it works once, for ${CONTACT_LIMITS.endorsementLinkDays} days). You choose whether to show it once it's written, but you can't change it. Not your own address; each person once; ${CONTACT_LIMITS.endorsementRequestsPerDay} requests a day.`,
    tags: TAGS,
    request: jsonBody(endorsementRequestSchema),
    responses: {
      201: json(MyEndorsementSchema, "The request"),
      400: errors[400],
      401: errors[401],
      403: errors[403],
      404: problemResponse("No profile yet"),
      409: problemResponse("Already asked, or too many waiting"),
      429: problemResponse("Too many today"),
    },
  }),
  async (c) => {
    const session = await requireSeeker(c);
    const input = c.req.valid("json");
    const me = seeker(await c.get("db")(), session.user.id);
    const profile = await me.profile();
    if (!profile) throw noProfile();
    const token = randomToken();
    if (c.get("dryRun")) {
      const now = new Date();
      return c.json(
        myEndorsementJson({
          id: "00000000-0000-0000-0000-000000000000",
          userId: session.user.id,
          status: "requested",
          refereeEmail: input.refereeEmail,
          refereeName: input.refereeName,
          note: input.note ?? null,
          tokenHash: null,
          tokenExpiresAt: now,
          refereeTitle: null,
          salonName: null,
          relationship: null,
          body: null,
          contactOk: false,
          refereePhone: null,
          refereeSalonId: null,
          writtenAt: null,
          createdAt: now,
        }),
        201,
      );
    }
    const { endorsement } = await me.requestEndorsement(
      input,
      await sha256Hex(token),
      userActor(c, session.user.id),
    );
    emailReferee(c, profile, endorsement, token);
    return c.json(myEndorsementJson(endorsement), 201);
  },
);

const EndorsementParam = z.object({ id: pathParam("id", "end_01k6q2x8h4f7tbn3m9vz5cdr0e") });
const endorsementHint =
  "List your endorsements with GET /v1/me/endorsements and use an `id` from there.";

myProfileRoutes.openapi(
  createRoute({
    method: "post",
    path: "/v1/me/endorsements/{id}/resend",
    summary: "Send an endorsement request again",
    description: `Emails the person a new link (the earlier one stops working), for a request nobody has written yet. Not within 24 hours of asking, and ${CONTACT_LIMITS.endorsementResendsPerDay} time a day after that.`,
    tags: TAGS,
    request: { params: EndorsementParam },
    responses: {
      200: json(MyEndorsementSchema, "The request, with its new link's expiry"),
      401: errors[401],
      403: errors[403],
      404: errors[404],
      409: problemResponse("It's already written"),
      429: problemResponse("Sent in the last 24 hours"),
    },
  }),
  async (c) => {
    const session = await requireSeeker(c);
    const id = idFrom("endorsement", c.req.valid("param").id, "endorsement", endorsementHint);
    const token = randomToken();
    const { endorsement, profile } = await seeker(
      await c.get("db")(),
      session.user.id,
    ).resendEndorsement(
      id,
      await sha256Hex(token),
      userActor(c, session.user.id),
      !c.get("dryRun"),
    );
    if (!c.get("dryRun")) emailReferee(c, profile, endorsement, token);
    return c.json(myEndorsementJson(endorsement), 200);
  },
);

myProfileRoutes.openapi(
  createRoute({
    method: "patch",
    path: "/v1/me/endorsements/{id}",
    summary: "Show or hide an endorsement",
    description: "Only a written one. Up to 5 shown at once.",
    tags: TAGS,
    request: {
      params: EndorsementParam,
      ...jsonBody(z.object({ shown: z.boolean() }).openapi("EndorsementShown")),
    },
    responses: {
      200: json(MyEndorsementSchema, "The endorsement"),
      400: errors[400],
      401: errors[401],
      403: errors[403],
      404: problemResponse("Not yours, or not written yet"),
      409: problemResponse("Five are shown already"),
    },
  }),
  async (c) => {
    const session = await requireSeeker(c);
    const id = idFrom("endorsement", c.req.valid("param").id, "endorsement", endorsementHint);
    const { shown } = c.req.valid("json");
    const me = seeker(await c.get("db")(), session.user.id);
    const notFound = () =>
      new ApiError("not_found", {
        detail: "You have no written endorsement with that ID",
        hint: endorsementHint,
      });
    if (c.get("dryRun")) {
      const row = (await me.endorsements()).find((e) => e.id === id);
      if (!row || row.status === "requested") throw notFound();
      return c.json(myEndorsementJson({ ...row, status: shown ? "shown" : "hidden" }), 200);
    }
    const row = await me.showEndorsement(id, shown, userActor(c, session.user.id));
    if (!row) throw notFound();
    return c.json(myEndorsementJson(row), 200);
  },
);

myProfileRoutes.openapi(
  createRoute({
    method: "delete",
    path: "/v1/me/endorsements/{id}",
    summary: "Delete an endorsement or request",
    description: "A request's link stops working. You can ask the same person again afterwards.",
    tags: TAGS,
    request: { params: EndorsementParam },
    responses: {
      200: json(Deleted, "Deleted"),
      401: errors[401],
      403: errors[403],
      404: errors[404],
    },
  }),
  async (c) => {
    const session = await requireSeeker(c);
    const id = idFrom("endorsement", c.req.valid("param").id, "endorsement", endorsementHint);
    const me = seeker(await c.get("db")(), session.user.id);
    const found = c.get("dryRun")
      ? (await me.endorsements()).some((e) => e.id === id)
      : await me.removeEndorsement(id, userActor(c, session.user.id));
    if (!found) {
      throw new ApiError("not_found", {
        detail: "You have no endorsement with that ID",
        hint: endorsementHint,
      });
    }
    return c.json({ deleted: true as const }, 200);
  },
);

// ---------- A headline and about written with AI (D-26) ----------

const EVERY_HOURS = CONTACT_LIMITS.aboutDraftEveryHours;

/** When they may have the next draft: null if now. */
function nextDraftAt(last: Date | null): Date | null {
  if (!last) return null;
  const next = new Date(last.getTime() + EVERY_HOURS * 60 * 60_000);
  return next.getTime() > Date.now() ? next : null;
}

const AboutDraftStatusSchema = z
  .object({
    availableAt: Timestamp.nullable().openapi({
      description: `When they can have the next draft, or null if they can now. One every ${EVERY_HOURS} hours.`,
    }),
    everyHours: z.number().int().openapi({ example: EVERY_HOURS }),
  })
  .openapi("AboutDraftStatus");

const AboutDraftSchema = z
  .object({
    headline: z
      .string()
      .openapi({ example: "Senior colourist specialising in balayage and blondes" }),
    about: z.string().openapi({ description: "A few short paragraphs, in their voice." }),
    style: z.enum(ABOUT_STYLE_VALUES),
    availableAt: Timestamp.nullable().openapi({
      description: "When they can have the next draft (null only for a dry run).",
    }),
    remainingToday: z.number().int().openapi({
      description:
        "How many more drafts they can have now: 0 after a draft. For apps from before `availableAt`.",
    }),
  })
  .openapi("AboutDraft");

myProfileRoutes.openapi(
  createRoute({
    method: "get",
    path: "/v1/me/profile/about-draft",
    summary: "Whether AI can write your headline and about now",
    description: `AI writes your headline and about once every ${EVERY_HOURS} hours: \`availableAt\` says when the next one is (D-26).`,
    tags: TAGS,
    responses: {
      200: json(AboutDraftStatusSchema, "When the next draft is"),
      401: errors[401],
      403: errors[403],
    },
  }),
  async (c) => {
    const session = await requireSeeker(c);
    const last = await seeker(await c.get("db")(), session.user.id).lastAboutDraftAt();
    c.header("Cache-Control", "private, no-store");
    return c.json(
      { availableAt: nextDraftAt(last)?.toISOString() ?? null, everyHours: EVERY_HOURS },
      200,
    );
  },
);

myProfileRoutes.openapi(
  createRoute({
    method: "post",
    path: "/v1/me/profile/about-draft",
    summary: "Write your headline and about with AI",
    description: `Claude writes a headline and about from the rest of your profile, in the \`style\` you choose (\`neutral\` if you send none), for you to edit and save with PUT /v1/me/profile. Nothing is saved here. Needs your specialties, experience, availability and pay (not photos, an ID check or endorsements). One draft every ${EVERY_HOURS} hours. Only your work goes to Anthropic: never your last name, contact details, pay or work rights (D-26).`,
    tags: TAGS,
    request: {
      body: {
        content: { "application/json": { schema: aboutDraftRequestSchema } },
        // Apps from before the styles send no body.
        required: false,
      },
    },
    responses: {
      200: json(AboutDraftSchema, "A draft to edit"),
      400: errors[400],
      401: errors[401],
      403: errors[403],
      404: problemResponse("No profile yet"),
      409: problemResponse("The profile isn't complete yet"),
      429: problemResponse(`A draft in the last ${EVERY_HOURS} hours`),
      502: problemResponse("The writer didn't answer"),
      503: problemResponse("Not set up on this server"),
    },
  }),
  async (c) => {
    const session = await requireSeeker(c);
    const { style } = aboutDraftRequestSchema.parse(c.req.valid("json") ?? {});
    const me = seeker(await c.get("db")(), session.user.id);
    const full = await me.fullProfile();
    if (!full) throw noProfile();
    const { ready, missing } = aboutDraftReadiness({
      ...full.profile,
      photoUrl: full.profile.photoKey,
      portfolio: full.portfolio.length,
      experience: full.experience.length,
      qualifications: full.education.length,
      endorsements: full.endorsements.length,
    });
    if (!ready) {
      throw new ApiError("conflict", {
        detail: "Finish your profile first, and AI can write these from it",
        hint: `Still to add: ${missing.map((m) => m.label.toLowerCase()).join(", ")}. Or write your headline and about yourself.`,
      });
    }
    const tooSoon = (waitUntil: Date) => {
      const hours = Math.ceil((waitUntil.getTime() - Date.now()) / (60 * 60_000));
      return new ApiError("rate_limited", {
        detail: `AI can write your headline and about once every ${EVERY_HOURS} hours`,
        hint: `You can use it again in ${hours === 1 ? "an hour" : `${hours} hours`}. Until then, edit your headline and about yourself.`,
      });
    };
    const waitUntil = nextDraftAt(await me.lastAboutDraftAt());
    if (waitUntil) throw tooSoon(waitUntil);
    const writer = c.get("aboutWriter")();
    if (!writer) {
      throw new ApiError("not_configured", {
        detail: "Writing with AI isn't set up on this server",
        hint: "Write your headline and about yourself. (Set ANTHROPIC_API_KEY to turn it on.)",
      });
    }
    // A dry run checks it could be written, without writing (or counting) one.
    if (c.get("dryRun")) {
      return c.json({ headline: "", about: "", style, availableAt: null, remainingToday: 1 }, 200);
    }
    // The turn is taken before the writer is asked, so two requests at once get one draft.
    const actor = userActor(c, session.user.id);
    const reserved = await me.reserveAboutDraft(
      actor,
      writer.model,
      style,
      (last) => !nextDraftAt(last),
    );
    if (!reserved) throw tooSoon(nextDraftAt(await me.lastAboutDraftAt()) ?? new Date());
    let draft: Awaited<ReturnType<typeof writer.write>>;
    try {
      draft = await writer.write(full, style, await jobRoles(await c.get("db")()).list());
    } catch (error) {
      await me.aboutDraftFailed(actor, reserved);
      throw error;
    }
    const next = new Date(Date.now() + EVERY_HOURS * 60 * 60_000);
    c.header("Cache-Control", "private, no-store");
    return c.json({ ...draft, style, availableAt: next.toISOString(), remainingToday: 0 }, 200);
  },
);
