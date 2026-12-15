import { BRAND, PRICING, SITE_SETTING_DEFAULTS } from "@salonstaff/shared";
import { cn } from "@salonstaff/ui/lib/utils";
import { createFileRoute } from "@tanstack/react-router";
import { Info } from "lucide-react";
import type { ReactNode } from "react";
import { AppLink } from "@/components/app-link";
import { AppPromo } from "@/components/brand/app-promo";
import { SoftTile } from "@/components/brand/parts";
import { pill } from "@/components/brand/pill";
import { FRAME } from "@/components/brand/public-frame";
import { ContactLink } from "@/components/contact";
import { useWrongKind } from "@/components/wrong-kind";
import { api } from "@/lib/api";
import { dollars } from "@/lib/format";
import { postJobCta, salonCtas } from "@/lib/salon-cta";
import { seo } from "@/lib/seo";
import type { Me } from "@/lib/session";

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

const STEPS = [
  "Sign in and add your salon. We may already have it: claim it with a code to its own email or phone.",
  "Post a job. It goes live straight away on its own page.",
  "Review applicants, shortlist them and contact them directly.",
];

const sectionHeading =
  "font-bold text-[22px] leading-7 tracking-[-0.3px] sm:text-[26px] sm:leading-8";

/**
 * For salons, in the style guide (D-63): what it is, how it works and the prices (from the site
 * settings, D-65). Its calls to action go by who is signed in (`salon-cta.ts`), and "Hiring a
 * lot?" opens the contact form with volume pricing chosen (D-66).
 */
