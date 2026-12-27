/**
 * Reporting a job ad, a salon's page or a job seeker to staff, and a salon blocking a job seeker
 * (D-81). A job seeker reporting a salon's messages is in `conversations.ts` (D-28).
 */
import { createRoute, z } from "@hono/zod-openapi";
import { adReports, type SavedReport, salonConversations } from "@salonstaff/db";
import {
  ApiError,
  encodeId,
  type ReportAbout,
  type ReportReason,
  reportReasonsFor,
} from "@salonstaff/shared";
import type { Context } from "hono";
import type { AppEnv } from "../env";
import { userActor } from "../lib/actor";
import { problemResponse } from "../lib/openapi";
import { tellReviewers } from "../lib/report-alert";
import { createRouter } from "../lib/router";
import { errors, json, jsonBody, pathParam, SalonParams } from "../lib/schemas";
import { idFrom, requireActiveSalon, requireUser } from "../lib/session";

export const reportRoutes = createRouter();

const TAGS = ["Reports"];
const tooMany = problemResponse("Too many reports today");

/** What's sent to report something: the reasons depend on what it is. */
export const reportBody = (about: ReportAbout, name: string, block: string) =>
  z
    .object({
      reason: z.enum(
        reportReasonsFor(about).map((r) => r.value) as [ReportReason, ...ReportReason[]],
      ),
      note: z.string().trim().max(1000).default("").openapi({
        description: "What's wrong, in your words. Needed for `other`.",
      }),
      block: z
        .boolean()
        .default(about !== "job" && about !== "salon")
        .openapi({
          description: block,
        }),
    })
    .refine((b) => b.reason !== "other" || b.note.length >= 3, {
      path: ["note"],
      message: "Say what happened when the reason is other",
    })
    .openapi(name);

const Reported = z
  .object({
    id: z.string().openapi({ example: "rpt_01k6q2x8h4f7tbn3m9vz5cdr0e" }),
    blocked: z.boolean().openapi({ description: "Whether who you reported is now blocked." }),
  })
  .openapi("Reported");

const DRY_RUN_ID = encodeId("report", "00000000-0000-7000-8000-000000000000");

const BLOCK_SALON =
  "Also block the salon (job seekers only): it can't see your profile, message you or see your number. Default false.";

const JOB_HINT = "Use a job's `id` from GET /v1/jobs or GET /v1/jobs/by-path.";
const SALON_HINT = "Use a salon's `id` from GET /v1/salons or GET /v1/salons/by-path.";
const CANDIDATE_HINT =
  "Use a `candidateId` from GET /v1/employer/salons/{salonId}/applicants or GET /v1/employer/conversations.";

const IdParams = (example: string) => z.object({ id: pathParam("id", example) });

/** Whoever is signed in, as someone who can report an ad or a page. */
async function reporter(c: Context<AppEnv>) {
  const session = await requireUser(c);
  const seeker = session.user.kind === "seeker";
  return {
    seeker,
    who: seeker ? "A job seeker" : "Someone from a salon",
    actor: userActor(c, session.user.id),
    reports: adReports(await c.get("db")(), { userId: session.user.id, seeker }),
  };
}

const reportedJson = (report: SavedReport) => ({
  id: encodeId("report", report.id),
  blocked: report.blocked,
});

reportRoutes.openapi(
  createRoute({
    method: "post",
    path: "/v1/jobs/{id}/report",
    summary: "Report a job ad",
    description:
      "Sends it to Salon Staff's staff with a copy of the ad's words (D-81). The salon isn't told who reported it. 10 reports a day, of any kind.",
    tags: TAGS,
    request: {
      params: IdParams("job_01k6q2x8h4f7tbn3m9vz5cdr0e"),
      ...jsonBody(reportBody("job", "ReportJob", BLOCK_SALON)),
    },
    responses: {
      201: json(Reported, "Reported"),
      400: errors[400],
      401: errors[401],
      404: errors[404],
      429: tooMany,
    },
  }),
  async (c) => {
    const { reports, seeker, who, actor } = await reporter(c);
    const id = idFrom("job", c.req.valid("param").id, "job", JOB_HINT);
    const input = c.req.valid("json");
    const missing = () =>
      new ApiError("not_found", { detail: "No job ad with that ID", hint: JOB_HINT });
    if (c.get("dryRun")) {
      if (!(await reports.hasJob(id))) throw missing();
      return c.json({ id: DRY_RUN_ID, blocked: input.block && seeker }, 201);
    }
    const report = await reports.job(id, input, actor);
    if (!report) throw missing();
    tellReviewers(c, report, { who, reason: input.reason });
    return c.json(reportedJson(report), 201);
  },
);

