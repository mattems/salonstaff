import { createFileRoute } from "@tanstack/react-router";
import {
  ApplicantsBrowser,
  applicantDeps,
  loadApplicants,
  validateApplicantSearch,
} from "@/components/applicants";
import { PageHeader } from "@/components/page";
import { api, unwrap } from "@/lib/api";
import { forBusiness, useSalons } from "@/lib/salon-area";
import { privatePage } from "@/lib/seo";

/** Everyone who applied for any job at your business's salons, filtered (D-17, D-20, D-76). */
export const Route = createFileRoute("/employer/applicants")({
  validateSearch: validateApplicantSearch,
  loaderDeps: ({ search }) => applicantDeps(search),
  loader: async ({ deps, ...context }) =>
    forBusiness(context, async (businessId) => {
      const [applicants, jobs] = await Promise.all([
        loadApplicants(deps, undefined, businessId),
        api.GET("/v1/employer/jobs", { params: { query: { businessId } } }),
      ]);
      return { applicants, jobs: unwrap(jobs).items };
    }),
  head: () => privatePage("Applicants"),
  component: Applicants,
});

function Applicants() {
  const { applicants, jobs } = Route.useLoaderData();
  const salons = useSalons();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  return (
    <div className="space-y-6">
      <PageHeader title="Applicants" />
      <ApplicantsBrowser
        data={applicants}
        search={search}
        onSearch={(next) => void navigate({ search: next, replace: true })}
        jobs={jobs.map((job) => ({
          id: job.id,
          title: salons.length > 1 ? `${job.title} (${job.salon.name})` : job.title,
          salonId: job.salon.id,
        }))}
        salons={salons}
        emptyMessage="When someone applies for one of your jobs, they'll show up here."
      />
    </div>
  );
}
