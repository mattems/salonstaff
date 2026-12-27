import type { SavedReport } from "@salonstaff/db";
import { REPORT_REASONS, type ReportReason } from "@salonstaff/shared";
import type { Context } from "hono";
import type { AppEnv } from "../env";
import { sendEmail } from "./notify";

/** Tells the staff who review reports, so it's looked at within 24 hours (D-28, the terms). */
export function tellReviewers(
  c: Context<AppEnv>,
  report: SavedReport,
  from: { who: string; reason: ReportReason },
) {
  const reason = REPORT_REASONS.find((r) => r.value === from.reason)?.label ?? from.reason;
  for (const reviewer of report.reviewers) {
    sendEmail(c, reviewer, {
      subject: `New report about ${report.name}`,
      title: `${from.who} reported ${report.name}`,
      body: `Reason: ${reason}. The report and a copy of what was reported are in the Reports queue. Look at it within 24 hours.`,
      action: "Open the Reports queue",
      url: `${c.env.ADMIN_ORIGIN}/reports`,
    });
  }
}