reportRoutes.openapi(
  createRoute({
    method: "post",
    path: "/v1/salons/{id}/report",
    summary: "Report a salon's page",
    description:
      "Its words or its photos: sends it to Salon Staff's staff with a copy of the page's words (D-81). The salon isn't told who reported it. 10 reports a day, of any kind.",
    tags: TAGS,
    request: {
      params: IdParams("sln_01k6q2x8h4f7tbn3m9vz5cdr0e"),
      ...jsonBody(reportBody("salon", "ReportSalonPage", BLOCK_SALON)),
    },
    responses: {
      201: json(Reported, "Reported"),
      400: errors[400],
      401: errors[401],
      404: errors[404],
      429: tooMany,
    },
  }),
  async (c) => {
    const { reports, seeker, who, actor } = await reporter(c);
    const id = idFrom("salon", c.req.valid("param").id, "salon", SALON_HINT);
    const input = c.req.valid("json");
    const missing = () =>
      new ApiError("not_found", { detail: "No salon page with that ID", hint: SALON_HINT });
    if (c.get("dryRun")) {
      if (!(await reports.hasSalon(id))) throw missing();
      return c.json({ id: DRY_RUN_ID, blocked: input.block && seeker }, 201);
    }
    const report = await reports.salon(id, input, actor);
    if (!report) throw missing();
    tellReviewers(c, report, { who, reason: input.reason });
    return c.json(reportedJson(report), 201);
  },
);

// ---------- A salon, about a job seeker ----------

const CandidateParams = SalonParams.extend({
  userId: pathParam("userId", "usr_01k6q2x8h4f7tbn3m9vz5cdr0e"),
});

reportRoutes.openapi(
  createRoute({
    method: "post",
    path: "/v1/employer/salons/{salonId}/candidates/{userId}/report",
    summary: "Report a job seeker",
    description:
      "Someone who applied, who you're talking to, or whose profile you can see. Sends it to Salon Staff's staff with a copy of your conversation's last 20 messages and their profile's words (D-81), and blocks them unless `block` is false. They aren't told who reported them. 10 reports a day, of any kind.",
    tags: TAGS,
    request: {
      params: CandidateParams,
      ...jsonBody(
        reportBody(
          "job_seeker",
          "ReportCandidate",
          "Also block them: they can't write to your salon or apply for its jobs. Default true.",
        ),
      ),
    },
    responses: {
      201: json(Reported, "Reported"),
      400: errors[400],
      401: errors[401],
      403: errors[403],
      404: errors[404],
      429: tooMany,
    },
  }),
  async (c) => {
    const { salonId, userId } = c.req.valid("param");
    const { salon, session, actor } = await requireActiveSalon(c, salonId);
    const seekerId = idFrom("user", userId, "candidate", CANDIDATE_HINT);
    const input = c.req.valid("json");
    const scope = salonConversations(await c.get("db")(), salon.id);
    if (c.get("dryRun")) {
      const person = await scope.checkPerson(seekerId);
      return c.json({ id: DRY_RUN_ID, blocked: input.block || person.blocked }, 201);
    }
    const report = await scope.report(seekerId, input, session.user.id, actor);
    tellReviewers(c, report, { who: salon.name, reason: input.reason });
    return c.json(reportedJson(report), 201);
  },
);

for (const blocked of [true, false]) {
  reportRoutes.openapi(
    createRoute({
      method: blocked ? "put" : "delete",
      path: "/v1/employer/salons/{salonId}/blocked-candidates/{userId}",
      summary: blocked ? "Block a job seeker" : "Unblock a job seeker",
      description: blocked
        ? "They can't write to your salon or apply for its jobs, and your team can't write to them, until someone on it unblocks them (D-81). They aren't told they're blocked: they see the salon isn't taking messages or applications from them. Blocking twice is fine."
        : "They can write to your salon and apply for its jobs again (D-81).",
      tags: TAGS,
      request: { params: CandidateParams },
      responses: {
        200: json(
          z.object({ blocked: z.boolean() }).openapi("CandidateBlocked"),
          blocked ? "Blocked" : "Unblocked",
        ),
        401: errors[401],
        403: errors[403],
        404: errors[404],
      },
    }),
    async (c) => {
      const { salonId, userId } = c.req.valid("param");
      const { salon, session, actor } = await requireActiveSalon(c, salonId);
      const seekerId = idFrom("user", userId, "candidate", CANDIDATE_HINT);
      const scope = salonConversations(await c.get("db")(), salon.id);
      if (c.get("dryRun")) await scope.checkPerson(seekerId);
      else await scope.block(seekerId, blocked, session.user.id, actor);
      return c.json({ blocked }, 200);
    },
  );
}