function ForSalons() {
  const { freeListings, listingPriceCents, featuredPriceCents } = Route.useLoaderData();
  const { me } = Route.useRouteContext();
  const post = postJobCta(me, freeListings ? "Post a job free" : "Post a job");
  return (
    <>
      <section className={cn(FRAME, "pt-6 pb-2 sm:pt-14 sm:pb-6")}>
        <h1 className="max-w-[860px] font-display text-[50px] leading-none tracking-[-1px] sm:text-[64px] lg:text-[76px] lg:tracking-[-1.5px]">
          Hire hair and beauty staff
        </h1>
        <p className="mt-4 max-w-[580px] text-[17px] text-stone-600 leading-normal sm:mt-5 sm:text-[19px]">
          Post a job in a few minutes. Applicants send their profile, verification and contact
          details.
        </p>
        <Actions me={me} freeListings={freeListings} className="mt-6 sm:mt-9" />
      </section>

      <section className={cn(FRAME, "pt-10 sm:pt-14")}>
        <h2 className={sectionHeading}>How it works</h2>
        <ol className="mt-4 grid gap-3 sm:mt-5 md:grid-cols-3">
          {STEPS.map((step, index) => (
            <li key={step} className="rounded-2xl border border-hairline bg-white p-5 sm:p-6">
              <span
                aria-hidden
                className="flex size-11 items-center justify-center rounded-xl bg-bone-muted font-semibold text-[15px] text-stone-600"
              >
                {index + 1}
              </span>
              <p className="mt-4 text-[15px] leading-normal sm:text-base">{step}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* The app (D-73), the salon side. */}
      <section className={cn(FRAME, "pt-10 sm:pt-14")}>
        <AppPromo side="salon" />
      </section>

      <section className={cn(FRAME, "pt-10 pb-12 sm:pt-14 sm:pb-16")}>
        <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
          <h2 className={sectionHeading}>Pricing</h2>
          <p className="text-sm text-stone-600">All prices in Australian dollars, GST included.</p>
        </div>
        {freeListings && (
          <p className="mt-4 flex items-start gap-2.5 rounded-xl bg-teal-tint px-3.5 py-3 text-sm leading-[1.45] sm:mt-5">
            <Info className="mt-px size-[18px] shrink-0 text-teal" aria-hidden />
            <span>
              <strong className="font-semibold">Posting jobs is free for now.</strong> We'll give
              you plenty of notice before that changes.
            </span>
          </p>
        )}
        <div className="mt-4 grid gap-3 sm:mt-5 md:grid-cols-3">
          <PriceCard
            title="Job listing"
            note="One job"
            price={freeListings ? "Free" : dollars(listingPriceCents)}
          >
            Live for {PRICING.listingDurationDays} days.
            {freeListings && ` Later ${dollars(listingPriceCents)} a listing.`}
          </PriceCard>
          <PriceCard
            featured
            title="Featured"
            note="Add to a live job"
            price={dollars(featuredPriceCents)}
          >
            Shown first in search for the rest of its listing
          </PriceCard>
          <PriceCard title="Hiring a lot?" note="Groups and busy salons">
            Contact us for volume pricing.
            <ContactLink
              subject="volume_pricing"
              className={cn(pill("light", "soft", "sm"), "mt-4 flex w-fit")}
            >
              Contact us
            </ContactLink>
            <span className="mt-3 block text-[13px]">
              Or email{" "}
              <a
                href={`mailto:${BRAND.supportEmail}`}
                className="font-semibold text-teal hover:text-[#173c43]"
              >
                {BRAND.supportEmail}
              </a>
            </span>
          </PriceCard>
        </div>
      </section>

      {/* A job seeker's account says so at the top instead (D-61). */}
      {post && me?.kind !== "seeker" && (
        <div className="rounded-t-[28px] bg-white shadow-[0_-6px_24px_rgba(28,25,23,0.06)]">
          <section className={cn(FRAME, "flex flex-col gap-3 pt-10 pb-14 sm:flex-row sm:pb-16")}>
            <SoftTile tone="sage" title="Hiring for a salon" action={post.label} href={post.href}>
              Post a job and see each applicant’s profile, portfolio and checks.
            </SoftTile>
          </section>
        </div>
      )}
    </>
  );
}

/**
 * Post a job and Add your salon, as ink and outline pills, by who is signed in. A job seeker's
 * account can't post: it's told it needs a salon's, as other salon pages do (`WrongKind`).
 */
function Actions({
  me,
  freeListings,
  className,
}: {
  me: Me | null;
  freeListings: boolean;
  className?: string;
}) {
  if (me?.kind === "seeker") return <SeekerNote me={me} className={className} />;
  const ctas = salonCtas(me, freeListings ? "Post a job free" : "Post a job");
  return (
    <div className={cn("flex flex-wrap gap-2", className)}>
      {ctas.map((cta, index) => (
        <AppLink
          key={cta.href}
          href={cta.href}
          className={pill("light", index === 0 ? "solid" : "outline", "lg")}
        >
          {cta.label}
        </AppLink>
      ))}
    </div>
  );
}

function SeekerNote({ me, className }: { me: Me; className?: string | undefined }) {
  const wrong = useWrongKind(me, "Posting jobs", "/employer");
  return (
    <div
      className={cn(
        "max-w-[640px] rounded-2xl border border-hairline bg-white p-5 sm:p-6",
        className,
      )}
    >
      <p className="font-semibold">{wrong.title}</p>
      <p className="mt-1 text-[15px] text-stone-600 leading-normal">{wrong.body}</p>
      <button
        type="button"
        onClick={wrong.switchAccount}
        className={cn(pill("light", "outline", "md"), "mt-4")}
      >
        {wrong.action}
      </button>
    </div>
  );
}

/** A price in a hairline box; featuring on the sage tile, as a featured job is (D-63). */
function PriceCard({
  title,
  note,
  price,
  featured = false,
  children,
}: {
  title: string;
  note: string;
  price?: string;
  featured?: boolean;
  children: ReactNode;
}) {
  return (
    <div
      className={cn(
        "flex flex-col rounded-2xl p-5 sm:p-6",
        featured ? "bg-sage-tile" : "border border-hairline bg-white",
      )}
    >
      <h3 className="font-semibold text-lg leading-6 tracking-[-0.2px]">{title}</h3>
      <p className={cn("mt-0.5 text-sm", featured ? "text-stone-700" : "text-stone-600")}>{note}</p>
      {price && <p className="mt-5 font-bold text-[28px] leading-8 tracking-[-0.5px]">{price}</p>}
      <div
        className={cn(
          "mt-2 text-[15px] leading-normal",
          featured ? "text-stone-700" : "text-stone-600",
        )}
      >
        {children}
      </div>
    </div>
  );
}
