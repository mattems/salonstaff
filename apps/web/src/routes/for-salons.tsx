import { BRAND, PRICING, SITE_SETTING_DEFAULTS } from "@salonstaff/shared";
import { Button } from "@salonstaff/ui/components/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@salonstaff/ui/components/card";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Page, PageHeader, Section } from "@/components/page";
import { api } from "@/lib/api";
import { dollars } from "@/lib/format";
import { seo } from "@/lib/seo";

export const Route = createFileRoute("/for-salons")({
  loader: async () => (await api.GET("/v1/site/features")).data ?? SITE_SETTING_DEFAULTS,
  head: ({ loaderData }) => {
    const { freeListings, listingPriceCents, featuredPriceCents } =
      loaderData ?? SITE_SETTING_DEFAULTS;
    const listing = dollars(listingPriceCents);
    const featured = dollars(featuredPriceCents);
    return seo({
      title: "For salons: post hair and beauty jobs",
      description: freeListings
        ? `Post hair and beauty jobs free. Later it's ${listing} a listing for ${PRICING.listingDurationDays} days, with featured jobs for ${featured}.`
        : `Post hair and beauty jobs for ${listing} a listing (${PRICING.listingDurationDays} days). Feature a job for ${featured}.`,
      path: "/for-salons",
    });
  },
  component: ForSalons,
});

function ForSalons() {
  const { freeListings, listingPriceCents, featuredPriceCents } = Route.useLoaderData();
  return (
    <Page className="space-y-10">
      <PageHeader
        title="Hire hair and beauty staff"
        description="Post a job in a few minutes. Applicants send their profile, verification and contact details."
      />

      <Section title="How it works">
        <ol className="list-decimal space-y-1 pl-5">
          <li>
            Sign in and add your salon. We may already have it: claim it with a code to its own
            email or phone.
          </li>
          <li>Post a job. It goes live straight away on its own page.</li>
          <li>Review applicants, shortlist them and contact them directly.</li>
        </ol>
      </Section>

      <Section title="Pricing" description="All prices in Australian dollars, GST included.">
        {freeListings && (
          <p className="mb-4">
            <strong>Posting jobs is free for now.</strong> We'll give you plenty of notice before
            that changes.
          </p>
        )}
        <div className="grid gap-4 md:grid-cols-3">
          <Card>
            <CardHeader>
              <CardTitle>Job listing</CardTitle>
              <CardDescription>One job</CardDescription>
            </CardHeader>
            <CardContent>
              <p className="font-semibold text-2xl">
                {freeListings ? "Free" : dollars(listingPriceCents)}
              </p>
              <p className="text-muted-foreground">
                Live for {PRICING.listingDurationDays} days.
                {freeListings && ` Later ${dollars(listingPriceCents)} a listing.`}
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Featured</CardTitle>
              <CardDescription>Add to a live job</CardDescription>
            </CardHeader>
            <CardContent>
              <p className="font-semibold text-2xl">{dollars(featuredPriceCents)}</p>
              <p className="text-muted-foreground">
                Shown first in search for the rest of its listing
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Hiring a lot?</CardTitle>
              <CardDescription>Groups and busy salons</CardDescription>
            </CardHeader>
            <CardContent>
              <p className="text-muted-foreground">
                Contact us for volume pricing:{" "}
                <a href={`mailto:${BRAND.supportEmail}`} className="underline">
                  {BRAND.supportEmail}
                </a>
              </p>
            </CardContent>
          </Card>
        </div>
      </Section>

      <div className="flex flex-wrap gap-2">
        <Button asChild>
          <Link to="/sign-in" search={{ as: "employer", next: "/employer" }}>
            {freeListings ? "Post a job free" : "Post a job"}
          </Link>
        </Button>
        <Button asChild variant="outline">
          <Link to="/sign-in" search={{ as: "employer", next: "/employer/onboarding" }}>
            Add your salon
          </Link>
        </Button>
      </div>
    </Page>
  );
}
