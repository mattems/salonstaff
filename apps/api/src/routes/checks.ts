import { createRoute, z } from "@hono/zod-openapi";
import {
  awaitingEmail,
  type Check,
  checks,
  reviewedByStaff,
  seeker,
  siteSettings,
  type VericheckEvent,
} from "@salonstaff/db";
import {
  ApiError,
  encodeId,
  LIMITS,
  myVevoAddress,
  randomBase62,
  rightToWorkSchema,
} from "@salonstaff/shared";
import type { Context } from "hono";
import type { AppEnv } from "../env";
import { allowedOrigins, userActor } from "../lib/actor";
import { isLocal } from "../lib/auth-config";
import { problemResponse } from "../lib/openapi";
import { createRouter } from "../lib/router";
import {
  CheckStatusSchema,
  errors,
  formBody,
  json,
  jsonBody,
  VerificationSchema,
} from "../lib/schemas";
import { idFrom, requireSeeker } from "../lib/session";
import { deleteUploads, inspectUpload, requireUploadAllowance, storeUpload } from "../lib/storage";
import {
  IDENTITY_REQUEST,
  requireVericheck,
  VericheckError,
  vericheckUnavailable,
  verifyWebhook,
} from "../lib/vericheck";
import { verificationJson } from "../lib/views";

/**
 * Verification checks: identity (photos staff check, D-80; or Vericheck, or a mock page locally),
 * right to work and qualifications. Only the verification ID and outcome are kept once decided
 * (D-03), and for a Vericheck pass its receipt and remembered person (D-25).
 */
export const checksRoutes = createRouter();

const TAGS = ["Verification"];

const CheckSchema = z
  .object({
    id: z.string().openapi({ example: "chk_01k6q2x8h4f7tbn3m9vz5cdr0e" }),
    kind: z.enum(["identity", "right_to_work", "qualification"]),
    status: CheckStatusSchema,
    reference: z.string().nullable().openapi({ description: "The verification ID, once passed." }),
    title: z.string().nullable().openapi({ description: "A qualification's name." }),
    educationId: z.string().nullable().openapi({
      example: "edu_01k6q2x8h4f7tbn3m9vz5cdr0e",
      description: "The education entry a qualification check is for, while it's on your profile.",
    }),
    createdAt: z.string(),
    decidedAt: z.string().nullable(),
    message: z.string().nullable().openapi({
      example: "The name on the certificate doesn't match your profile.",
      description:
        "For a `failed` check: why, as you were told when it was decided. Null for any other status, and for an ID check by Vericheck (it gives no reason).",
    }),
  })
  .openapi("Check");

const ChecksSchema = z
  .object({
    verification: VerificationSchema,
    checks: z.array(CheckSchema),
    myVevoAddress: z.string().nullable().openapi({
      example: "vevo-k7x2m9qd4h@salonstaff.com.au",
      description:
        "While your right to work waits for your VEVO email (`rightToWork` is `requires_input`): the address to send it to, yours alone. In VEVO or the myVEVO app, look up your visa, choose Send Email and enter this as the recipient. Null otherwise.",
    }),
  })
  .openapi("Checks");

/**
 * Why a check failed, in the words its owner was sent. Staff's reason is stored as the message
 * they were told (`rejectionMessage`), never a note for staff only; a check nobody reviewed in
 * time says so. An ID check by Vericheck has none: it gives no reason.
 */
function failedMessage(row: Check): string | null {
  if (row.status !== "failed" || !reviewedByStaff(row)) return null;
  if (row.reviewedBy) return row.reviewNote;
  return "We didn't get to this in time, so it has expired. Please send it again.";
}

const checkJson = (row: Check) => ({
  id: encodeId("check", row.id),
  kind: row.kind,
  status: row.status,
  reference: row.status === "verified" ? row.reference : null,
  title: typeof row.result.title === "string" ? row.result.title : null,
  educationId: row.educationId ? encodeId("education", row.educationId) : null,
  createdAt: row.createdAt.toISOString(),
  decidedAt: row.decidedAt?.toISOString() ?? null,
  message: failedMessage(row),
});

async function checksJson(c: Context<AppEnv>, userId: string) {
  const scope = checks(await c.get("db")());
  const [rows, summary] = await Promise.all([scope.listFor(userId), scope.summaryFor(userId)]);
  const waiting = rows.find(awaitingEmail);
  return {
    verification: verificationJson(summary),
    checks: rows.map(checkJson),
    myVevoAddress: waiting?.providerRef
      ? myVevoAddress(waiting.providerRef, c.env.INBOUND_EMAIL_DOMAIN)
      : null,
  };
}

