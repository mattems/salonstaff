/**
 * Job roles (D-72): every staff member sees them with how much each is used; owners add, change,
 * reorder and retire them. Nothing is deleted. Every change is audited.
 */
import { createRoute, z } from "@hono/zod-openapi";
import { JobRoleError, type JobRoleUsage } from "@salonstaff/db";
import {
  ApiError,
  JOB_ROLE_GROUP_VALUES,
  JOB_ROLE_LIMITS,
  type JobRoleInfo,
  roleSlugProblem,
} from "@salonstaff/shared";
import { problemResponse } from "../lib/openapi";
import { requireStaff } from "../lib/staff-context";
import { admin, body, errors, ok } from "./admin";

const LIST = "/admin/v1/job-roles";

const AdminJobRole = z
  .object({
    value: z.string().openapi({
      example: "stylist",
      description:
        "What jobs and profiles store. Made from the label when the role is added; never changes.",
    }),
    label: z.string().openapi({ example: "Hairdresser / Stylist" }),
    slug: z
      .string()
      .openapi({ example: "hairdresser", description: "Its listing page, /jobs/{slug}." }),
    group: z.enum(JOB_ROLE_GROUP_VALUES),
    popular: z.boolean().openapi({
      description: "Under the home page's search, and first in a listing's filters.",
    }),
    retired: z.boolean().openapi({
      description: "Not offered for new jobs or profiles; those that have it keep it.",
    }),
    live_jobs: z.number().int().openapi({ description: "Live jobs with this role now." }),
    jobs: z
      .number()
      .int()
      .openapi({ description: "Every job with it, drafts and closed ones too." }),
    profiles: z.number().int().openapi({ description: "Job seekers' profiles that list it." }),
  })
  .openapi("AdminJobRole");

const RoleList = z.object({ data: z.array(AdminJobRole) });

const Label = z.string().trim().min(1).max(JOB_ROLE_LIMITS.labelMax);
const Slug = z.string().trim().min(1).max(JOB_ROLE_LIMITS.slugMax);

const NEVER_USED: JobRoleUsage = { liveJobs: 0, jobs: 0, profiles: 0 };

const roleJson = (role: JobRoleInfo, usage: JobRoleUsage = NEVER_USED) => ({
  ...role,
  live_jobs: usage.liveJobs,
  jobs: usage.jobs,
  profiles: usage.profiles,
});

/** A change the rules refuse, as the field it's about. */
function refused(error: unknown): never {
  if (!(error instanceof JobRoleError)) throw error;
  throw new ApiError(error.field === "order" ? "conflict" : "validation_failed", {
    detail: error.message,
    hint:
      error.field === "order"
        ? `Load the list again with GET ${LIST} and send the whole order.`
        : "Fix the field listed in `errors` and send the request again.",
    errors: [{ path: error.field, message: error.message }],
  });
}

const notFound = (value: string) =>
  new ApiError("not_found", {
    detail: `No job role ${value}`,
    hint: `List them with GET ${LIST} and use a \`value\` from there.`,
  });

admin.openapi(
  createRoute({
    method: "get",
    path: LIST,
    summary: "Job roles",
    description:
      "Every job role in the order the website and app show them, retired ones too, with how much each is used.",
    tags: ["Admin"],
    responses: { 200: ok(RoleList, "The roles"), ...errors },
  }),
  async (c) => {
    const { data } = await requireStaff(c, "job_roles:read");
    const [roles, usage] = await Promise.all([data.jobRoles.list(), data.jobRoles.usage()]);
    return c.json({ data: roles.map((r) => roleJson(r, usage.get(r.value))) }, 200);
  },
);

