import {
  BRAND,
  jobsLandingPath,
  offeredRoles,
  PRICING,
  SITE_SETTING_DEFAULTS,
} from "@salonstaff/shared";
import { cn } from "@salonstaff/ui/lib/utils";
import { createFileRoute } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import { AppLink } from "@/components/app-link";
import { AppPromo } from "@/components/brand/app-promo";
import { HeroPanel } from "@/components/brand/hero-panel";
import { JobGrid } from "@/components/brand/job-card";
import { SoftTile } from "@/components/brand/parts";
import { FRAME } from "@/components/brand/public-frame";
import { HeroSearch, NearMeButton } from "@/components/job-search";
import { BrowseJobs } from "@/components/jobs-listing";
import { api, unwrap } from "@/lib/api";
import { useJobRoles } from "@/lib/job-roles";
import { postJobCta } from "@/lib/salon-cta";
import { absolute, seo } from "@/lib/seo";

export const Route = createFileRoute("/")({
  loader: async () => {
    const [jobs, features] = await Promise.all([
      api.GET("/v1/jobs", { params: { query: { page: 1 } } }),
      api.GET("/v1/site/features"),
    ]);
    const list = unwrap(jobs);
    // The photo panel's job (D-68): a featured one at random (they come first, so page 1 has up to
    // 20), else the newest. Picked here so the page and its hydration agree.
    const featured = list.items.filter((job) => job.featured && !job.closed);
    const panelJob = featured[Math.floor(Math.random() * featured.length)] ?? list.items[0];
    return { jobs: list, panelJob, features: features.data ?? SITE_SETTING_DEFAULTS };
  },
  head: () =>
    seo({
      title: `${BRAND.name}: hair and beauty jobs in Australia`,
      description:
        "Find hair and beauty jobs across Australia: stylists, colourists, barbers, beauty therapists, nail and lash technicians. One profile to apply.",
      path: "/",
      jsonLd: [
        {
          "@context": "https://schema.org",
          "@type": "WebSite",
          name: BRAND.name,
          url: absolute("/"),
        },
      ],
    }),
  component: Home,
});

/**
 * The home page (D-63): the search, with the photo panel beside it on a wide screen (D-68), the
 * latest jobs, every role and state, and what next.
 */
function Home() {
  const { jobs, panelJob, features } = Route.useLoaderData();
  const { me } = Route.useRouteContext();
  const popularRoles = offeredRoles(useJobRoles()).filter((role) => role.popular);
  // Each account is one kind (D-61): a job seeker's doesn't see what's for salons, and a salon's
  // doesn't see what's for job seekers.
  const seeker = me?.kind === "seeker";
  const salon = me?.kind === "salon";
  // Straight to posting for a salon's account (adding its salon first if it has none), none for a
  // job seeker's.
  const postJob = postJobCta(me);
  const salonLine = features.freeListings
    ? "Salons post free for now."
    : `$${features.listingPriceCents / 100} a listing for ${PRICING.listingDurationDays} days.`;
  return (
    <>
      <section
        className={cn(
          FRAME,
          "pt-6 pb-2 sm:pt-14 sm:pb-6 xl:flex xl:items-center xl:gap-10 xl:pt-6 xl:pb-10",
        )}
      >
        {/* Over the photo panel on a wide screen, so the search can run onto its edge. */}
        <div className="min-w-0 xl:relative xl:z-10 xl:flex-1">
          <h1 className="max-w-[860px] font-display text-[50px] leading-none tracking-[-1px] sm:text-[64px] lg:text-[76px] lg:tracking-[-1.5px] xl:max-w-[680px]">
            Hair and beauty jobs across <em className="text-teal">Australia</em>
          </h1>
          <p className="mt-4 max-w-[580px] text-[17px] text-stone-600 leading-normal sm:mt-5 sm:text-[19px]">
            Stylists, colourists, barbers, beauty therapists, nail and lash techs. Make one profile
            and apply in a few taps.
          </p>
          <HeroSearch className="mt-6 block sm:mt-9 xl:w-[800px]" />
          <div className="mt-3 flex flex-col gap-2 sm:mt-4 sm:flex-row sm:flex-wrap sm:items-center xl:flex-nowrap xl:items-start">
            <NearMeButton />
            <span
              aria-hidden
              className="mx-1 hidden h-5 w-px shrink-0 bg-hairline sm:block xl:mt-3"
            />
            <nav
              aria-label="Popular roles"
              className="-mx-6 flex gap-2 overflow-x-auto px-6 pb-1 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 sm:pb-0 xl:mt-1 xl:flex-1"
            >
              {popularRoles.map((role) => (
                <AppLink
                  key={role.value}
                  preload
                  href={jobsLandingPath({ roleSlug: role.slug })}
                  className="inline-flex h-9 shrink-0 items-center whitespace-nowrap rounded-full border border-hairline bg-white px-3.5 font-medium text-[13px] text-stone-900 transition-colors hover:border-stone-400"
                >
                  {role.label}
                </AppLink>
              ))}
            </nav>
          </div>
        </div>
        <HeroPanel job={panelJob} className="hidden xl:flex xl:w-[460px] xl:shrink-0" />
      </section>

      <section className={cn(FRAME, "pt-8 pb-12 sm:pt-10 sm:pb-16")}>
        <div className="mb-4 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2 sm:mb-5">
          <h2 className="font-bold text-[22px] leading-7 tracking-[-0.3px] sm:text-[26px] sm:leading-8">
            Latest jobs
          </h2>
          {jobs.total > 0 && (
            <AppLink
              preload
              href="/jobs"
              className="inline-flex items-center gap-1.5 font-semibold text-[15px] text-teal hover:text-[#173c43]"
            >
              See all{" "}
              <span className="font-display font-normal text-2xl leading-none">{jobs.total}</span>{" "}
              {jobs.total === 1 ? "job" : "jobs"}
              <ArrowRight className="size-4" aria-hidden />
            </AppLink>
          )}
        </div>
        {jobs.items.length > 0 ? (
          <JobGrid jobs={jobs.items.slice(0, 6)} />
        ) : (
          <div className="rounded-2xl border border-hairline bg-white px-6 py-10 text-center">
            <p className="font-semibold">No jobs yet</p>
            <p className="mt-1 text-stone-600">New jobs show here as salons post them.</p>
          </div>
        )}
      </section>

      {/* The app (D-73): a salon's account sees the salon side. */}
      <section className={cn(FRAME, "pb-12 sm:pb-16")}>
        <AppPromo side={salon ? "salon" : "seeker"} />
      </section>

      <div className="rounded-t-[28px] bg-white shadow-[0_-6px_24px_rgba(28,25,23,0.06)]">
        <BrowseJobs className="pt-9 sm:pt-14" />

        <section
          className={cn(FRAME, "flex flex-col gap-3 pt-10 pb-14 sm:flex-row sm:gap-4 sm:pb-16")}
        >
          {!salon && (
            <SoftTile
              tone="rose"
              title="Looking for work"
              action={seeker ? "Go to your profile" : "Make your profile"}
              href={seeker ? "/account" : "/sign-in?as=seeker&next=%2Faccount"}
            >
              Make your profile once, with your work, experience and checks. Every salon you apply
              to sees it.
            </SoftTile>
          )}
          {postJob && (
            <SoftTile
              tone="sage"
              title="Hiring for a salon"
              action={postJob.label}
              href={postJob.href}
            >
              Post a job and see each applicant’s profile, portfolio and checks. {salonLine}
            </SoftTile>
          )}
        </section>
      </div>
    </>
  );
}