const IdentityStartSchema = z
  .object({
    url: z.string().openapi({
      description:
        "Send the person here: Vericheck's own capture page (or locally, without a Vericheck key, the mock page). The website uses it.",
    }),
    sessionId: z.string().nullable().openapi({
      example: "ses_01kb2x8h4f7tbn3m9vz5cdr0e",
      description: "Vericheck's session. Null for the local mock.",
    }),
    captureToken: z.string().nullable().openapi({
      description:
        "For the app's `<VericheckCapture token=…>` (@vericheck/react-native): it runs the capture screens with this. Shown only here, once; keep it in memory, never log or store it. Null for the local mock.",
    }),
  })
  .openapi("IdentityCheckStarted");

/**
 * Where Vericheck (or the mock page) sends the person back to: the website, or the mobile app's
 * own scheme. Anywhere else would make us an open redirect.
 */
function returnUrlFor(c: Context<AppEnv>, requested: string | undefined): string {
  const fallback = `${c.env.APP_ORIGIN}/account/verify`;
  if (!requested) return fallback;
  if (requested.startsWith("salonstaff://")) return requested;
  try {
    const url = new URL(requested);
    if (allowedOrigins(c).includes(url.origin) || url.origin === c.env.APP_ORIGIN)
      return url.toString();
  } catch {}
  throw new ApiError("validation_failed", {
    detail: "`returnUrl` must be on the website or the app",
    hint: `Use an address on ${c.env.APP_ORIGIN}, or the app's salonstaff:// link.`,
    errors: [{ path: "returnUrl", message: "Not an allowed address" }],
  });
}

checksRoutes.openapi(
  createRoute({
    method: "get",
    path: "/v1/me/checks",
    summary: "Your verification checks",
    description:
      "Your verification summary (statuses, level and verification IDs) and every check you've started, newest first.",
    tags: TAGS,
    responses: { 200: json(ChecksSchema, "Your checks"), 401: errors[401], 403: errors[403] },
  }),
  async (c) => {
    const session = await requireSeeker(c);
    return c.json(await checksJson(c, session.user.id), 200);
  },
);

