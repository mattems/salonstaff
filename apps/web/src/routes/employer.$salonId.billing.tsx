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
import { createFileRoute, redirect } from "@tanstack/react-router";
import { CardTable } from "@/components/card-table";
import { ContactLink } from "@/components/contact";
import { EntitlementSummary } from "@/components/employer";
import { FormMessage, useAction } from "@/components/form";
import { Notice, PageHeader } from "@/components/page";
import { api, unwrap } from "@/lib/api";
import { dollars, formatDate } from "@/lib/format";
import { layoutData } from "@/lib/salon-area";
import { privatePage } from "@/lib/seo";

interface BillingSearch {
  status?: "success" | "cancelled" | undefined;
}

export const Route = createFileRoute("/employer/$salonId/billing")({
  validateSearch: (search: Record<string, unknown>): BillingSearch => ({
    status:
      search.status === "success" || search.status === "cancelled" ? search.status : undefined,
  }),
  loader: async ({ params, parentMatchPromise }) => {
    const [salon, billing] = await Promise.all([
      layoutData(parentMatchPromise),
      api.GET("/v1/employer/salons/{salonId}/billing", {
        params: { path: { salonId: params.salonId } },
      }),
    ]);
    if (salon.role !== "owner") {
      throw redirect({ to: "/employer/$salonId", params: { salonId: params.salonId } });
    }
    return unwrap(billing);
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
  const billing = Route.useLoaderData();
  const { salonId } = Route.useParams();
  const path = { params: { path: { salonId } } };
  const { status } = Route.useSearch();
  const action = useAction();
  const staffFree = billing.freeUntil !== null && new Date(billing.freeUntil) > new Date();

  const go = (call: () => Promise<{ url: string }>) =>
    action.run(async () => {
      const { url } = await call();
      window.location.href = url;
    });
  const buyListing = () =>
    go(async () =>
      unwrap(
        await api.POST("/v1/employer/salons/{salonId}/billing/checkout", {
          ...path,
          body: { kind: "single_listing" },
        }),
      ),
    );
  // Stripe's page for the invoice (where it and the receipt can be downloaded), or its PDF.
  const invoice = (paymentId: string, as: "page" | "pdf") =>
    go(async () => {
      const links = unwrap(
        await api.GET("/v1/employer/salons/{salonId}/billing/payments/{paymentId}/invoice", {
          params: { path: { salonId, paymentId } },
        }),
      );
      return { url: as === "pdf" ? links.pdfUrl : links.url };
    });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Billing"
        description={
          <EntitlementSummary
            salonId={salonId}
            entitlement={billing.entitlement}
            freeUntil={billing.freeUntil}
            listingCredits={billing.listingCredits}
          />
        }
      />
      {status === "success" && (
        <Notice title="Thanks, your payment went through">It shows here within a minute.</Notice>
      )}
      {status === "cancelled" && <Notice title="Payment cancelled">Nothing was charged.</Notice>}
      {!billing.billingOn && (
        <Notice title="Payments aren't switched on yet">
          <ContactLink subject="billing" className="underline">
            Contact us
          </ContactLink>{" "}
          to buy listings or feature a job.
        </Notice>
      )}
      <FormMessage message={action.message} />
      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>Job listings</CardTitle>
            <CardDescription>
              {billing.freeListings
                ? `Free for now. Later ${dollars(billing.prices.singleListingCents)} a job, live for ${billing.prices.listingDays} days.`
                : `${dollars(billing.prices.singleListingCents)} a job, live for ${billing.prices.listingDays} days.`}
              {!billing.freeListings &&
                staffFree &&
                ` Free for your salon until ${formatDate(billing.freeUntil)}.`}
              {(!billing.freeListings || billing.listingCredits > 0) &&
                ` You have ${billing.listingCredits} listing${billing.listingCredits === 1 ? "" : "s"} left.`}
            </CardDescription>
          </CardHeader>
          {!billing.freeListings && (
            <CardContent>
              <Button
                variant="outline"
                disabled={!billing.billingOn || action.pending}
                onClick={buyListing}
              >
                Buy a listing
              </Button>
            </CardContent>
          )}
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Featured</CardTitle>
            <CardDescription>
              {dollars(billing.prices.featuredCents)} to show a live job first in search until its
              listing ends. Feature a job from its page.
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
      {billing.payments.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Payments</CardTitle>
          </CardHeader>
          <CardTable>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date</TableHead>
                  <TableHead>What</TableHead>
                  <TableHead>Amount</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Invoice</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {billing.payments.map((payment) => (
                  <TableRow key={payment.id}>
                    <TableCell>{formatDate(payment.createdAt)}</TableCell>
                    <TableCell>{KIND[payment.kind]}</TableCell>
                    <TableCell>{dollars(payment.amountCents)}</TableCell>
                    <TableCell>{PAYMENT[payment.status]}</TableCell>
                    <TableCell>
                      {payment.invoice && (
                        <div className="flex gap-3">
                          <Button
                            variant="link"
                            className="h-auto p-0"
                            disabled={action.pending}
                            onClick={() => invoice(payment.id, "page")}
                          >
                            View
                          </Button>
                          <Button
                            variant="link"
                            className="h-auto p-0"
                            disabled={action.pending}
                            onClick={() => invoice(payment.id, "pdf")}
                          >
                            Download
                          </Button>
                        </div>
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
  );
}
