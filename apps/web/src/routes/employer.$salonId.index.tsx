import { Button } from "@salonstaff/ui/components/button";
import { Card, CardAction, CardHeader, CardTitle } from "@salonstaff/ui/components/card";
import { createFileRoute, Link } from "@tanstack/react-router";
import { AppLink } from "@/components/app-link";
import { CardTable } from "@/components/card-table";
import { SalonStatusBanner } from "@/components/employer";
import { EmptyState, PageHeader } from "@/components/page";
import { JobsTable } from "@/components/salon-jobs";
import { api, unwrap } from "@/lib/api";
import { layoutData } from "@/lib/salon-area";
import { privatePage } from "@/lib/seo";

export const Route = createFileRoute("/employer/$salonId/")({
  loader: async ({ params, parentMatchPromise }) => {
    const [salon, jobs] = await Promise.all([
      layoutData(parentMatchPromise),
      api.GET("/v1/employer/salons/{salonId}/jobs", {
        params: { path: { salonId: params.salonId } },
      }),
    ]);
    return { salon, jobs: unwrap(jobs).items };
  },
  head: ({ loaderData }) => privatePage(loaderData?.salon.name ?? "Your salon"),
  component: Dashboard,
});

function Dashboard() {
  const { salon, jobs } = Route.useLoaderData();
  const salonId = salon.id;
  const owner = salon.role === "owner";
  return (
    <div className="space-y-6">
      <PageHeader
        title={salon.name}
        description={
          <>
            {salon.suburb} {salon.state} ·{" "}
            {salon.listed ? (
              <AppLink href={salon.path} className="underline">
                Your public page
              </AppLink>
            ) : (
              "No public page"
            )}
          </>
        }
        actions={
          <div className="flex flex-wrap gap-2">
            {owner && (
              <Button asChild variant="outline">
                <Link to="/employer/$salonId/settings" params={{ salonId }}>
                  Salon details
                </Link>
              </Button>
            )}
            {salon.status === "active" && (
              <Button asChild>
                <Link to="/employer/jobs/new" search={{ salon: salonId }}>
                  Post a job
                </Link>
              </Button>
            )}
          </div>
        }
      />
      <SalonStatusBanner salon={salon} />

      {jobs.length === 0 ? (
        <EmptyState
          title="No jobs yet"
          description="Post your first job to start getting applicants."
          action={
            salon.status === "active" && (
              <Button asChild>
                <Link to="/employer/jobs/new" search={{ salon: salonId }}>
                  Post a job
                </Link>
              </Button>
            )
          }
        />
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>Jobs</CardTitle>
            <CardAction>
              <Button asChild size="sm" variant="outline">
                <Link to="/employer/applicants" search={{ salon: salonId }}>
                  See applicants
                </Link>
              </Button>
            </CardAction>
          </CardHeader>
          <CardTable>
            <JobsTable jobs={jobs} showSalon={false} />
          </CardTable>
        </Card>
      )}
    </div>
  );
}