checksRoutes.openapi(
  createRoute({
    method: "post",
    path: "/v1/me/checks/identity",
    summary: "Start an identity check",
    description:
      "Starts a Vericheck ID check (a passport or AU/NZ driver licence, and a selfie that must match it). The app runs it with `captureToken` and Vericheck's React Native screens; the website sends the person to `url`, Vericheck's own page, which sends them back to `returnUrl` afterwards (default: the website's /account/verify; the app passes `salonstaff://verify-complete`). The result arrives by webhook: re-read GET /v1/me/checks (`identity` becomes `verified` or `failed`). Needs a profile first, so the name on the ID can be compared with it. Locally without a Vericheck key, `url` is a mock page and the token is null. Deployed, it answers 503 while the ID check is turned off (`features.idCheck` on GET /v1/me, D-29), or done by photos instead (`features.idCheckMethod` is `manual`: POST /v1/me/checks/identity/photos, D-80).",
    tags: TAGS,
    request: jsonBody(
      z.object({
        returnUrl: z
          .string()
          .max(500)
          .optional()
          .openapi({ example: "salonstaff://verify-complete" }),
        testOutcome: z.enum(["approved", "rejected", "retry", "real"]).optional().openapi({
          description:
            "With a Vericheck test key only (locally): how the check ends. `retry` asks for one more attempt, then approves. `real` runs Vericheck's real checks on the photos and the result is theirs (still a test session).",
        }),
      }),
    ),
    responses: {
      200: json(IdentityStartSchema, "The check's session"),
      400: errors[400],
      401: errors[401],
      403: errors[403],
      409: problemResponse("Already verified, or no profile yet"),
      429: problemResponse("Too many ID checks today"),
      502: problemResponse("Vericheck didn't answer"),
      503: problemResponse(
        "Identity checks aren't set up here, are turned off, or are done by photos",
      ),
    },
  }),
  async (c) => {
    const session = await requireSeeker(c);
    const { returnUrl, testOutcome } = c.req.valid("json");
    const back = returnUrlFor(c, returnUrl);
    const db = await c.get("db")();
    // Turned off in the admin portal (D-29), or done by photos (D-80). Locally it still runs, for
    // tests and the mock page.
    const settings = isLocal(c.env) ? null : await siteSettings(db).get();
    if (settings && !settings.idCheck) {
      throw new ApiError("not_configured", {
        detail: "The ID check isn't offered at the moment",
        hint: "It's optional: nothing needs it. GET /v1/me shows `features.idCheck` once it's back.",
      });
    }
    if (settings && settings.idCheckMethod !== "vericheck") {
      throw new ApiError("not_configured", {
        detail: "The ID check is done with photos at the moment",
        hint: "Update the app, then send a photo of your ID and a selfie holding it (POST /v1/me/checks/identity/photos).",
      });
    }
    const me = seeker(db, session.user.id);
    const profile = await me.profile();
    if (!profile) {
      throw new ApiError("conflict", {
        detail: "Save your profile before verifying your identity",
        hint: "Send your name and details with PUT /v1/me/profile: the name on your ID is compared with it.",
      });
    }
    const summary = await checks(db).summaryFor(session.user.id);
    if (summary.identity === "verified") {
      throw new ApiError("conflict", {
        detail: "Your identity is already verified",
        hint: "Nothing more is needed. Your verification ID is in GET /v1/me/checks.",
      });
    }
    const vericheck = c.env.VERICHECK_KEY || !isLocal(c.env) ? requireVericheck(c) : null;
    if (testOutcome && !vericheck?.testMode) {
      throw new ApiError("validation_failed", {
        detail: "`testOutcome` works only with a Vericheck test key",
        hint: "Leave it out, or set a vck_test_ key in VERICHECK_KEY locally.",
        errors: [{ path: "testOutcome", message: "Only with a test key" }],
      });
    }
    // Each one is a paid check at the provider. Locally there's no limit: test checks cost nothing.
    if (
      !isLocal(c.env) &&
      (await checks(db).identityStartedToday(session.user.id)) >= LIMITS.identityChecksPerDay
    ) {
      throw new ApiError("rate_limited", {
        detail: `You can start up to ${LIMITS.identityChecksPerDay} ID checks a day`,
        hint: "Try again tomorrow, or contact support if something keeps going wrong.",
      });
    }
    if (c.get("dryRun")) return c.json({ url: back, sessionId: null, captureToken: null }, 200);
    const actor = userActor(c, session.user.id);
    if (vericheck) {
      let started: Awaited<ReturnType<typeof vericheck.sessions.create>>;
      try {
        started = await vericheck.sessions.create({
          // Our user ID: never an email or a name.
          reference: session.user.id,
          kind: "identity",
          request: IDENTITY_REQUEST,
          // So a selfie-only re-check works later; forgotten when the account closes.
          remember: true,
          redirect_url: back,
          ...(testOutcome ? { test_outcome: testOutcome } : {}),
        });
      } catch (error) {
        throw vericheckUnavailable(error);
      }
      if (!started.capture_url || !started.capture_token) {
        throw vericheckUnavailable(new Error("Vericheck returned no capture link"));
      }
      await checks(db).startIdentity(
        session.user.id,
        { provider: "vericheck", providerRef: started.id },
        actor,
      );
      return c.json(
        { url: started.capture_url, sessionId: started.id, captureToken: started.capture_token },
        200,
      );
    }
    const ref = `mock_${randomBase62(12)}`;
    await checks(db).startIdentity(session.user.id, { provider: "mock", providerRef: ref }, actor);
    const url = new URL(`${c.env.APP_ORIGIN}/dev/mock-identity`);
    url.searchParams.set("ref", ref);
    if (returnUrl) url.searchParams.set("return", back);
    return c.json({ url: url.toString(), sessionId: null, captureToken: null }, 200);
  },
);

/** ID photos staff can open in the browser: not HEIC, which most browsers can't show. */
const ID_PHOTO_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

/** Checks an ID photo before anything is stored: its size, and that staff can open it. */
async function inspectIdPhoto(file: File, which: "front" | "selfie") {
  const { type } = await inspectUpload(file, ["image"]);
  if (!ID_PHOTO_TYPES.has(type)) {
    throw new ApiError("file_not_supported", {
      detail: `The ${which === "front" ? "photo of your ID" : "selfie"} is a HEIC image`,
      hint: "Send a JPG, PNG or WebP photo. On an iPhone, a screenshot of it is a PNG.",
    });
  }
}

