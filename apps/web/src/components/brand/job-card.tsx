/**
 * A job in a list on the public pages (D-63), as the app's job card (D-45): a white card with a
 * soft shadow, the salon small at the top, the title, where and what it pays, the job type as a
 * soft tag and how long ago it was posted. A featured job (D-32) sits on the pale teal with a teal
 * Featured label. On hover it lifts a little, its shadow deepens and the title turns teal (only
 * the shadow and colour with reduced motion).
 */
import { cn } from "@salonstaff/ui/lib/utils";
import { Bookmark, Check, Star } from "lucide-react";
import type { Schemas } from "@/lib/api";
import { employmentLabel, shortAgo } from "@/lib/format";
import { AppLink } from "../app-link";
import { distanceText } from "../near-me";
import { BrandLogo, VerifiedTick } from "./parts";

/** A job, and how far away it is when the search was near a point. */
export type ListedJob = Schemas["JobSummary"] & { distanceKm?: number | null };

/**
 * What a job pays, or for a chair to rent, what it costs: said as a cost, so the rent isn't read
 * as pay. Null when there's no figure, or the salon hides it (D-33).
 */
export function payLabel(job: Pick<ListedJob, "pay" | "employmentType">): string | null {
  if (!job.pay) return null;
  return job.employmentType === "chair_rental" ? `Rent ${job.pay}` : job.pay;
}

function Tag({ children, onTile }: { children: React.ReactNode; onTile: boolean }) {
  return (
    <span
      className={cn(
        "rounded-full px-2.5 py-[3px] font-semibold text-stone-600 text-xs",
        onTile ? "bg-white" : "bg-bone-muted",
      )}
    >
      {children}
    </span>
  );
}

export function JobCard({ job, showSalon = true }: { job: ListedJob; showSalon?: boolean }) {
  const featured = job.featured && !job.closed;
  const meta = [`${job.suburb}, ${job.state}`, payLabel(job), distanceText(job.distanceKm)]
    .filter(Boolean)
    .join(" · ");
  return (
    <article
      className={cn(
        "group relative flex flex-col gap-3 rounded-2xl px-[18px] py-4 transition-[translate,box-shadow] duration-200 ease-out hover:shadow-[0_14px_32px_rgba(28,25,23,0.12)] motion-safe:hover:-translate-y-1",
        featured ? "bg-teal-soft" : "bg-white shadow-[0_2px_12px_rgba(28,25,23,0.06)]",
      )}
    >
      {(showSalon || featured) && (
        <div className="flex items-center gap-2.5">
          {showSalon ? (
            <>
              <BrandLogo
                name={job.salon.name}
                logoUrl={job.salon.logoUrl}
                className={featured ? "bg-white" : undefined}
              />
              <span
                className={cn(
                  "flex min-w-0 flex-1 items-center gap-1.5 text-sm",
                  featured ? "text-stone-700" : "text-stone-600",
                )}
              >
                <span className="truncate">{job.salon.name}</span>
                {job.salon.verified && <VerifiedTick />}
              </span>
            </>
          ) : (
            <span className="flex-1" />
          )}
          {featured && (
            <span className="inline-flex items-center gap-1 rounded-full bg-teal px-2.5 py-[3px] font-semibold text-white text-xs">
              <Star className="size-[11px] fill-current" aria-hidden />
              Featured
            </span>
          )}
        </div>
      )}
      <div>
        <h3 className="font-semibold text-lg leading-6 tracking-[-0.2px] transition-colors group-hover:text-teal">
          {/* The whole card is the link. */}
          <AppLink
            preload
            href={job.path}
            className="after:absolute after:inset-0 after:rounded-2xl focus-visible:outline-none focus-visible:after:ring-3 focus-visible:after:ring-teal/40"
          >
            {job.title}
          </AppLink>
        </h3>
        <p className={cn("mt-0.5 text-sm", featured ? "text-stone-700" : "text-stone-600")}>
          {meta}
        </p>
      </div>
      <div className="flex items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          {job.closed && <Tag onTile={featured}>Closed</Tag>}
          <Tag onTile={featured}>{employmentLabel(job.employmentType)}</Tag>
          {job.applied && (
            <span className="inline-flex items-center gap-1 rounded-full bg-green-100 px-2.5 py-[3px] font-semibold text-green-800 text-xs">
              <Check className="size-3" strokeWidth={3} aria-hidden />
              Applied
            </span>
          )}
          {job.saved && !job.applied && (
            <span className="inline-flex items-center gap-1 rounded-full bg-bone-muted px-2.5 py-[3px] font-semibold text-stone-700 text-xs">
              <Bookmark className="size-3 fill-current" aria-hidden />
              Saved
            </span>
          )}
        </div>
        {!job.closed && job.publishedAt && (
          <span className="shrink-0 text-stone-600 text-xs">{shortAgo(job.publishedAt)}</span>
        )}
      </div>
    </article>
  );
}

/** Job cards in a grid: one across on a phone, then `columns` across as the page widens. */
export function JobGrid({
  jobs,
  columns = 3,
  showSalon = true,
}: {
  jobs: ListedJob[];
  columns?: 2 | 3;
  showSalon?: boolean;
}) {
  return (
    <div className={cn("grid gap-3 sm:grid-cols-2 sm:gap-4", columns === 3 && "lg:grid-cols-3")}>
      {jobs.map((job) => (
        <JobCard key={job.id} job={job} showSalon={showSalon} />
      ))}
    </div>
  );
}
