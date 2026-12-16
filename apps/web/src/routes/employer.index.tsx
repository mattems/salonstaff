import { Badge } from "@salonstaff/ui/components/badge";
import { Button } from "@salonstaff/ui/components/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@salonstaff/ui/components/card";
import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { CardTable } from "@/components/card-table";
import { ContactLink } from "@/components/contact";
import { EmptyState, Notice, PageHeader } from "@/components/page";
import { JobsTable } from "@/components/salon-jobs";
import { api, unwrap } from "@/lib/api";
import { formatDate } from "@/lib/format";
import { forBusiness } from "@/lib/salon-area";
import { privatePage } from "@/lib/seo";

/**
 * Hiring across your business's salons (D-20, D-76): what's live, who's new, who's waiting for a
 * reply, and each salon. With no salon yet you start by adding one.
 */
export const Route = createFileRoute("/employer/")({
  loader: async (context) => {
    const { jobs, conversations, salons, businessId } = await forBusiness(
      context,
      async (businessId) => {
        const query = { params: { query: { businessId } } };
        const [jobs, conversations, salons] = await Promise.all([
          api.GET("/v1/employer/jobs", query),
          api.GET("/v1/employer/conversations", query),
          // The full details (launch terms, listings) of each salon.
          api.GET("/v1/employer/salons"),
        ]);
        return { jobs, conversations, salons, businessId };
      },
    );
    const all = unwrap(salons).items;
    if (all.length === 0) throw redirect({ to: "/employer/onboarding" });
    return {
      jobs: unwrap(jobs).items,
      conversations: unwrap(conversations).items,
      salons: businessId ? all.filter((s) => s.business?.id === businessId) : all,
    };
  },
  head: () => privatePage("Overview"),
  component: Overview,
});

