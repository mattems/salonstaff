import { BRAND } from "@salonstaff/shared";
import { Button } from "@salonstaff/ui/components/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@salonstaff/ui/components/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@salonstaff/ui/components/table";
import { createFileRoute, Link, redirect, useRouter } from "@tanstack/react-router";
import { toast } from "sonner";
import { CardTable } from "@/components/card-table";
import { ContactLink } from "@/components/contact";
import { FormMessage, formText, SubmitButton, TextField, useAction } from "@/components/form";
import { Notice, PageHeader } from "@/components/page";
import { PageTabs, tabOf } from "@/components/page-tabs";
import { api, type Schemas, unwrap } from "@/lib/api";
import { dollars, formatDate } from "@/lib/format";
import { forBusiness, layoutData } from "@/lib/salon-area";
import { privatePage } from "@/lib/seo";

/**
 * The billing of the business you're working in (D-76), for owners and anyone who can pay, in tabs
 * (D-77): payments (requests to pay waiting, and what's been paid, with the salon and job each was
 * for), prices (listings left and the free period), and (owners) the name invoices are made out to.
 * Paying happens on each job: Pay and publish, or Feature.
 */
const TABS = ["payments", "prices", "business"] as const;
type Tab = (typeof TABS)[number];

export const Route = createFileRoute("/employer/billing")({
  validateSearch: (
    search: Record<string, unknown>,
  ): { business?: string | undefined; tab?: Tab | undefined } => ({
    // From an email's link (D-76): the business it's about. The layout makes it the one you're in.
    business: typeof search.business === "string" ? search.business : undefined,
    tab: tabOf(TABS, search.tab),
  }),
  loader: async (context) => {
    const billing = await forBusiness(context, async (businessId) =>
      businessId
        ? api.GET("/v1/employer/businesses/{businessId}/billing", {
            params: { path: { businessId } },
          })
        : null,
    );
    const { business } = await layoutData(context.parentMatchPromise);
    if (!business?.canPay || billing?.response.status !== 200) throw redirect({ to: "/employer" });
    return { business, billing: unwrap(billing) };
  },
  head: () => privatePage("Billing"),
  component: Billing,
});

const KIND = {
  single_listing: "Job listing",
  featured: "Featured job",
  // Before D-32.
  salon_plan: "Salon Plan",
  founding_plan: "Salon Plan",
} as const;

const PAYMENT = { pending: "Pending", paid: "Paid", failed: "Failed" } as const;

