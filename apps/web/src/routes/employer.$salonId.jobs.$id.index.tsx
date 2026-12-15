import { formatYearsWanted } from "@salonstaff/shared";
import { Badge } from "@salonstaff/ui/components/badge";
import { Button } from "@salonstaff/ui/components/button";
import { createFileRoute, Link, notFound, useRouter } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { AppLink } from "@/components/app-link";
import {
  type ApplicantSearch,
  ApplicantsBrowser,
  applicantDeps,
  loadApplicants,
  validateApplicantSearch,
} from "@/components/applicants";
import { payPath } from "@/components/employer";
import { Notice, PageHeader, Section } from "@/components/page";
import { ApiProblem, api, errorMessage, type Schemas, unwrap } from "@/lib/api";
import { useFeatures } from "@/lib/features";
import { dollars, employmentLabel, formatDate, roleLabel } from "@/lib/format";
import { useSalon } from "@/lib/salon-area";
import { privatePage } from "@/lib/seo";

/** The applicants' filters, and back from checkout: `?payment=success` or `cancelled`. */
type JobSearch = ApplicantSearch & { payment?: "success" | "cancelled" | undefined };

export const Route = createFileRoute("/employer/$salonId/jobs/$id/")({
  validateSearch: (search: Record<string, unknown>): JobSearch => ({
    ...validateApplicantSearch(search),
    payment:
      search.payment === "success" || search.payment === "cancelled" ? search.payment : undefined,
  }),
  loaderDeps: ({ search }) => applicantDeps(search),
  loader: async ({ params, deps }) => {
    // The job and its applicants together, not one after the other (D-57): the address has the
    // job's ID. If the job isn't there, the page is a 404 and the applicants are never used.
    const applicants = loadApplicants(deps, { salonId: params.salonId, jobId: params.id });
    applicants.catch(() => {});
    const result = await api.GET("/v1/employer/salons/{salonId}/jobs/{id}", {
      params: { path: { salonId: params.salonId, id: params.id } },
    });
    if (result.response.status === 404) throw notFound();
    return { job: unwrap(result), applicants: await applicants };
  },
  head: ({ loaderData }) => privatePage(loaderData?.job.title ?? "Job"),
  component: JobPage,
});

const STATUS = { draft: "Draft", published: "Live", expired: "Expired", closed: "Closed" } as const;

/** How a live job was paid for (`entitlementOf`'s `via`, or staff), as the salon reads it. */
const PAID_VIA: Record<string, string> = {
  free: "free",
  free_period: "free launch period",
  credit: "one of your business's listings",
  staff: "added by Salon Staff",
};

function JobPage() {
  const { job, applicants } = Route.useLoaderData();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  return (
    <div className="space-y-6">
      <PageHeader
        title={job.title}
        description={
          <>
            <Badge variant={job.status === "published" ? "default" : "outline"}>
              {STATUS[job.status]}
            </Badge>{" "}
            {job.featured && job.status === "published" && (
              <>
                <Badge variant="secondary">Featured</Badge>{" "}
              </>
            )}
            {roleLabel(job.role)} · {employmentLabel(job.employmentType)} · {job.suburb} {job.state}
            {job.pay && ` · ${job.pay}${job.hidePay ? " (hidden from job seekers)" : ""}`}
            {job.minYearsExperience &&
              ` · ${formatYearsWanted(job.minYearsExperience)}${job.hideMinYearsExperience ? " (hidden from job seekers)" : ""}`}
          </>
        }
        actions={<JobActions job={job} />}
      />
      {search.payment === "success" && (
        <Notice title="Thanks, your payment went through">
          {job.status === "published"
            ? "It's done."
            : "The job goes live as soon as the payment is confirmed: reload in a minute."}
        </Notice>
      )}
      {search.payment === "cancelled" && (
        <Notice title="Payment cancelled">Nothing was charged.</Notice>
      )}
      {job.status === "published" && job.expiresAt && (
        <p className="text-muted-foreground text-sm">
          Live until {formatDate(job.expiresAt)}
          {job.paidVia && PAID_VIA[job.paidVia] && ` (${PAID_VIA[job.paidVia]})`}.
        </p>
      )}
      <Section title={`Applicants (${applicants.total})`}>
        <ApplicantsBrowser
          data={applicants}
          search={search}
          onSearch={(next) =>
            void navigate({ search: { ...next, payment: undefined }, replace: true })
          }
          emptyMessage={
            job.status === "published"
              ? "We'll let you know when someone applies."
              : "Publish the job to start getting applicants."
          }
        />
      </Section>
    </div>
  );
}