function Overview() {
  const { jobs, conversations, salons } = Route.useLoaderData();
  const { me } = Route.useRouteContext();
  const firstName = me.name.trim().split(/\s+/)[0];
  const several = salons.length > 1;
  const live = jobs.filter((job) => job.status === "published");
  const newApplicants = jobs.reduce((sum, job) => sum + job.newApplicants, 0);
  const waiting = conversations.filter((c) => c.unreadMessages > 0);
  const stuck = salons.filter((salon) => salon.status !== "active");
  // Requests to pay waiting for an owner (D-76): for whoever can pay, or who asked.
  const requests = jobs.flatMap((job) => job.paymentRequests);
  const canPay = salons.some((salon) => salon.canPay);
  return (
    <div className="space-y-6">
      <PageHeader
        title={firstName ? `Hi ${firstName}` : "Overview"}
        description={
          several
            ? `Here's how hiring is going across your ${salons.length} salons.`
            : `Here's how hiring is going at ${salons[0]?.name}.`
        }
        actions={
          <Button asChild>
            <Link to="/employer/jobs/new">Post a job</Link>
          </Button>
        }
      />

      {stuck.map((salon) => (
        <Notice key={salon.id} tone="destructive" title={`${salon.name} is ${salon.status}`}>
          {salon.statusReason ?? "Its jobs aren't shown."}{" "}
          <ContactLink className="underline underline-offset-4">Contact us</ContactLink> and we'll
          sort it out.
        </Notice>
      ))}

      {requests.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Waiting for payment</CardTitle>
            <CardDescription>
              {canPay
                ? "Your team asked an owner to pay for these."
                : "You asked an owner to pay for these."}
            </CardDescription>
            {canPay && (
              <CardAction>
                <Button asChild size="sm" variant="outline">
                  <Link to="/employer/billing" search={{}}>
                    Billing
                  </Link>
                </Button>
              </CardAction>
            )}
          </CardHeader>
          <CardContent>
            <ul className="divide-y">
              {requests.map((request) => (
                <li key={request.id}>
                  <Link
                    to="/employer/$salonId/jobs/$id"
                    params={{ salonId: request.salon.id, id: request.job.id }}
                    className="flex items-center gap-2 py-2 text-sm hover:underline"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{request.job.title}</span>
                      <span className="block truncate text-muted-foreground text-xs">
                        {request.kind === "featured" ? "Featuring" : "A listing"}
                        {several && ` · ${request.salon.name}`}
                        {request.requestedBy && ` · asked by ${request.requestedBy.name}`} ·{" "}
                        {formatDate(request.createdAt)}
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Live jobs" value={live.length} to="/employer/jobs" />
        <Stat
          label="New applicants"
          value={newApplicants}
          to="/employer/applicants"
          search={{ status: "submitted" }}
        />
        <Stat label="Messages to answer" value={waiting.length} to="/employer/messages" />
        <Stat
          label="Drafts"
          value={jobs.filter((j) => j.status === "draft").length}
          to="/employer/jobs"
          search={{ show: "drafts" }}
        />
      </div>

      {waiting.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Messages to answer</CardTitle>
            <CardAction>
              <Button asChild size="sm" variant="outline">
                <Link to="/employer/messages">All messages</Link>
              </Button>
            </CardAction>
          </CardHeader>
          <CardContent>
            <ul className="grid gap-x-6 divide-y sm:grid-cols-2 sm:divide-y-0">
              {waiting.slice(0, 6).map((c) => (
                <li key={`${c.salon.id}-${c.candidateId}`}>
                  <Link
                    to="/employer/messages"
                    search={{ salon: c.salon.id, with: c.candidateId }}
                    className="flex items-center gap-2 py-2 text-sm hover:underline"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">
                        {c.name || "Deleted account"}
                      </span>
                      <span className="block truncate text-muted-foreground text-xs">
                        {several && `${c.salon.name} · `}
                        {formatDate(c.lastMessageAt)}
                      </span>
                    </span>
                    <Badge>{c.unreadMessages}</Badge>
                  </Link>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Live jobs</CardTitle>
          <CardAction>
            <Button asChild size="sm" variant="outline">
              <Link to="/employer/jobs">All jobs</Link>
            </Button>
          </CardAction>
        </CardHeader>
        {live.length === 0 ? (
          <CardContent>
            <EmptyState
              title="No live jobs"
              description="Post a job to start getting applicants."
              action={
                <Button asChild>
                  <Link to="/employer/jobs/new">Post a job</Link>
                </Button>
              }
            />
          </CardContent>
        ) : (
          <CardTable>
            <JobsTable jobs={live} showSalon={several} />
          </CardTable>
        )}
      </Card>

      {several && (
        <section className="space-y-3">
          <h2 className="font-semibold text-lg">Your salons</h2>
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {salons.map((salon) => {
              const theirs = jobs.filter((job) => job.salon.id === salon.id);
              return (
                <Card key={salon.id} size="sm">
                  <CardHeader>
                    <CardTitle>
                      <Link
                        to="/employer/$salonId"
                        params={{ salonId: salon.id }}
                        className="hover:underline"
                      >
                        {salon.name}
                      </Link>
                    </CardTitle>
                    <CardDescription>
                      {salon.suburb} {salon.state} · {salon.role === "owner" ? "Owner" : "Manager"}
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="text-muted-foreground text-sm">
                    {theirs.filter((j) => j.status === "published").length} live ·{" "}
                    {theirs.reduce((sum, j) => sum + j.newApplicants, 0)} new applicants
                    {salon.unreadMessages > 0 && ` · ${salon.unreadMessages} unread`}
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}

function Stat({
  label,
  value,
  to,
  search,
}: {
  label: string;
  value: number;
  to: "/employer/jobs" | "/employer/applicants" | "/employer/messages";
  search?: { status: "submitted" } | { show: "drafts" };
}) {
  return (
    <Link to={to} search={search}>
      <Card size="sm" className="transition-colors hover:bg-muted/50">
        <CardHeader>
          <CardDescription>{label}</CardDescription>
          <CardTitle className="text-3xl tabular-nums">{value}</CardTitle>
        </CardHeader>
      </Card>
    </Link>
  );
}