function Billing() {
  const { business, billing } = Route.useLoaderData();
  const action = useAction();
  const owner = business.role === "owner";
  const staffFree = billing.freeUntil !== null && new Date(billing.freeUntil) > new Date();
  const several = business.salons > 1;
  // Failed payments aren't listed: a checkout abandoned, expired or declined charged nothing. (One
  // that paid the wrong amount fails too, B-6; staff refund it, and Stripe's page still shows it.)
  const payments = billing.payments.filter((p) => p.status !== "failed");
  const anyPending = payments.some((p) => p.status === "pending");
  const { tab } = Route.useSearch();
  const navigate = Route.useNavigate();

  const go = (call: () => Promise<{ url: string }>) =>
    action.run(async () => {
      const { url } = await call();
      window.location.href = url;
    });
  // Stripe's page for the invoice, where it and the receipt can be downloaded.
  const invoice = (paymentId: string) =>
    go(async () => {
      const links = unwrap(
        await api.GET("/v1/employer/businesses/{businessId}/billing/payments/{paymentId}/invoice", {
          params: { path: { businessId: business.id, paymentId } },
        }),
      );
      return { url: links.url };
    });
  const portal = () =>
    go(async () =>
      unwrap(
        await api.POST("/v1/employer/businesses/{businessId}/billing/portal", {
          params: { path: { businessId: business.id } },
        }),
      ),
    );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Billing"
        description={`For ${billing.business.name}${several ? ` and its ${business.salons} salons` : ""}. You pay for each job from its page.`}
        actions={
          owner &&
          billing.billingOn &&
          payments.some((p) => p.invoice) && (
            <Button variant="outline" disabled={action.pending} onClick={portal}>
              Invoices and saved card
            </Button>
          )
        }
      />
      {!billing.billingOn && (
        <Notice title="Payments aren't switched on yet">
          <ContactLink subject="billing" className="underline">
            Contact us
          </ContactLink>{" "}
          to pay for a listing or feature a job.
        </Notice>
      )}
      <FormMessage message={action.message} />
      <PageTabs
        value={tab}
        onChange={(next) => void navigate({ search: (s) => ({ ...s, tab: next }), replace: true })}
        tabs={[
          {
            value: "payments",
            label: "Payments",
            content: (
              <div className="space-y-6">
                {billing.requests.length > 0 && <RequestsCard requests={billing.requests} />}
                {payments.length === 0 ? (
                  <p className="text-muted-foreground">No payments yet.</p>
                ) : (
                  <Card>
                    <CardHeader>
                      <CardTitle>What you've paid</CardTitle>
                    </CardHeader>
                    <CardTable>
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Date</TableHead>
                            <TableHead>What</TableHead>
                            {several && <TableHead>Salon</TableHead>}
                            <TableHead>Amount</TableHead>
                            {anyPending && <TableHead>Status</TableHead>}
                            <TableHead>
                              <span className="sr-only">Invoice</span>
                            </TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {payments.map((payment) => (
                            <TableRow key={payment.id}>
                              <TableCell>{formatDate(payment.createdAt)}</TableCell>
                              <TableCell>
                                {KIND[payment.kind]}
                                {payment.job && payment.salon && (
                                  <>
                                    {": "}
                                    <Link
                                      to="/employer/$salonId/jobs/$id"
                                      params={{ salonId: payment.salon.id, id: payment.job.id }}
                                      className="underline"
                                    >
                                      {payment.job.title}
                                    </Link>
                                  </>
                                )}
                              </TableCell>
                              {several && <TableCell>{payment.salon?.name ?? "–"}</TableCell>}
                              <TableCell>{dollars(payment.amountCents)}</TableCell>
                              {anyPending && <TableCell>{PAYMENT[payment.status]}</TableCell>}
                              <TableCell className="text-right">
                                {/* Stripe's page for it, where the invoice and receipt download. */}
                                {payment.invoice && (
                                  <Button
                                    variant="link"
                                    className="h-auto p-0"
                                    disabled={action.pending}
                                    onClick={() => invoice(payment.id)}
                                  >
                                    Invoice
                                  </Button>
                                )}
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </CardTable>
                  </Card>
                )}
              </div>
            ),
          },
          {
            value: "prices",
            label: "Prices",
            content: (
              <div className="grid gap-4 md:grid-cols-3">
                <Card>
                  <CardHeader>
                    <CardTitle>Job listings</CardTitle>
                    <CardDescription>
                      {billing.freeListings
                        ? `Free for now. Later ${dollars(billing.prices.singleListingCents)} a job, live for ${billing.prices.listingDays} days.`
                        : `${dollars(billing.prices.singleListingCents)} a job, live for ${billing.prices.listingDays} days, paid as you publish it.`}
                      {!billing.freeListings &&
                        staffFree &&
                        ` Free for your business until ${formatDate(billing.freeUntil)}.`}
                      {billing.listingCredits > 0 &&
                        ` You have ${billing.listingCredits} listing${billing.listingCredits === 1 ? "" : "s"} left, for any of your salons.`}
                    </CardDescription>
                  </CardHeader>
                </Card>
                <Card>
                  <CardHeader>
                    <CardTitle>Featured</CardTitle>
                    <CardDescription>
                      {dollars(billing.prices.featuredCents)} to show a live job first in search
                      until its listing ends. Feature a job from its page.
                    </CardDescription>
                  </CardHeader>
                </Card>
                <Card>
                  <CardHeader>
                    <CardTitle>Hiring a lot?</CardTitle>
                    <CardDescription>
                      Groups and busy salons can{" "}
                      <ContactLink subject="volume_pricing" className="underline">
                        ask us about volume pricing
                      </ContactLink>
                      , or email{" "}
                      <a href={`mailto:${BRAND.supportEmail}`} className="underline">
                        {BRAND.supportEmail}
                      </a>
                      .
                    </CardDescription>
                  </CardHeader>
                </Card>
              </div>
            ),
          },
          ...(owner
            ? [
                {
                  value: "business" as const,
                  label: "Business name",
                  content: (
                    <BusinessNameCard businessId={business.id} name={billing.business.name} />
                  ),
                },
              ]
            : []),
        ]}
      />
    </div>
  );
}

/** Requests to pay from people who can't (D-76): open the job to pay, or decline here. */
function RequestsCard({ requests }: { requests: Schemas["PaymentRequest"][] }) {
  const router = useRouter();
  const action = useAction();
  const decline = (request: Schemas["PaymentRequest"]) =>
    action.run(async () => {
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
  return (
    <Card>
      <CardHeader>
        <CardTitle>Asked to pay</CardTitle>
        <CardDescription>Your team asked for these. Open a job to pay for it.</CardDescription>
      </CardHeader>
      <CardTable>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Job</TableHead>
              <TableHead>For</TableHead>
              <TableHead>Asked by</TableHead>
              <TableHead>Asked</TableHead>
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {requests.map((request) => (
              <TableRow key={request.id}>
                <TableCell className="font-medium">
                  {request.job.title}
                  <span className="block text-muted-foreground text-xs">{request.salon.name}</span>
                </TableCell>
                <TableCell>{request.kind === "featured" ? "Featuring" : "A listing"}</TableCell>
                <TableCell>{request.requestedBy?.name ?? "–"}</TableCell>
                <TableCell>{formatDate(request.createdAt)}</TableCell>
                <TableCell>
                  <div className="flex flex-wrap justify-end gap-2">
                    <Button asChild size="sm">
                      <Link
                        to="/employer/$salonId/jobs/$id"
                        params={{ salonId: request.salon.id, id: request.job.id }}
                      >
                        Open the job
                      </Link>
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={action.pending}
                      onClick={() => decline(request)}
                    >
                      Decline
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardTable>
      <CardContent>
        <FormMessage message={action.message} />
      </CardContent>
    </Card>
  );
}

/** Owners name the business: what invoices and invites are made out to. */
function BusinessNameCard({ businessId, name }: { businessId: string; name: string }) {
  const router = useRouter();
  const action = useAction();
  return (
    <Card>
      <CardHeader>
        <CardTitle>Business name</CardTitle>
        <CardDescription>What invoices and team invites are made out to.</CardDescription>
      </CardHeader>
      <CardContent>
        <form
          className="grid max-w-lg gap-4 sm:grid-cols-[1fr_auto] sm:items-end"
          onSubmit={action.submit(async (form) => {
            const { name: next = "" } = formText(form);
            unwrap(
              await api.PATCH("/v1/employer/businesses/{businessId}", {
                params: { path: { businessId } },
                body: { name: next },
              }),
            );
            toast.success("Saved");
            await router.invalidate();
          })}
        >
          <TextField
            label="Name"
            name="name"
            defaultValue={name}
            required
            minLength={2}
            maxLength={120}
            error={action.errors.name}
          />
          <SubmitButton pending={action.pending}>Save</SubmitButton>
        </form>
        <FormMessage message={action.message} />
      </CardContent>
    </Card>
  );
}