type Kind = "single_listing" | "featured";

function JobActions({ job }: { job: Schemas["SalonJob"] }) {
  const router = useRouter();
  const { salonId } = Route.useParams();
  const { me } = Route.useRouteContext();
  const [pending, setPending] = useState(false);
  const [problem, setProblem] = useState<ApiProblem | null>(null);
  const salon = useSalon();
  const { featuredPriceCents, listingPriceCents } = useFeatures();
  const path = { params: { path: { salonId, id: job.id } } };

  async function run(step: () => Promise<void>) {
    setPending(true);
    setProblem(null);
    try {
      await step();
    } catch (error) {
      if (error instanceof ApiProblem) setProblem(error);
      else toast.error(errorMessage(error));
    } finally {
      setPending(false);
    }
  }
  /** To checkout (Stripe, or the mock one locally): the page comes back here after. */
  const pay = (kind: Kind) =>
    run(async () => {
      const { url } = unwrap(
        await api.POST("/v1/employer/salons/{salonId}/jobs/{id}/checkout", {
          ...path,
          body: { kind },
        }),
      );
      window.location.href = url;
      // Leaving: stay pending until the page goes.
      await new Promise(() => {});
    });
  const ask = (kind: Kind) =>
    run(async () => {
      unwrap(
        await api.POST("/v1/employer/salons/{salonId}/jobs/{id}/payment-requests", {
          ...path,
          body: { kind },
        }),
      );
      toast.success("We've asked your business's owners");
      await router.invalidate();
    });
  const withdraw = (request: Schemas["PaymentRequest"]) =>
    run(async () => {
      unwrap(
        await api.DELETE("/v1/employer/payment-requests/{id}", {
          params: { path: { id: request.id } },
        }),
      );
      toast.success("Request withdrawn");
      await router.invalidate();
    });
  const decline = (request: Schemas["PaymentRequest"]) =>
    run(async () => {
      const note = window.prompt("Decline the request? Add a note for them if you like.", "");
      if (note === null) return;
      unwrap(
        await api.POST("/v1/employer/payment-requests/{id}/decline", {
          params: { path: { id: request.id } },
          body: { note: note.trim() || null },
        }),
      );
      toast.success("Declined: they've been told");
      await router.invalidate();
    });
  const act = (kind: "publish" | "close") =>
    run(async () => {
      unwrap(
        kind === "publish"
          ? await api.POST("/v1/employer/salons/{salonId}/jobs/{id}/publish", path)
          : await api.POST("/v1/employer/salons/{salonId}/jobs/{id}/close", path),
      );
      toast.success(kind === "publish" ? "Your job is live" : "Job closed");
      await router.invalidate();
    });

  const live = job.status === "published";
  const taken = job.removedReason !== null;
  const route = payPath(salon);
  const waiting = (kind: Kind) => job.paymentRequests.find((r) => r.kind === kind);
  const listingAsked = waiting("single_listing");
  const featureAsked = waiting("featured");
  const canFeature = live && !job.featured && !taken;
  const mine = (request: Schemas["PaymentRequest"] | undefined) =>
    request?.requestedBy?.userId === me.id;

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        {live ? (
          <Button variant="outline" disabled={pending} onClick={() => act("close")}>
            Close job
          </Button>
        ) : taken ? null : route === "pay" ? (
          <Button disabled={pending} onClick={() => pay("single_listing")}>
            Pay {dollars(listingPriceCents)} and publish
          </Button>
        ) : route === "ask" ? (
          !listingAsked && (
            <Button disabled={pending} onClick={() => ask("single_listing")}>
              Ask an owner to pay
            </Button>
          )
        ) : (
          <Button disabled={pending || route === "blocked"} onClick={() => act("publish")}>
            {job.status === "draft" ? "Publish" : "Relist"}
          </Button>
        )}
        <Button asChild variant="outline">
          <Link to="/employer/$salonId/jobs/$id/edit" params={{ salonId, id: job.id }}>
            Edit
          </Link>
        </Button>
        {canFeature &&
          (salon.canPay ? (
            <Button variant="outline" disabled={pending} onClick={() => pay("featured")}>
              Feature for {dollars(featuredPriceCents)}
            </Button>
          ) : (
            !featureAsked && (
              <Button variant="outline" disabled={pending} onClick={() => ask("featured")}>
                Ask an owner to feature it
              </Button>
            )
          ))}
        {job.status !== "draft" && (
          <Button asChild variant="ghost">
            <AppLink href={job.path}>View ad</AppLink>
          </Button>
        )}
      </div>
      {canFeature && !featureAsked && (
        <p className="text-muted-foreground text-sm">
          Featured jobs show first in search until the listing ends
          {job.expiresAt && ` (${formatDate(job.expiresAt)})`}.
        </p>
      )}
      {[listingAsked, featureAsked].map(
        (request) =>
          request &&
          !(request.kind === "single_listing" && live) && (
            <WaitingRequest
              key={request.id}
              request={request}
              canPay={salon.canPay}
              mine={mine(request)}
              pending={pending}
              price={request.kind === "featured" ? featuredPriceCents : listingPriceCents}
              onPay={() => pay(request.kind)}
              onDecline={() => decline(request)}
              onWithdraw={() => withdraw(request)}
            />
          ),
      )}
      {problem && <Notice tone="destructive">{problem.message}</Notice>}
    </div>
  );
}