const idPhoto = (description: string) =>
  z.instanceof(File).openapi({ type: "string", format: "binary", description });

checksRoutes.openapi(
  createRoute({
    method: "post",
    path: "/v1/me/checks/identity/photos",
    summary: "Send your ID photos for checking",
    description:
      "The ID check while it's done by photos (`features.idCheckMethod` is `manual` on GET /v1/me, D-80). Staff check that the name on the ID matches your profile, the selfie matches the ID's photo, it hasn't expired and you're 16 or older. Then both photos are deleted, passed or not; only the outcome and a verification ID are kept. Not reviewed within 30 days, they're deleted and the check fails. One at a time, and up to 3 a day. Needs a profile first. JPG, PNG or WebP, 8MB at most each. Deployed, it answers 503 unless the ID check is on and done by photos (locally it always runs).",
    tags: TAGS,
    request: formBody(
      z.object({
        front: idPhoto(
          "The front of a current driver licence, passport photo page or photo card (Australian or NZ), the whole card in frame. The licence or card number can be covered: we don't need it.",
        ),
        selfie: idPhoto("A selfie holding the same ID beside your face, both clear."),
      }),
    ),
    responses: {
      201: json(ChecksSchema, "Your checks"),
      400: errors[400],
      401: errors[401],
      403: errors[403],
      409: problemResponse("Already verified, already waiting for review, or no profile yet"),
      413: problemResponse("Too large"),
      415: problemResponse("Not a JPG, PNG or WebP photo"),
      429: problemResponse("Too many ID checks today"),
      503: problemResponse("The ID check isn't offered, or isn't done by photos"),
    },
  }),
  async (c) => {
    const session = await requireSeeker(c);
    const { front, selfie } = c.req.valid("form");
    const db = await c.get("db")();
    if (!isLocal(c.env)) {
      const settings = await siteSettings(db).get();
      if (!settings.idCheck) {
        throw new ApiError("not_configured", {
          detail: "The ID check isn't offered at the moment",
          hint: "It's optional: nothing needs it. GET /v1/me shows `features.idCheck` once it's back.",
        });
      }
      if (settings.idCheckMethod !== "manual") {
        throw new ApiError("not_configured", {
          detail: "The ID check isn't done with photos at the moment",
          hint: "Start it with POST /v1/me/checks/identity instead (`features.idCheckMethod`).",
        });
      }
    }
    if (!(await seeker(db, session.user.id).profile())) {
      throw new ApiError("conflict", {
        detail: "Save your profile before verifying your identity",
        hint: "Send your name and details with PUT /v1/me/profile: the name on your ID is compared with it.",
      });
    }
    // Before the dry run too: it reads the whole files like the real thing.
    await requireUploadAllowance(c.env, session.user.id);
    await inspectIdPhoto(front, "front");
    await inspectIdPhoto(selfie, "selfie");
    if (
      !isLocal(c.env) &&
      (await checks(db).identityStartedToday(session.user.id)) >= LIMITS.identityChecksPerDay
    ) {
      throw new ApiError("rate_limited", {
        detail: `You can send your ID up to ${LIMITS.identityChecksPerDay} times a day`,
        hint: "Try again tomorrow, or contact support if something keeps going wrong.",
      });
    }
    if (c.get("dryRun")) return c.json(await checksJson(c, session.user.id), 201);
    const stored: string[] = [];
    try {
      for (const file of [front, selfie]) {
        stored.push((await storeUpload(c.env, file, { bucket: "private", allow: ["image"] })).key);
      }
      const [documentKey, selfieKey] = stored as [string, string];
      await checks(db).submitIdentityPhotos(
        session.user.id,
        { documentKey, selfieKey },
        userActor(c, session.user.id),
      );
    } catch (error) {
      await deleteUploads(c.env, "private", stored);
      throw error;
    }
    return c.json(await checksJson(c, session.user.id), 201);
  },
);

