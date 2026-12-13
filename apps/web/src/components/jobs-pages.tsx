/**
 * The /jobs pages (D-07): landing pages by role and place, job ads (open or closed), and
 * keyword searches. The API's `by-path` says what's at an address; a renamed ad answers with a
 * redirect, which becomes a 301.
 */
import { type AuState, type EmploymentType, type JobRole, richTextPlain } from "@salonstaff/shared";
import { notFound, redirect } from "@tanstack/react-router";
import { ApiProblem, api, type Schemas } from "@/lib/api";
import { employmentLabel, roleLabel } from "@/lib/format";
import { breadcrumbList, itemList, seo, withPage } from "@/lib/seo";
import { jobPosting } from "@/lib/structured-data";
import { JobAdPage } from "./job-ad";
import type { JobSearchValues } from "./job-search";
import { BrowseJobs, JobsListing, Pages } from "./jobs-listing";
import { describeNear, isNear, nearParams, nearQuery } from "./near-me";

export type JobsLanding = Extract<Schemas["JobsPath"], { kind: "landing" }>;
export type JobAd = Extract<Schemas["JobsPath"], { kind: "job" }>;
export type JobsSearch = { kind: "search"; values: JobSearchValues; jobs: Schemas["JobSearch"] };
export type JobsPageData = JobsLanding | JobAd | JobsSearch;

export interface PageSearch {
  page?: number | undefined;
}

export const pageNumber = (value: unknown) => {
  const n = Number(value);
  return Number.isInteger(n) && n > 1 && n <= 500 ? n : undefined;
};

/** Whatever's at a /jobs address: a landing page or an ad. Redirects and 404s are thrown. */
export async function loadJobsPath(path: string, page = 1): Promise<JobsLanding | JobAd> {
  const { data, error, response } = await api.GET("/v1/jobs/by-path", {
    params: { query: { path, page } },
  });
  if (response.status === 404 || response.status === 400) throw notFound();
  if (!data) throw new ApiProblem(response.status, error);
  if (data.kind === "redirect") throw redirect({ href: data.redirect, statusCode: 301 });
  // Past the last page of a listing: nothing here.
  if (data.kind === "landing" && page > 1 && page > data.jobs.pageCount) throw notFound();
  return data;
}

export async function searchJobs(values: JobSearchValues, page = 1): Promise<JobsSearch> {
  const { lat, lng, near, km, suburbName: _suburbName, ...filters } = values;
  const { data, error, response } = await api.GET("/v1/jobs", {
    params: { query: { ...filters, ...nearQuery({ lat, lng, near, km }), page } },
  });
  if (!data) throw new ApiProblem(response.status, error);
  return { kind: "search", values, jobs: data };
}

const describeJob = (job: Schemas["JobDetail"]) => {
  const pay = job.pay ? ` ${job.pay}.` : "";
  const text = richTextPlain(job.description).replace(/\s+/g, " ").trim();
  const intro = `${employmentLabel(job.employmentType)} ${roleLabel(job.role).toLowerCase()} job at ${job.salon.name} in ${job.suburb} ${job.state}.${pay}`;
  const full = `${intro} ${text}`;
  return full.length > 160 ? `${full.slice(0, 157).trimEnd()}…` : full;
};

export function jobsHead(data: JobsPageData | undefined) {
  if (!data) return {};
  if (data.kind === "job") {
    const { job } = data;
    return seo({
      title: `${job.title} job in ${job.suburb} ${job.state} – ${job.salon.name}`,
      description: describeJob(job),
      path: job.path,
      noindex: data.noindex,
      ogType: "article",
      image: job.salon.logoUrl,
      jsonLd: [jobPosting(job), breadcrumbList(data.breadcrumbs)],
    });
  }
  if (data.kind === "search") {
    return seo({
      title: "Search hair and beauty jobs",
      description: "Search hair and beauty jobs across Australia.",
      path: "/jobs",
      noindex: true,
    });
  }
  const { jobs } = data;
  const count = jobs.total === 1 ? "1 live job" : `${jobs.total} live jobs`;
  return seo({
    title: jobs.page > 1 ? `${data.heading} (page ${jobs.page})` : data.heading,
    description: `${count}: ${data.heading.toLowerCase()}. Apply with one profile on Salon Staff.`,
    path: withPage(data.path, jobs.page),
    noindex: data.noindex,
    jsonLd: [
      breadcrumbList(data.breadcrumbs),
      itemList(
        jobs.items.map((job) => job.path),
        (jobs.page - 1) * jobs.pageSize,
      ),
    ],
  });
}

export function JobsPage({ data }: { data: JobsPageData }) {
  if (data.kind === "job") return <JobAdPage ad={data} />;
  if (data.kind === "search") return <SearchView data={data} />;
  return <LandingView landing={data} />;
}

function LandingView({ landing }: { landing: JobsLanding }) {
  const { jobs } = landing;
  const values: JobSearchValues = {
    role: (landing.role ?? undefined) as JobRole | undefined,
    state: (landing.state ?? undefined) as AuState | undefined,
    suburb: landing.suburbSlug ?? undefined,
    suburbName: landing.suburbName ?? undefined,
  };
  return (
    <JobsListing
      crumbs={landing.breadcrumbs}
      heading={landing.heading}
      summary={
        jobs.total === 0
          ? "No live jobs here right now."
          : `${jobs.total} live job${jobs.total === 1 ? "" : "s"}, newest first`
      }
      values={values}
      jobs={jobs.items}
      total={jobs.total}
      empty={{ title: "No jobs here yet", description: "Try a wider search, or check back soon." }}
      pages={<Pages path={landing.path} page={jobs.page} pageCount={jobs.pageCount} />}
      after={
        !landing.role && !landing.state ? (
          <div className="rounded-t-[28px] bg-white pb-16 shadow-[0_-6px_24px_rgba(28,25,23,0.06)]">
            <BrowseJobs className="pt-9 sm:pt-14" />
          </div>
        ) : undefined
      }
    />
  );
}

function SearchView({ data }: { data: JobsSearch }) {
  const { jobs, values } = data;
  const found = `${jobs.total} job${jobs.total === 1 ? "" : "s"} found`;
  const words = values.q ? ` for “${values.q}”` : "";
  const near = isNear(values) ? ` ${describeNear(values)}, nearest first` : "";
  return (
    <JobsListing
      crumbs={[
        { name: "Jobs", path: "/jobs" },
        { name: "Search", path: "#search" },
      ]}
      heading="Search jobs"
      summary={`${found}${words}${near}`}
      values={values}
      jobs={jobs.items}
      total={jobs.total}
      empty={{ title: "No jobs match", description: "Try fewer words or a different filter." }}
      pages={
        <Pages
          path="/jobs"
          page={jobs.page}
          pageCount={jobs.pageCount}
          search={{
            q: values.q,
            role: values.role,
            state: values.state,
            suburb: values.suburb,
            type: values.type as EmploymentType | undefined,
            ...nearParams(values),
          }}
        />
      }
    />
  );
}
