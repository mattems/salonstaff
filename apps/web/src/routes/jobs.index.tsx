import {
  AU_STATE_VALUES,
  type AuState,
  EMPLOYMENT_TYPE_VALUES,
  type EmploymentType,
  JOB_ROLE_VALUE_RE,
  roleSlugOf,
  slugify,
} from "@salonstaff/shared";
import { createFileRoute, redirect } from "@tanstack/react-router";
import { type JobSearchValues, searchHref } from "@/components/job-search";
import { JobsPage, jobsHead, loadJobsPath, pageNumber, searchJobs } from "@/components/jobs-pages";
import { isNear, parseNear } from "@/components/near-me";

const oneOf = <T extends string>(values: readonly T[], value: unknown): T | undefined =>
  values.includes(value as T) ? (value as T) : undefined;

const text = (value: unknown, max: number) =>
  typeof value === "string" && value.trim() ? value.trim().slice(0, max) : undefined;

interface JobsSearchParams extends JobSearchValues {
  page?: number | undefined;
}

/**
 * /jobs: every live job. With a keyword, an employment type, a suburb without a state or near me
 * it's a search (not indexed); role, state and suburb alone redirect to their landing page.
 */
export const Route = createFileRoute("/jobs/")({
  validateSearch: (search: Record<string, unknown>): JobsSearchParams => ({
    q: text(search.q, 100),
    role:
      typeof search.role === "string" && JOB_ROLE_VALUE_RE.test(search.role)
        ? search.role
        : undefined,
    state: oneOf<AuState>(AU_STATE_VALUES, search.state),
    suburb: slugify(text(search.suburb, 80) ?? "") || undefined,
    type: oneOf<EmploymentType>(EMPLOYMENT_TYPE_VALUES, search.type),
    ...parseNear(search),
    page: pageNumber(search.page),
  }),
  loaderDeps: ({ search }) => search,
  loader: async ({ deps, context }) => {
    const { page, ...values } = deps;
    // A role that isn't one of ours (any more) is dropped (D-72).
    if (values.role && !roleSlugOf(context.jobRoles, values.role)) {
      throw redirect({ href: searchHref({ ...values, role: undefined }), statusCode: 301 });
    }
    if (values.q || values.type || isNear(values) || (values.suburb && !values.state)) {
      return searchJobs(values, page);
    }
    if (values.role || values.state) {
      throw redirect({ href: searchHref(values), statusCode: 301 });
    }
    return loadJobsPath("/jobs", page);
  },
  head: ({ loaderData }) => jobsHead(loaderData),
  component: JobsIndex,
});

function JobsIndex() {
  return <JobsPage data={Route.useLoaderData()} />;
}
