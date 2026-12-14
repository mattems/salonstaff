/** Checking the job roles a job or profile is given against the roles staff manage (D-72). */
import { type Executor, jobRoles } from "@salonstaff/db";
import { ApiError } from "@salonstaff/shared";

/**
 * Refuses any of `values` that isn't a role we offer: not a role at all, or retired and not
 * among `kept` (what the job or profile has already, which it may keep).
 */
export async function requireOfferedRoles(
  db: Executor,
  field: string,
  values: readonly string[],
  kept: readonly string[] = [],
): Promise<void> {
  const unoffered = await jobRoles(db).unoffered(values, kept);
  if (unoffered.length === 0) return;
  throw new ApiError("validation_failed", {
    detail: `Not a role we offer: ${unoffered.join(", ")}`,
    hint: "Use a `value` from GET /v1/site/job-roles: for a new job or profile, one that isn't retired.",
    errors: [{ path: field, message: "Choose a role from the list" }],
  });
}
