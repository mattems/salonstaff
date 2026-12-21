/**
 * The admin portal's queues: checks waiting for staff (ID photos, D-80; right to work;
 * qualifications), and claims on directory listings. Deciding them goes through `checks(db)` and `claims(db)`, which
 * keep the rules (D-03, D-04); these routes add the staff gate, the files and the notices.
 */
import { createRoute, z } from "@hono/zod-openapi";
import {
  awaitingDoubleCheck,
  awaitingEmail,
  type BackOffice,
  checks,
  claims,
  recordAudit,
} from "@salonstaff/db";
import {
  ApiError,
  CHECK_REJECT_REASON_VALUES,
  CLAIM_REJECT_REASON_VALUES,
  claimRejectionMessage,
  encodeId,
  type ReviewedCheckKind,
  rejectionMessage,
  salonPath,
  VEVO_DOUBLE_CHECK_DAYS,
} from "@salonstaff/shared";
import type { Context } from "hono";
import type { AppEnv } from "../env";
import { checkDecidedNotice, KIND_NAMES } from "../lib/check-notices";
import { appUrl, notify, tellOwnersAboutClaim } from "../lib/notify";
import { problemResponse } from "../lib/openapi";
import { decodeCursor, PaginationQuery } from "../lib/pagination";
import { Confirmation, requireConfirmation } from "../lib/staff-confirmation";
import { requireStaff } from "../lib/staff-context";
import { forgetPeople } from "../lib/vericheck";
import {
  admin,
  body,
  errors,
  IdParams,
  iso,
  missing,
  notFound,
  ok,
  Page,
  page,
  pathId,
  realEmail,
} from "./admin";
import { deleteFiles } from "./admin-users";

const CHECKS = "/admin/v1/checks";
const CLAIMS = "/admin/v1/claims";
const Note = z.string().trim().max(500);

// ---------------------------------------------------------------------------
// Checks
// ---------------------------------------------------------------------------

const Check = z
  .object({
    id: z.string().openapi({ example: "chk_01k6q2x8h4f7tbn3m9vz5cdr0e" }),
    kind: z.enum(["identity", "right_to_work", "qualification"]),
    status: z.string(),
    person: z.object({
      id: z.string(),
      name: z.string(),
      email: z.string().nullable(),
      phone: z.string().nullable(),
      id_verified: z.boolean().openapi({ description: "Their ID check has passed." }),
    }),
    details: z.record(z.string(), z.unknown()).openapi({
      description:
        "What they sent (nothing for ID photos): the basis for right to work, and for a visa the VEVO email's sender (`emailFrom`), subject (`emailSubject`), when it came (`receivedAt`) and what its PDF says (`vevo`: name, when it was checked, status, expiry, work rights and conditions; absent if it couldn't be read); or the qualification's title. Once decided only a minimal result is left. Older visa checks may have `visaGrantNumber` and `passportCountry`.",
    }),
    provider: z.string().openapi({
      description:
        "`manual` (sent from the website or app: for an ID check, its photos, D-80) or `my_vevo` (a visa, by the visa holder's email from VEVO, D-08).",
    }),
    document_url: z.string().nullable().openapi({
      description:
        "The evidence, from the private bucket, while it waits for a decision: the certificate, the photo of their ID, or for My VEVO the VEVO email (its PDF if it had one, else the email itself).",
    }),
    selfie_url: z.string().nullable().openapi({
      description:
        "An ID check's selfie holding the same ID (D-80), from the private bucket while it waits for a decision.",
    }),
    reference: z.string().nullable(),
    review_note: z.string().nullable(),
    submitted_at: z.string().openapi({
      description:
        "When it came to staff: when it was sent, or for My VEVO when the email arrived (while it waits, when they got their address).",
    }),
    decided_at: z.string().nullable(),
  })
  .openapi("AdminCheck");

type CheckRow = Awaited<ReturnType<BackOffice["checks"]["list"]>>[number];

