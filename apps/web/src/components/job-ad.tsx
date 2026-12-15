/**
 * A job ad on the public pages (D-63): the salon's cover and logo, the title in the serif, the
 * facts in a box, the ad's own words under small labels, then more jobs. Beside it the apply card
 * and the salon; on a phone the main action is along the bottom.
 */
import { formatYearsWanted, jobsLandingPath } from "@salonstaff/shared";
import { cn } from "@salonstaff/ui/lib/utils";
import {
  Award,
  Banknote,
  BriefcaseBusiness,
  ChevronRight,
  Clock,
  MapPin,
  Scissors,
  ShieldCheck,
} from "lucide-react";
import { ago, employmentLabel, formatDate, roleLabel } from "@/lib/format";
import { roleSlug } from "@/lib/job-roles";
import { AppLink } from "./app-link";
import { ApplyBar, ApplyCard, ApplyDialog, useApply } from "./apply-panel";
import { JobGrid } from "./brand/job-card";
import { BrandLogo, Breadcrumbs, Fact, Facts, Overline, VerifiedTick } from "./brand/parts";
import { FRAME } from "./brand/public-frame";
import type { JobAd } from "./jobs-pages";
import { RichText } from "./rich-text";

export function JobAdPage({ ad }: { ad: JobAd }) {
  const { job } = ad;
  const apply = useApply(job, ad.viewer);
  const salonName = job.showSalonLink ? (
    <AppLink preload href={job.salon.path} className="text-stone-900 hover:underline">
      {job.salon.name}
    </AppLink>
  ) : (
    job.salon.name
  );
  const chair = job.employmentType === "chair_rental";
  return (
    <>
      <div className={cn(FRAME, "pt-3 sm:pt-5")}>
        <Breadcrumbs crumbs={ad.breadcrumbs} className="mb-4" />
        <div className="relative h-40 overflow-hidden rounded-2xl bg-teal-soft sm:h-[280px] sm:rounded-3xl">
          {job.salon.heroUrl && (
            <img
              src={job.salon.heroUrl}
              alt=""
              className="absolute inset-0 size-full object-cover"
            />
          )}
        </div>
      </div>

      <div
        className={cn(
          FRAME,
          "flex flex-col gap-10 pb-16 lg:flex-row lg:items-start lg:gap-12 lg:pb-20",
        )}
      >
        <article className="min-w-0 flex-1">
          <div className="relative z-10 -mt-6 flex items-end gap-4 pl-4 sm:-mt-10 sm:pl-6">
            <BrandLogo
              name={job.salon.name}
              logoUrl={job.salon.logoUrl}
              size="lg"
              className="border-4 border-bone"
            />
            <div className="min-w-0 sm:pb-0.5">
              <p className="flex items-center gap-1.5 font-semibold">
                <span className="truncate">{salonName}</span>
                {job.salon.verified && <VerifiedTick className="size-4" />}
              </p>
              <p className="text-sm text-stone-600">
                {job.salon.suburb ?? job.suburb}, {job.salon.state ?? job.state}
              </p>
            </div>
          </div>

          {ad.closed && (
            <p className="mt-7 inline-flex h-8 items-center rounded-full bg-bone-muted px-3.5 font-semibold text-[13px] text-stone-600">
              This job has closed
            </p>
          )}
          <h1
            className={cn(
              "font-display text-[40px] leading-[1.05] tracking-[-0.5px] sm:text-[60px] sm:tracking-[-1px]",
              ad.closed ? "mt-4" : "mt-6 sm:mt-5",
            )}
          >
            {job.title}
          </h1>
          <p className="mt-2 text-[15px] text-stone-600">
            {job.publishedAt && `Posted ${ago(job.publishedAt)}`}
            {job.expiresAt && !ad.closed && ` · Closes ${formatDate(job.expiresAt)}`}
          </p>

          <Facts className="mt-6 sm:mt-7">
            {job.pay && (
              <Fact icon={<Banknote />} label={chair ? "Rent you pay" : "Pay"}>
                {job.pay}
              </Fact>
            )}
            <Fact icon={<BriefcaseBusiness />} label="Job type">
              {employmentLabel(job.employmentType)}
            </Fact>
            <Fact icon={<MapPin />} label="Location">
              {job.suburb}, {job.state} {job.postcode}
            </Fact>
            {job.minYearsExperience ? (
              <Fact icon={<Clock />} label="Experience">
                {formatYearsWanted(job.minYearsExperience)}
              </Fact>
            ) : null}
            {job.requireQualification && (
              <Fact icon={<Award />} label="Qualification">
                Required
              </Fact>
            )}
            <Fact icon={<Scissors />} label="Role">
              {roleLabel(job.role)}
            </Fact>
          </Facts>

          <section className="mt-9 max-w-[680px] sm:mt-10">
            <Overline as="h2">About the role</Overline>
            <RichText
              source={job.description}
              className="mt-3 space-y-4 text-base leading-[1.65] sm:text-[17px] [&_li]:mb-1.5"
            />
          </section>
          {job.requirements && (
            <section className="mt-8 max-w-[680px] sm:mt-9">
              <Overline as="h2">What you’ll need</Overline>
              <RichText
                source={job.requirements}
                className="mt-3 space-y-4 text-base leading-[1.65] sm:text-[17px] [&_li]:mb-1.5"
              />
            </section>
          )}

          {ad.otherJobs.length > 0 && (
            <section className="mt-12">
              <h2 className="mb-4 font-bold text-xl leading-[26px]">
                More jobs at {job.salon.name}
              </h2>
              <JobGrid jobs={ad.otherJobs} columns={2} showSalon={false} />
            </section>
          )}
          {ad.closed && (
            <section className="mt-12">
              <h2 className="mb-4 font-bold text-xl leading-[26px]">Similar jobs</h2>
              {ad.similar.length > 0 ? (
                <JobGrid jobs={ad.similar} columns={2} />
              ) : (
                <p className="text-stone-600">
                  No similar jobs right now.{" "}
                  <AppLink
                    preload
                    href={jobsLandingPath({ roleSlug: roleSlug(job.role) })}
                    className="font-semibold text-teal hover:text-teal-dark"
                  >
                    See all {roleLabel(job.role).toLowerCase()} jobs
                  </AppLink>
                </p>
              )}
            </section>
          )}
        </article>

        <aside className="flex flex-col gap-4 lg:sticky lg:top-6 lg:mt-8 lg:w-[360px] lg:shrink-0">
          <ApplyCard state={apply} />
          <SalonCard ad={ad} />
        </aside>
      </div>
      <ApplyBar state={apply} />
      <ApplyDialog state={apply} />
    </>
  );
}