/**
 * A request to pay for this job (D-76): someone who can pay sees who asked, with Pay and Decline;
 * who asked sees it waiting, and can withdraw it.
 */
function WaitingRequest({
  request,
  canPay,
  mine,
  pending,
  price,
  onPay,
  onDecline,
  onWithdraw,
}: {
  request: Schemas["PaymentRequest"];
  canPay: boolean;
  mine: boolean;
  pending: boolean;
  price: number;
  onPay: () => void;
  onDecline: () => void;
  onWithdraw: () => void;
}) {
  const what = request.kind === "featured" ? "featuring this job" : "a listing to publish this job";
  const who = mine ? "You" : (request.requestedBy?.name ?? "Someone");
  return (
    <Notice title={canPay ? `${who} asked you to pay for ${what}` : "Waiting for an owner to pay"}>
      <p>
        {canPay
          ? `Asked ${formatDate(request.createdAt)}.`
          : `${who} asked ${formatDate(request.createdAt)} for ${what}. We've told the owners.`}
      </p>
      <div className="mt-2 flex flex-wrap gap-2">
        {canPay && (
          <>
            <Button size="sm" disabled={pending} onClick={onPay}>
              Pay {dollars(price)}
              {request.kind === "featured" ? " to feature it" : " and publish"}
            </Button>
            <Button size="sm" variant="outline" disabled={pending} onClick={onDecline}>
              Decline
            </Button>
          </>
        )}
        {!canPay && mine && (
          <Button size="sm" variant="outline" disabled={pending} onClick={onWithdraw}>
            Withdraw
          </Button>
        )}
      </div>
    </Notice>
  );
}