admin.openapi(
  createRoute({
    method: "post",
    path: LIST,
    summary: "Add a job role",
    description:
      "Added at the end of the list and offered straight away on the website, and in the app the next time it loads the account. Its `value` is made from the label. The slug can't be a state's (`nsw`) or one another role has, or had. Audited as `job_role.added`.",
    tags: ["Admin"],
    request: {
      body: body(
        z.object({
          label: Label,
          slug: Slug,
          group: z.enum(JOB_ROLE_GROUP_VALUES),
          popular: z.boolean().default(false),
        }),
      ),
    },
    responses: {
      201: ok(AdminJobRole, "The role"),
      ...errors,
      400: problemResponse("Not a label or slug that can be used"),
    },
  }),
  async (c) => {
    const { data, actor } = await requireStaff(c, "job_roles:manage");
    const input = c.req.valid("json");
    if (c.get("dryRun")) {
      const problem = roleSlugProblem(input.slug);
      if (problem) refused(new JobRoleError("slug", problem));
      return c.json(roleJson({ value: "new_role", ...input, retired: false }), 201);
    }
    const role = await data.jobRoles.add(input, actor).catch(refused);
    return c.json(roleJson(role), 201);
  },
);

admin.openapi(
  createRoute({
    method: "patch",
    path: `${LIST}/{value}`,
    summary: "Change a job role",
    description:
      "Send only what changes. A new slug moves the role's listing pages there; the old addresses answer with a 301 to the new ones, for good, and no other role can take the old slug. Retiring takes the role out of pickers and filters for new jobs and profiles; the jobs and profiles that have it keep it, and its pages stay. Audited as `job_role.changed`, with before and after.",
    tags: ["Admin"],
    request: {
      params: z.object({
        value: z.string().openapi({ param: { name: "value", in: "path" }, example: "stylist" }),
      }),
      body: body(
        z
          .object({
            label: Label,
            slug: Slug,
            group: z.enum(JOB_ROLE_GROUP_VALUES),
            popular: z.boolean(),
            retired: z.boolean(),
          })
          .partial(),
      ),
    },
    responses: {
      200: ok(AdminJobRole, "The role, after"),
      ...errors,
      400: problemResponse("Not a label or slug that can be used"),
      404: problemResponse("No such role"),
    },
  }),
  async (c) => {
    const { data, actor } = await requireStaff(c, "job_roles:manage");
    const { value } = c.req.valid("param");
    const changes = c.req.valid("json");
    const usage = await data.jobRoles.usage();
    if (c.get("dryRun")) {
      const role = (await data.jobRoles.list()).find((r) => r.value === value);
      if (!role) throw notFound(value);
      const given = Object.fromEntries(
        Object.entries(changes).filter(([, v]) => v !== undefined),
      ) as Partial<JobRoleInfo>;
      return c.json(roleJson({ ...role, ...given }, usage.get(value)), 200);
    }
    const role = await data.jobRoles.change(value, changes, actor).catch(refused);
    if (!role) throw notFound(value);
    return c.json(roleJson(role, usage.get(value)), 200);
  },
);

admin.openapi(
  createRoute({
    method: "put",
    path: `${LIST}/order`,
    summary: "Reorder the job roles",
    description:
      "Every role's `value`, retired ones too, in the order the website and app should show them. Refused (409) if it doesn't name every role once, as when someone added one since the list was loaded. Audited as `job_roles.reordered`.",
    tags: ["Admin"],
    request: { body: body(z.object({ values: z.array(z.string()).min(1).max(500) })) },
    responses: {
      200: ok(RoleList, "The roles, in their new order"),
      ...errors,
      409: problemResponse("The order doesn't name every role once"),
    },
  }),
  async (c) => {
    const { data, actor } = await requireStaff(c, "job_roles:manage");
    const { values } = c.req.valid("json");
    const [roles, usage] = await Promise.all([data.jobRoles.list(), data.jobRoles.usage()]);
    if (c.get("dryRun")) {
      const byValue = new Map(roles.map((r) => [r.value, r]));
      const ordered = values.map((v) => byValue.get(v));
      if (ordered.some((r) => !r) || values.length !== roles.length) {
        refused(new JobRoleError("order", "The order must name every role once"));
      }
      return c.json(
        { data: (ordered as JobRoleInfo[]).map((r) => roleJson(r, usage.get(r.value))) },
        200,
      );
    }
    const after = await data.jobRoles.reorder(values, actor).catch(refused);
    return c.json({ data: after.map((r) => roleJson(r, usage.get(r.value))) }, 200);
  },
);