function checkJson(row: CheckRow) {
  const { check, user } = row;
  const name = [row.firstName, row.lastName].filter(Boolean).join(" ") || user.name;
  const id = encodeId("check", check.id);
  return {
    id,
    kind: check.kind,
    status: check.status,
    person: {
      id: encodeId("user", user.id),
      name,
      email: realEmail(user.email),
      phone: user.phoneNumber,
      id_verified: Boolean(row.idVerified),
    },
    details: check.result,
    provider: check.provider,
    document_url: check.documentKey ? `${CHECKS}/${id}/document` : null,
    selfie_url: check.selfieKey ? `${CHECKS}/${id}/selfie` : null,
    reference: check.reference,
    review_note: check.reviewNote,
    submitted_at:
      typeof check.result.receivedAt === "string"
        ? check.result.receivedAt
        : check.createdAt.toISOString(),
    decided_at: iso(check.decidedAt),
  };
}

admin.openapi(
  createRoute({
    method: "get",
    path: CHECKS,
    summary: "Checks for staff to decide",
    description:
      "ID checks by photos (D-80), right-to-work and qualification checks. `pending` (the default): waiting for a decision, oldest first. `double_check`: VEVO emails that approved themselves (D-78), verified and waiting for staff to double-check them, oldest first. `all`: every one, newest first (a My VEVO check still waiting for its email shows here as `requires_input`). ID checks by Vericheck are decided there and aren't here.",
    tags: ["Admin"],
    request: {
      query: PaginationQuery.extend({
        status: z.enum(["pending", "double_check", "all"]).default("pending"),
      }),
    },
    responses: { 200: ok(Page(Check), "A page of checks"), ...errors },
  }),
  async (c) => {
    const { data } = await requireStaff(c, "checks:review");
    const { limit, cursor, status } = c.req.valid("query");
    const rows = await data.checks.list({ limit: limit + 1, before: decodeCursor(cursor), status });
    return c.json(
      page(rows, limit, (row) => row.check.id, checkJson),
      200,
    );
  },
);

/** The file types evidence comes in. */
const FILE_CONTENT = {
  "application/pdf": { schema: z.string().openapi({ type: "string", format: "binary" }) },
  "image/jpeg": { schema: z.string().openapi({ type: "string", format: "binary" }) },
  "image/png": { schema: z.string().openapi({ type: "string", format: "binary" }) },
  "image/webp": { schema: z.string().openapi({ type: "string", format: "binary" }) },
  "text/html": { schema: z.string() },
  "text/plain": { schema: z.string() },
};

/**
 * One of a check's files from the private bucket, never cached, while it waits for a decision.
 * Who looked is on the record, like who decided it.
 */