function SalonCard({ ad }: { ad: JobAd }) {
  const { job } = ad;
  const { salon } = job;
  return (
    <div className="rounded-3xl border border-hairline bg-white px-6 py-5">
      <Overline as="h2">The salon</Overline>
      <div className="mt-3.5 flex items-center gap-3">
        <BrandLogo name={salon.name} logoUrl={salon.logoUrl} size="md" />
        <div className="min-w-0">
          <p className="truncate font-semibold">{salon.name}</p>
          <p className="text-sm text-stone-600">
            {salon.suburb ?? job.suburb}, {salon.state ?? job.state}
          </p>
        </div>
      </div>
      {salon.verified && (
        <p className="mt-3.5 flex items-center gap-2.5 rounded-xl bg-teal-tint px-3 py-2.5 text-[13px]">
          <ShieldCheck className="size-4 shrink-0 text-teal" aria-hidden />
          <span>
            <strong className="font-semibold">Verified business.</strong> We’ve checked who runs it.
          </span>
        </p>
      )}
      {job.showSalonLink && (
        <AppLink
          preload
          href={salon.path}
          className="mt-3.5 inline-flex items-center gap-1.5 font-semibold text-[15px] text-teal hover:text-teal-dark"
        >
          View salon
          <ChevronRight className="size-4" aria-hidden />
        </AppLink>
      )}
    </div>
  );
}
