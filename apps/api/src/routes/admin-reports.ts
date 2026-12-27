/**
 * Reports of salons' messages, job ads and pages, and of job seekers (D-28, D-81): a queue for
 * staff. Deciding one only records what staff did; acting on it (taking an ad down, suspending the
 * salon, banning someone) is done from its own page, with its own checks.
 */
import { createRoute, z } from "@hono/zod-openapi";
import type { BackOffice } from "@salonstaff/db";
import {
  ApiError,
  encodeId,
  REPORT_ABOUT,
  REPORT_OUTCOMES,
  REPORT_REASON_VALUES,
  salonPath,
} from "@salonstaff/shared";
import { problemResponse } from "../lib/openapi";
import { decodeCursor, PaginationQuery } from "../lib/pagination";
import { requireStaff } from "../lib/staff-context";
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

const REPORTS = "/admin/v1/reports";

const Report = z
  .object({
    id: z.string().openapi({ example: "rpt_01k6q2x8h4f7tbn3m9vz5cdr0e" }),
    about: z.enum(REPORT_ABOUT).openapi({
      description:
        "What was reported: the salon's `messages`, a `job` ad, the `salon`'s page, or a `job_seeker` (reported by the salon).",
    }),
    reason: z.enum(REPORT_REASON_VALUES),
    note: z.string().openapi({ description: "The reporter's own words, if any." }),
    blocked: z
      .boolean()
      .openapi({ description: "They blocked the salon, or the job seeker, as they reported it." }),
    reports: z.number().int().openapi({
      description: "Every report on the same salon, or the same job seeker, this one included.",
    }),
    job: z
      .object({ id: z.string(), title: z.string() })
      .nullable()
      .openapi({ description: "The ad, for `job`, while it exists." }),
    job_seeker: z
      .object({ id: z.string(), name: z.string() })
      .nullable()
      .openapi({ description: "Who was reported, for `job_seeker`." }),
    copy: z.object({ title: z.string(), text: z.string() }).nullable().openapi({
      description: "The ad's, page's or profile's words when it was reported. Null for `messages`.",
    }),
    salon: z.object({
      id: z.string(),
      name: z.string(),
      suburb: z.string(),
      state: z.string(),
      status: z.string(),
      path: z.string(),
    }),
    reporter: z.object({
      id: z.string(),
      name: z.string(),
      email: z.string().nullable(),
      phone: z.string().nullable(),
    }),
    messages: z
      .array(
        z.object({
          from: z.enum(["salon", "seeker"]),
          sender_name: z.string(),
          body: z.string(),
          created_at: z.string(),
        }),
      )
      .openapi({
        description: "The conversation's last messages when it was reported, oldest first.",
      }),
    outcome: z.enum(REPORT_OUTCOMES).nullable(),
    staff_note: z.string().nullable(),
    reported_at: z.string(),
    decided_at: z.string().nullable(),
  })
  .openapi("AdminReport");

type ReportRow = Awaited<ReturnType<BackOffice["reports"]["list"]>>[number];

function reportJson(row: ReportRow) {
  const { report, salon, reporter } = row;
  return {
    id: encodeId("report", report.id),
    reason: report.reason,
    note: report.note,
    blocked: report.blocked,
    about: report.about,
    reports: row.reports,
    job: row.job?.id ? { id: encodeId("job", row.job.id), title: row.job.title } : null,
    job_seeker: row.reported?.id
      ? { id: encodeId("user", row.reported.id), name: row.reported.name }
      : null,
    copy: report.copy,
    salon: {
      id: encodeId("salon", salon.id),
      name: salon.name,
      suburb: salon.suburb,
      state: salon.state,
      status: salon.status,
      path: salonPath(salon),
    },
    reporter: {
      id: encodeId("user", reporter.id),
      name: reporter.name,
      email: realEmail(reporter.email),
      phone: reporter.phoneNumber,
    },
    messages: report.messages.map((m) => ({
      from: m.from,
      sender_name: m.senderName,
      body: m.body,
      created_at: m.createdAt,
    })),
    outcome: report.outcome,
    staff_note: report.staffNote,
    reported_at: report.createdAt.toISOString(),
    decided_at: iso(report.decidedAt),
  };
}

admin.openapi(
  createRoute({
    method: "get",
    path: REPORTS,
    summary: "Reports",
    description:
      "From job seekers about a salon's messages, from anyone signed in about a job ad or a salon's page, and from salons about a job seeker (D-28, D-81). `open` (the default): not decided yet, oldest first. `all`: every one, newest first.",
    tags: ["Admin"],
    request: {
      query: PaginationQuery.extend({ status: z.enum(["open", "all"]).default("open") }),
    },
    responses: { 200: ok(Page(Report), "A page of reports"), ...errors },
  }),
  async (c) => {
    const { data } = await requireStaff(c, "reports:review");
    const { limit, cursor, status } = c.req.valid("query");
    const rows = await data.reports.list({
      limit: limit + 1,
      before: decodeCursor(cursor),
      status,
    });
    return c.json(
      page(rows, limit, (row) => row.report.id, reportJson),
      200,
    );
  },
);

admin.openapi(
  createRoute({
    method: "post",
    path: `${REPORTS}/{id}/decision`,
    summary: "Decide a report",
    description:
      "Records what staff did: `actioned` (the ad was taken down, the salon warned or suspended, or someone banned, from their own pages) or `dismissed` (nothing needed). `note` says what and why. Whoever reported it isn't told.",
    tags: ["Admin"],
    request: {
      params: IdParams,
      body: body(
        z.object({
          outcome: z.enum(REPORT_OUTCOMES),
          note: z.string().trim().max(500).default(""),
        }),
      ),
    },
    responses: {
      200: ok(Report, "The report, decided"),
      ...errors,
      ...notFound,
      409: problemResponse("It has already been decided"),
    },
  }),
  async (c) => {
    const { data, staff, actor } = await requireStaff(c, "reports:review");
    const id = pathId(c, "report", REPORTS);
    const [row] = await data.reports.list({ limit: 1, status: "all", id });
    if (!row) missing("report", REPORTS);
    const { outcome, note } = c.req.valid("json");
    const conflict = () =>
      new ApiError("conflict", {
        detail: "This report has already been decided",
        hint: "Reload the queue: someone else may have decided it.",
      });
    if (row.report.decidedAt) throw conflict();
    if (c.get("dryRun")) {
      return c.json(
        reportJson({
          ...row,
          report: { ...row.report, outcome, staffNote: note || null, decidedAt: new Date() },
        }),
        200,
      );
    }
    if (!(await data.reports.decide(id, { outcome, note, staffId: staff.id }, actor)))
      throw conflict();
    const [after] = await data.reports.list({ limit: 1, status: "all", id });
    return c.json(reportJson(after ?? row), 200);
  },
);