async function serveEvidence(c: Context<AppEnv>, which: "document" | "selfie") {
  const { data, actor } = await requireStaff(c, "checks:review");
  const check = await data.checks.find(pathId(c, "check", CHECKS));
  const key = which === "selfie" ? check?.selfieKey : check?.documentKey;
  const object = key ? await c.env.PRIVATE.get(key) : null;
  if (!object || !check) {
    throw new ApiError("not_found", {
      detail: which === "selfie" ? "This check has no selfie" : "This check has no document",
      hint: `Files are deleted once a check is decided. Check \`${which}_url\` on the check first.`,
    });
  }
  await recordAudit(await c.get("db")(), actor, {
    action: "check.document_viewed",
    targetType: "check",
    targetId: check.id,
    ...(which === "selfie" ? { after: { file: "selfie" } } : {}),
  });
  return new Response(object.body, {
    headers: {
      "Content-Type": object.httpMetadata?.contentType ?? "application/octet-stream",
      "Content-Disposition": "inline",
      // Whatever the file is, it can't run script or load anything on the portal's origin.
      "Content-Security-Policy":
        "sandbox; default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'",
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

admin.openapi(
  createRoute({
    method: "get",
    path: `${CHECKS}/{id}/document`,
    summary: "A check's evidence",
    description:
      "The certificate, the photo of their ID (D-80), or the VEVO email (its PDF, or the email as HTML or text), from the private bucket, never cached. Only while the check waits for a decision, or for a double-check (D-78): deciding or double-checking deletes it. Audited (`check.document_viewed`).",
    tags: ["Admin"],
    request: { params: IdParams },
    responses: {
      200: { description: "The file", content: FILE_CONTENT },
      ...errors,
      404: problemResponse("No such check, or it has no document (any more)"),
    },
  }),
  (c) => serveEvidence(c, "document"),
);

admin.openapi(
  createRoute({
    method: "get",
    path: `${CHECKS}/{id}/selfie`,
    summary: "An ID check's selfie",
    description:
      "The selfie holding their ID, for an ID check by photos (D-80), from the private bucket, never cached. Only while the check waits for a decision: deciding deletes it. Audited (`check.document_viewed`, `file: selfie`).",
    tags: ["Admin"],
    request: { params: IdParams },
    responses: {
      200: { description: "The selfie", content: FILE_CONTENT },
      ...errors,
      404: problemResponse("No such check, or it has no selfie (any more)"),
    },
  }),
  (c) => serveEvidence(c, "selfie"),
);

admin.openapi(
  createRoute({
    method: "post",
    path: `${CHECKS}/{id}/decision`,
    summary: "Decide a check",
    description:
      "`verified` gives it a verification ID; `note` optionally says how it was checked. Approve ID photos (D-80) only when the name on the ID is theirs, the selfie matches its photo, it hasn't expired and they're 16 or older. `failed` needs a `reason` from `CHECK_REJECT_REASONS` for the check's kind (`note` adds to it), or `other` with `note` saying why; no `reason` counts as `other`. The person is told. Either way the evidence is deleted: the certificate, VEVO email or ID photos from the private bucket, and what was noted about it from the record (D-03).",
    tags: ["Admin"],
    request: {
      params: IdParams,
      body: body(
        z.object({
          decision: z.enum(["verified", "failed"]),
          reason: z.enum(CHECK_REJECT_REASON_VALUES).optional(),
          note: Note.optional(),
        }),
      ),
    },
    responses: {
      200: ok(Check, "The check, decided"),
      ...errors,
      ...notFound,
      409: problemResponse("It has already been decided"),
    },
  }),
  async (c) => {
    const { data, staff, actor } = await requireStaff(c, "checks:review");
    const id = pathId(c, "check", CHECKS);
    const [row] = await data.checks.list({ limit: 1, status: "all", id });
    if (!row) missing("check", CHECKS);
    const input = c.req.valid("json");
    const { decision } = input;
    const kindOf = row.check.kind as ReviewedCheckKind;
    const reason = input.reason ?? "other";
    const note = decision === "failed" ? rejectionMessage(kindOf, reason, input.note) : input.note;
    if (note === null) {
      throw new ApiError("validation_failed", {
        detail:
          reason === "other"
            ? "Say why it failed: the person is told"
            : "That reason isn't one for this kind of check",
        hint:
          reason === "other"
            ? "Send `note`, at least 3 characters, or pick a `reason`."
            : `Pick a \`reason\` for ${kindOf} from CHECK_REJECT_REASONS, or \`other\` with a \`note\`.`,
        errors: [
          reason === "other"
            ? { path: "note", message: "Required when the reason is other" }
            : { path: "reason", message: "Not a reason for this kind of check" },
        ],
      });
    }
    if (awaitingEmail(row.check)) {
      throw new ApiError("conflict", {
        detail: "This check is still waiting for the visa holder's VEVO email",
        hint: "There's nothing to decide yet: it comes to the queue when their email arrives.",
      });
    }
    if (row.check.status !== "pending" && row.check.status !== "requires_input") {
      throw new ApiError("conflict", {
        detail: "This check has already been decided",
        hint: "Reload the queue: someone else may have decided it.",
      });
    }
    if (c.get("dryRun")) {
      return c.json(
        checkJson({
          ...row,
          check: { ...row.check, status: decision, documentKey: null, selfieKey: null },
        }),
        200,
      );
    }
    const { evidenceKeys } = await checks(await c.get("db")()).review(
      id,
      decision,
      staff.id,
      note,
      {
        ip: actor.ip,
        requestId: actor.requestId,
      },
    );
    await deleteFiles(c, { media: [], private: evidenceKeys });
    const [after] = await data.checks.list({ limit: 1, status: "all", id });
    notify(
      c,
      await checks(await c.get("db")()).contactOf(row.user.id),
      checkDecidedNotice(c, row.check.kind, decision, note),
    );
    return c.json(checkJson(after ?? row), 200);
  },
);

admin.openapi(
  createRoute({
    method: "post",
    path: `${CHECKS}/{id}/double-checked`,
    summary: "Double-check a check that approved itself",
    description:
      "A VEVO email whose PDF passed everything approves itself and waits in `status=double_check` (D-78). This says staff looked at it and it's right: the email is deleted from the private bucket and what was noted from it from the record, as on any decision. If it isn't right, unverify it instead. Audited (`check.double_checked`).",
    tags: ["Admin"],
    request: { params: IdParams },
    responses: {
      200: ok(Check, "The check, double-checked"),
      ...errors,
      ...notFound,
      409: problemResponse("It isn't waiting for a double-check"),
    },
  }),
  async (c) => {
    const { data, staff, actor } = await requireStaff(c, "checks:review");
    const id = pathId(c, "check", CHECKS);
    const [row] = await data.checks.list({ limit: 1, status: "all", id });
    if (!row) missing("check", CHECKS);
    if (!awaitingDoubleCheck(row.check)) {
      throw new ApiError("conflict", {
        detail: "This check isn't waiting for a double-check",
        hint: `Reload the list: someone may have double-checked or unverified it, or its email was deleted after ${VEVO_DOUBLE_CHECK_DAYS} days.`,
      });
    }
    if (c.get("dryRun")) {
      return c.json(checkJson({ ...row, check: { ...row.check, documentKey: null } }), 200);
    }
    const { evidenceKeys } = await checks(await c.get("db")()).doubleChecked(id, staff.id, {
      ip: actor.ip,
      requestId: actor.requestId,
    });
    await deleteFiles(c, { media: [], private: evidenceKeys });
    const [after] = await data.checks.list({ limit: 1, status: "all", id });
    return c.json(checkJson(after ?? row), 200);
  },
);

admin.openapi(
  createRoute({
    method: "post",
    path: `${CHECKS}/{id}/unverify`,
    summary: "Unverify a check",
    description:
      "Takes back a passed check of any kind (ID, right to work, a qualification): it fails with `reason`, its verification ID goes, and it stops counting. The person is emailed the reason and asked to verify it again from their account. For an ID check by Vericheck, Vericheck forgets the person first (D-25); a VEVO email kept for a double-check is deleted (D-78). Audited (`check.unverified`).",
    tags: ["Admin"],
    request: {
      params: IdParams,
      body: body(
        z.object({
          reason: z.string().trim().min(3).max(500).openapi({
            description: "Why, in words the person can act on: they're told it as it is.",
            example: "The name on your certificate doesn't match your profile.",
          }),
        }),
      ),
    },
    responses: {
      200: ok(
        z.object({ id: z.string(), kind: z.string(), status: z.string() }),
        "The check, no longer verified",
      ),
      ...errors,
      ...notFound,
      409: problemResponse("It isn't a passed check"),
    },
  }),
  async (c) => {
    const { data, actor } = await requireStaff(c, "checks:review");
    const id = pathId(c, "check", CHECKS);
    const check = await data.checks.find(id);
    if (!check) missing("check", CHECKS);
    const { reason } = c.req.valid("json");
    if (check.status !== "verified") {
      throw new ApiError("conflict", {
        detail: "Only a passed check can be unverified",
        hint:
          check.status === "pending"
            ? "Decide it in the Checks queue instead."
            : "Reload the page: it may have changed.",
      });
    }
    const json = (status: string) => ({
      id: encodeId("check", check.id),
      kind: check.kind,
      status,
    });
    if (c.get("dryRun")) return c.json(json("failed"), 200);
    // Vericheck forgets their face first, so verifying again starts afresh (D-25).
    if (check.kind === "identity" && check.personId) await forgetPeople(c, [check.personId]);
    const db = await c.get("db")();
    const { check: after, evidenceKeys } = await checks(db).unverify(id, reason, actor);
    await deleteFiles(c, { media: [], private: evidenceKeys });
    const kind = KIND_NAMES[check.kind as keyof typeof KIND_NAMES] ?? "check";
    // No topic: it always goes, as they can't switch off hearing that a verification was taken back.
    notify(c, await checks(db).contactOf(check.userId), {
      subject: `Your ${kind} is no longer verified`,
      title: `Your ${kind} is no longer verified`,
      body: `${reason} Please verify it again from your account.`,
      action: "Verify again",
      url: appUrl(c, "/account/verify"),
    });
    return c.json(json(after.status), 200);
  },
);

// ---------------------------------------------------------------------------
// Claims
// ---------------------------------------------------------------------------

const Claim = z
  .object({
    id: z.string().openapi({ example: "clm_01k6q2x8h4f7tbn3m9vz5cdr0e" }),
    status: z.enum(["pending_email", "pending_owners", "pending_review", "approved", "rejected"]),
    method: z.enum(["email", "phone", "call", "owners", "review"]).openapi({
      description:
        "`email`: proven by the code or link sent to the listing's email. `phone`: by the code texted to the listing's mobile (D-22). `call`: by the code read out in a call to its landline. `owners`: decided by one of the salon's owners (D-62). `review`: staff decide.",
    }),
    salon: z.object({
      id: z.string(),
      name: z.string(),
      suburb: z.string(),
      state: z.string(),
      email: z.string().nullable(),
      phone: z.string().nullable(),
      path: z.string(),
      has_owner: z.boolean(),
    }),
    claimant: z.object({
      id: z.string(),
      name: z.string(),
      email: z.string().nullable(),
      phone: z.string().nullable(),
    }),
    contact_name: z.string(),
    contact_phone: z.string(),
    abn_given: z.string().nullable().openapi({
      description: "Null when the claimant proved it by code without giving one (D-22).",
    }),
    listing_abn: z.string().nullable(),
    abn_matches: z.boolean().nullable().openapi({
      description: "Whether the ABN given is the listing's. Null when the listing had none.",
    }),
    abr_name: z
      .string()
      .nullable()
      .openapi({ description: "The registered name the ABR gave for the ABN, if looked up." }),
    decided_by: z.string().nullable(),
    decision_note: z.string().nullable(),
    decided_at: z.string().nullable(),
    created_at: z.string(),
  })
  .openapi("AdminClaim");

type ClaimRow = Awaited<ReturnType<BackOffice["claims"]["list"]>>[number];

/** How the claimant proved it, or is proving it: staff review unless a code, link or owner did. */
function proofOf(claim: ClaimRow["claim"]): "email" | "phone" | "call" | "owners" | "review" {
  if (claim.decidedBy?.startsWith("owner:")) return "owners";
  if (claim.decidedBy === "sms-code") return "phone";
  if (claim.decidedBy === "call-code") return "call";
  if (claim.decidedBy === "email-link" || claim.decidedBy === "email-code") return "email";
  if (claim.status === "pending_email") return claim.verifyVia ?? "email";
  if (claim.status === "pending_owners") return claim.verifyVia ?? "review";
  return "review";
}

function claimJson(row: ClaimRow) {
  const { claim, salon, claimant } = row;
  return {
    id: encodeId("claim", claim.id),
    status: claim.status,
    method: proofOf(claim),
    salon: {
      id: encodeId("salon", salon.id),
      name: salon.name,
      suburb: salon.suburb,
      state: salon.state,
      email: salon.email,
      phone: salon.phone,
      path: salonPath(salon),
      has_owner: salon.hasOwner,
    },
    claimant: {
      id: encodeId("user", claimant.id),
      name: claimant.name,
      email: realEmail(claimant.email),
      phone: claimant.phoneNumber,
    },
    contact_name: claim.contactName,
    contact_phone: claim.phone,
    abn_given: claim.abn,
    listing_abn: salon.abn,
    abn_matches: salon.abn && claim.abn ? salon.abn === claim.abn : null,
    abr_name: claim.abnEntityName,
    decided_by: claim.decidedBy,
    decision_note: claim.decisionNote,
    decided_at: iso(claim.decidedAt),
    created_at: claim.createdAt.toISOString(),
  };
}

admin.openapi(
  createRoute({
    method: "get",
    path: CLAIMS,
    summary: "Claims on directory listings",
    description:
      "`open` (the default): waiting for staff, for the salon's owners (D-62), or for the claimant's code. `all`: every claim. Newest first.",
    tags: ["Admin"],
    request: { query: PaginationQuery.extend({ status: z.enum(["open", "all"]).default("open") }) },
    responses: { 200: ok(Page(Claim), "A page of claims"), ...errors },
  }),
  async (c) => {
    const { data } = await requireStaff(c, "claims:review");
    const { limit, cursor, status } = c.req.valid("query");
    const rows = await data.claims.list({ limit: limit + 1, before: decodeCursor(cursor), status });
    return c.json(
      page(rows, limit, (row) => row.claim.id, claimJson),
      200,
    );
  },
);

async function findClaim(c: Context<AppEnv>, data: BackOffice): Promise<ClaimRow> {
  const [row] = await data.claims.list({ limit: 1, status: "all", id: pathId(c, "claim", CLAIMS) });
  return row ?? missing("claim", CLAIMS);
}

admin.openapi(
  createRoute({
    method: "post",
    path: `${CLAIMS}/{id}/approve`,
    summary: "Approve a claim",
    description:
      "The claimant becomes an owner of the listing, and an unclaimed listing counts as checked (D-62). On an unclaimed listing, other open claims on it are rejected; on a listing that already has owners, they're emailed (D-11). An ABN is public, so check the person first (D-62's checklist): call the business on a number you find yourself, a code word in its Instagram bio or on its website, or a recent bill or lease emailed to support. `note` says how. Confirmed with a passkey (action `claim.approve`, target the claim's ID).",
    tags: ["Admin"],
    request: {
      params: IdParams,
      body: body(z.object({ note: Note.optional(), confirmation: Confirmation })),
    },
    responses: {
      200: ok(Claim, "The claim, approved"),
      ...errors,
      ...notFound,
      409: problemResponse("Already decided"),
    },
  }),
  async (c) => {
    const ctx = await requireStaff(c, "claims:review");
    const { data, staff } = ctx;
    const row = await findClaim(c, data);
    const { note, confirmation } = c.req.valid("json");
    // Nobody approves their own claim: another staff member decides it.
    if (row.claimant?.email && row.claimant.email.toLowerCase() === staff.email.toLowerCase()) {
      throw new ApiError("forbidden", {
        detail: "This claim is from your own account",
        hint: "Ask another staff member to review it.",
      });
    }
    if (c.get("dryRun"))
      return c.json(claimJson({ ...row, claim: { ...row.claim, status: "approved" } }), 200);
    // It makes someone an owner of a business: confirmed with a passkey.
    const actor = await requireConfirmation(
      c,
      ctx,
      "claim.approve",
      encodeId("claim", row.claim.id),
      confirmation,
    );
    const decided = await claims(await c.get("db")()).approve(row.claim.id, staff.id, note, actor);
    notify(c, decided.contact, {
      subject: `You now manage ${decided.salon.name} on Salon Staff`,
      title: `Your claim for ${decided.salon.name} was approved`,
      body: "You can now update the listing and post jobs.",
      action: "Open your salon",
      url: appUrl(c, `/employer/${encodeId("salon", decided.salon.id)}`),
    });
    tellOwnersAboutClaim(c, decided.otherOwners, decided.salon, decided.claim.contactName);
    return c.json(claimJson((await findClaim(c, data)) ?? row), 200);
  },
);

admin.openapi(
  createRoute({
    method: "post",
    path: `${CLAIMS}/{id}/reject`,
    summary: "Reject a claim",
    description:
      "`reason` from `CLAIM_REJECT_REASONS` (`note` adds to it), or `other` with `note` saying why; no `reason` counts as `other`. The claimant is told.",
    tags: ["Admin"],
    request: {
      params: IdParams,
      body: body(
        z.object({
          reason: z.enum(CLAIM_REJECT_REASON_VALUES).optional(),
          note: Note.optional(),
        }),
      ),
    },
    responses: {
      200: ok(Claim, "The claim, rejected"),
      ...errors,
      ...notFound,
      409: problemResponse("Already decided"),
    },
  }),
  async (c) => {
    const { data, staff, actor } = await requireStaff(c, "claims:review");
    const row = await findClaim(c, data);
    const input = c.req.valid("json");
    const note = claimRejectionMessage(input.reason ?? "other", input.note);
    if (note === null) {
      throw new ApiError("validation_failed", {
        detail: "Say why it was rejected: the claimant is told",
        hint: "Send `note`, at least 3 characters, or pick a `reason`.",
        errors: [{ path: "note", message: "Required when the reason is other" }],
      });
    }
    if (c.get("dryRun"))
      return c.json(claimJson({ ...row, claim: { ...row.claim, status: "rejected" } }), 200);
    const decided = await claims(await c.get("db")()).reject(row.claim.id, staff.id, note, actor);
    notify(c, decided.contact, {
      subject: `Your claim for ${row.salon.name} wasn't approved`,
      title: `Your claim for ${row.salon.name} wasn't approved`,
      body: note,
      action: "Add your salon",
      url: appUrl(c, "/employer/onboarding"),
    });
    return c.json(claimJson(await findClaim(c, data)), 200);
  },
);