checksRoutes.openapi(
  createRoute({
    method: "post",
    path: "/v1/webhooks/vericheck",
    summary: "Vericheck webhooks",
    description:
      "ID check results from Vericheck, signed with our endpoint's secret (Standard Webhooks: `webhook-id`, `webhook-timestamp`, `webhook-signature`). `session.approved` passes the check (its receipt is checked against Vericheck's keys first, and only the receipt and person ID are kept); `session.rejected` and `session.expired` fail it; `person.forgotten` drops the person ID. A delivery whose `webhook-id` was handled before changes nothing. For Vericheck only.",
    tags: ["Webhooks"],
    responses: {
      204: { description: "Handled (or already handled)" },
      400: problemResponse("Not signed by Vericheck, or its receipt isn't good"),
      404: problemResponse("Vericheck webhooks aren't set up here"),
      502: problemResponse("Vericheck's signing keys couldn't be fetched: it retries later"),
    },
  }),
  async (c) => {
    const secret = c.env.VERICHECK_WEBHOOK_SECRET;
    const vericheck = c.get("vericheck")();
    if (!secret || !vericheck) {
      throw new ApiError("not_found", {
        detail: "Vericheck webhooks aren't set up here",
        hint: "Set VERICHECK_KEY and VERICHECK_WEBHOOK_SECRET (docs/runbooks/vericheck.md).",
      });
    }
    let event: ReturnType<typeof verifyWebhook>;
    try {
      // The body exactly as it came: the signature is over its bytes.
      event = verifyWebhook(await c.req.text(), c.req.raw.headers, secret);
    } catch {
      throw new ApiError("validation_failed", {
        detail: "The request isn't signed by Vericheck",
        hint: "Check VERICHECK_WEBHOOK_SECRET matches the endpoint's secret in Vericheck's admin.",
      });
    }
    const local = isLocal(c.env);
    const testEvent = "mode" in event.data && event.data.mode === "test";
    // A test session proves nothing: deployed, it never passes anyone.
    if (c.get("dryRun") || (testEvent && !local)) return c.body(null, 204);

    let input: VericheckEvent;
    if (event.type === "session.approved") {
      const { data } = event;
      let claims: Awaited<ReturnType<typeof vericheck.receipts.verifyOffline>>;
      try {
        claims = await vericheck.receipts.verifyOffline(data.receipt);
      } catch (error) {
        // jose's errors (ERR_JWS_…, ERR_JWT_…) say the receipt is bad; anything else is the keys
        // not being fetched, which a retry can fix.
        const code = (error as { code?: unknown }).code;
        const badReceipt =
          !(error instanceof VericheckError) &&
          typeof code === "string" &&
          code.startsWith("ERR_J");
        if (!badReceipt) throw vericheckUnavailable(error);
        throw new ApiError("validation_failed", {
          detail: "The receipt isn't signed by Vericheck, or wasn't issued to us",
          hint: "Check VERICHECK_URL and VERICHECK_APP are this app's at Vericheck.",
        });
      }
      if (claims.reference !== data.reference || claims.claims.session !== data.session_id) {
        throw new ApiError("validation_failed", {
          detail: "The receipt is for another session",
          hint: "Vericheck sent a receipt that doesn't match the event: nothing was changed.",
        });
      }
      input = {
        type: event.type,
        sessionId: data.session_id,
        reference: data.reference,
        receipt: data.receipt,
        personId: data.person_id,
        idName: {
          firstName: claims.claims.name?.given_names ?? null,
          lastName: claims.claims.name?.family_name ?? null,
        },
      };
    } else if (event.type === "session.rejected" || event.type === "session.expired") {
      input = {
        type: event.type,
        sessionId: event.data.session_id,
        reference: event.data.reference,
      };
    } else if (event.type === "person.forgotten") {
      input = { type: event.type, personId: event.data.person_id };
    } else {
      input = { type: event.type };
    }
    const result = await checks(await c.get("db")()).applyVericheckEvent(event.id, input, {
      type: "system",
      requestId: c.get("requestId"),
    });
    console.log(
      JSON.stringify({
        level: "info",
        event: "vericheck_webhook",
        type: event.type,
        delivery: event.id,
        outcome: result.outcome,
      }),
    );
    return c.body(null, 204);
  },
);

