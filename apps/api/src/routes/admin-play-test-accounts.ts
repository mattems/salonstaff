/**
 * The accounts Google Play's pre-launch report leaves behind (D-59): listed so staff can check
 * them, and deleted together. Each route starts with `requireStaff`; deleting needs a passkey.
 */
import { createRoute, z } from "@hono/zod-openapi";
import { PLAY_TEST_CANDIDATES } from "@salonstaff/db";
import {
  ApiError,
  confirmationTargets,
  decodeId,
  describeDevice,
  encodeId,
} from "@salonstaff/shared";
import { problemResponse } from "../lib/openapi";
import { Confirmation, requireConfirmation } from "../lib/staff-confirmation";
import { requireStaff } from "../lib/staff-context";
import { admin, body, errors, ok, Reason, realEmail } from "./admin";
import { deleteFiles } from "./admin-users";

const LIST = "/admin/v1/play-test-accounts";
/** The most deleted in one go. */
const MAX_IDS = 100;

const PlayTestAccount = z
  .object({
    id: z.string().openapi({ example: "usr_01k6q2x8h4f7tbn3m9vz5cdr0e" }),
    name: z.string().openapi({ description: "The name Google gave the account." }),
    email: z.string().nullable(),
    created_at: z.string(),
    profile: z
      .object({
        name: z.string(),
        place: z.string().openapi({ example: "Melbourne VIC 3000" }),
      })
      .nullable()
      .openapi({
        description:
          "A job seeker profile it started, if any. It never has a verified mobile, so it is always Not set up.",
      }),
    last_sign_in: z
      .object({
        at: z.string(),
        ip: z.string().nullable(),
        user_agent: z.string().nullable().openapi({
          description: "Null once its sessions are gone; the audit log keeps only the address.",
        }),
        device: z.string().nullable().openapi({
          example: "Salon Staff app on Android",
          description: "Null with no user agent.",
        }),
      })
      .nullable(),
    addresses: z.array(z.string()).openapi({
      description: "Every address on record for it: all of them Google's own machines.",
    }),
  })
  .openapi("AdminPlayTestAccount");

admin.openapi(
  createRoute({
    method: "get",
    path: LIST,
    summary: "Accounts Google Play's test robot made",
    description: `Newest first. Google sign-in with a Gmail address, Not set up, nothing applied for or checked, every session from the Android app and every address on record in a block Google publishes for its own machines (D-59). The newest ${PLAY_TEST_CANDIDATES} accounts with the first signs are looked at.`,
    tags: ["Admin"],
    responses: {
      200: ok(z.object({ data: z.array(PlayTestAccount) }), "The accounts"),
      ...errors,
    },
  }),
  async (c) => {
    const { data } = await requireStaff(c, "users:read");
    const rows = await data.playTestAccounts.list();
    return c.json(
      {
        data: rows.map((row) => ({
          id: encodeId("user", row.user.id),
          name: row.user.name,
          email: realEmail(row.user.email),
          created_at: row.user.createdAt.toISOString(),
          profile: row.profile,
          last_sign_in: row.lastSignIn
            ? {
                at: row.lastSignIn.at.toISOString(),
                ip: row.lastSignIn.ip,
                user_agent: row.lastSignIn.userAgent,
                device: row.lastSignIn.userAgent ? describeDevice(row.lastSignIn.userAgent) : null,
              }
            : null,
          addresses: row.addresses,
        })),
      },
      200,
    );
  },
);

admin.openapi(
  createRoute({
    method: "delete",
    path: LIST,
    summary: "Delete accounts Google Play's test robot made",
    description: `Deletes each as deleting a person does, audited one by one with the reason. Every one is checked again first: if any is gone or no longer looks like the robot's, nothing is deleted. Up to ${MAX_IDS} at a time. Must be confirmed with your passkey (action \`user.delete_play_test\`, target \`confirmationTargets.playTestAccounts(ids)\`: how many, then the SHA-256 of the IDs sorted and joined by spaces).`,
    tags: ["Admin"],
    request: {
      body: body(
        z.object({
          ids: z.array(z.string()).min(1).max(MAX_IDS),
          reason: Reason,
          confirmation: Confirmation,
        }),
      ),
    },
    responses: {
      200: ok(
        z.object({ deleted: z.number().int(), ids: z.array(z.string()) }),
        "They are gone (or, in a dry run, would be)",
      ),
      ...errors,
      404: problemResponse("One of them doesn't exist: nothing was deleted"),
      409: problemResponse("One of them doesn't look like the robot's: nothing was deleted"),
    },
  }),
  async (c) => {
    const ctx = await requireStaff(c, "users:delete");
    const { ids, reason, confirmation } = c.req.valid("json");
    const given = [...new Set(ids)];
    const uuids = given.map((id) => {
      const uuid = decodeId("user", id);
      if (!uuid) {
        throw new ApiError("not_found", {
          detail: `No person with the ID ${id}`,
          hint: `List the accounts with GET ${LIST} and send \`id\`s from there.`,
        });
      }
      return uuid;
    });
    const actor = await requireConfirmation(
      c,
      ctx,
      "user.delete_play_test",
      await confirmationTargets.playTestAccounts(given),
      confirmation,
    );
    // A robot account has no checks (`playTestAccountOf` rules out any), so unlike deleting a
    // person there is nothing for Vericheck to forget first.
    const result = await ctx.data.playTestAccounts.delete(uuids, reason, actor, {
      dryRun: c.get("dryRun"),
    });
    if ("missing" in result) {
      throw new ApiError("not_found", {
        detail: `${result.missing.length === 1 ? "One of these accounts is" : `${result.missing.length} of these accounts are`} already gone, so nothing was deleted`,
        hint: "Someone may have deleted it already. Refresh the list and try again.",
      });
    }
    if ("refused" in result) {
      const [first] = result.refused;
      throw new ApiError("conflict", {
        detail: `${first ? `${realEmail(first.user.email) ?? first.user.name} doesn't look like an account Google Play's test robot made: ${first.because}` : "Not the robot's"} Nothing was deleted.`,
        hint: "Only accounts on the Play test accounts list can be deleted here. Delete anyone else from their own page.",
      });
    }
    if (!c.get("dryRun")) await deleteFiles(c, result.files);
    return c.json(
      { deleted: result.deleted.length, ids: result.deleted.map((u) => encodeId("user", u.id)) },
      200,
    );
  },
);