checksRoutes.openapi(
  createRoute({
    method: "post",
    path: "/v1/me/checks/right-to-work",
    summary: "Send your right to work for checking",
    description:
      "For an Australian or NZ citizen (`citizen`) or a permanent resident (`permanent_resident`): staff check it, and only the basis and how it was checked are kept. A visa is checked with My VEVO instead: POST /v1/me/checks/right-to-work/my-vevo. Sending this while a My VEVO check waits for your email replaces it.",
    tags: TAGS,
    request: jsonBody(rightToWorkSchema),
    responses: {
      201: json(ChecksSchema, "Your checks"),
      400: errors[400],
      401: errors[401],
      403: errors[403],
      409: problemResponse("Already waiting for review, or already verified"),
    },
  }),
  async (c) => {
    const session = await requireSeeker(c);
    const input = c.req.valid("json");
    if (input.basis === "visa") {
      throw new ApiError("validation_failed", {
        detail: "Visas are checked with My VEVO",
        hint: "POST /v1/me/checks/right-to-work/my-vevo gives you an address to email your visa details to from VEVO. In the app, update to the latest version.",
        errors: [{ path: "basis", message: "Use My VEVO for a visa" }],
      });
    }
    if (c.get("dryRun")) return c.json(await checksJson(c, session.user.id), 201);
    await checks(await c.get("db")()).submitRightToWork(
      session.user.id,
      input,
      userActor(c, session.user.id),
    );
    return c.json(await checksJson(c, session.user.id), 201);
  },
);

checksRoutes.openapi(
  createRoute({
    method: "post",
    path: "/v1/me/checks/right-to-work/my-vevo",
    summary: "Check your visa's work rights with My VEVO",
    description:
      "Gives you your own address to send your visa details to from VEVO, the Australian Government's visa check (D-08): `myVevoAddress` in the answer. In VEVO or the myVEVO app, look up your visa, choose Send Email and enter that address. We only take emails sent by the Department of Home Affairs. Staff then check the work rights and that the name matches your profile; the email is deleted once they decide, and only the basis and how it was checked are kept. Asking again while we wait gives the same address. We never ask for your visa grant or passport number.",
    tags: TAGS,
    responses: {
      201: json(ChecksSchema, "Your checks, with your address"),
      401: errors[401],
      403: errors[403],
      409: problemResponse("Already waiting for review, or already verified"),
    },
  }),
  async (c) => {
    const session = await requireSeeker(c);
    if (c.get("dryRun")) return c.json(await checksJson(c, session.user.id), 201);
    await checks(await c.get("db")()).startMyVevo(session.user.id, userActor(c, session.user.id));
    return c.json(await checksJson(c, session.user.id), 201);
  },
);

checksRoutes.openapi(
  createRoute({
    method: "post",
    path: "/v1/me/checks/qualification",
    summary: "Send a qualification for checking",
    description:
      "The certificate (`file`: PDF, JPG, PNG, WebP or HEIC, 8MB at most) for one of your education entries (`educationId`, from GET /v1/me/profile). Staff check it against the entry's qualification, institution and year; once passed, the entry shows as verified on your profile. The certificate is kept privately only until staff decide, then deleted. One check at a time per entry.",
    tags: TAGS,
    request: formBody(
      z.object({
        file: z.instanceof(File).openapi({ type: "string", format: "binary" }),
        educationId: z.string().openapi({ example: "edu_01k6q2x8h4f7tbn3m9vz5cdr0e" }),
      }),
    ),
    responses: {
      201: json(ChecksSchema, "Your checks"),
      400: errors[400],
      401: errors[401],
      403: errors[403],
      404: problemResponse("No such education entry"),
      409: problemResponse("This qualification is already waiting for review, or verified"),
      413: problemResponse("Too large"),
      415: problemResponse("Not a PDF or image"),
    },
  }),
  async (c) => {
    const session = await requireSeeker(c);
    const { file } = c.req.valid("form");
    const educationId = idFrom(
      "education",
      c.req.valid("form").educationId,
      "education entry",
      "Add the qualification to your education (POST /v1/me/education), then send its `id`.",
    );
    // Before the dry run too: it reads the whole file like the real thing.
    await requireUploadAllowance(c.env, session.user.id);
    if (c.get("dryRun")) {
      await inspectUpload(file, ["image", "pdf"]);
      return c.json(await checksJson(c, session.user.id), 201);
    }
    const { key } = await storeUpload(c.env, file, { bucket: "private", allow: ["image", "pdf"] });
    try {
      await checks(await c.get("db")()).submitQualification(
        session.user.id,
        { educationId, documentKey: key },
        userActor(c, session.user.id),
      );
    } catch (error) {
      await deleteUploads(c.env, "private", [key]);
      throw error;
    }
    return c.json(await checksJson(c, session.user.id), 201);
  },
);
