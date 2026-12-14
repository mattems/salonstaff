/**
 * A list of jobs on the public pages (D-63): a landing page or a search. The heading in the serif,
 * the slim search, filters down the side (on a phone, in a sheet) that are links to each page,
 * what's chosen as chips to take off, then the cards and the pages.
 */
import {
  AU_STATES,
  type AuState,
  DEFAULT_RADIUS_KM,
  EMPLOYMENT_TYPES,
  jobsLandingPath,
  offeredRoles,
} from "@salonstaff/shared";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
  SheetTrigger,
} from "@salonstaff/ui/components/sheet";
import { cn } from "@salonstaff/ui/lib/utils";
import { Check, SlidersHorizontal, X } from "lucide-react";
import { type ReactNode, useState } from "react";
import { employmentLabel, roleLabel } from "@/lib/format";
import { useJobRoles } from "@/lib/job-roles";
import { AppLink } from "./app-link";
import { JobGrid, type ListedJob } from "./brand/job-card";
import { Breadcrumbs, type Crumb, Overline, RowBox, RowLink } from "./brand/parts";
import { pill } from "./brand/pill";
import { FRAME } from "./brand/public-frame";
import { type JobSearchValues, NearMeButton, SlimSearch, searchHref } from "./job-search";
import { isNear } from "./near-me";

const NOT_NEAR = { lat: undefined, lng: undefined, near: undefined, km: undefined };

/** Where the same search goes with `change` made, from its first page. */
const hrefWith = (values: JobSearchValues, change: Partial<JobSearchValues>) =>
  searchHref({ ...values, ...change });

export function JobsListing({
  crumbs,
  heading,
  summary,
  values,
  jobs,
  total,
  pages,
  empty,
  after,
}: {
  crumbs: Crumb[];
  heading: string;
  summary: string;
  values: JobSearchValues;
  jobs: ListedJob[];
  total: number;
  pages: ReactNode;
  empty: { title: string; description: string };
  after?: ReactNode;
}) {
  return (
    <>
      <section className={cn(FRAME, "pt-3 sm:pt-5")}>
        <Breadcrumbs crumbs={crumbs} />
        <h1 className="mt-3 font-display text-[40px] leading-[1.05] tracking-[-0.5px] sm:mt-3.5 sm:text-[60px] sm:tracking-[-1px]">
          {heading}
        </h1>
        <p className="mt-2 text-[15px] text-stone-600 sm:text-[17px]">{summary}</p>
        <div className="mt-5 sm:mt-7">
          <SlimSearch values={values} />
        </div>
      </section>
      <div className={cn(FRAME, "flex items-start gap-8 pt-6 pb-16 sm:pt-8 lg:pb-[72px]")}>
        <aside aria-label="Filters" className="hidden w-[272px] shrink-0 flex-col gap-6 lg:flex">
          <Filters values={values} />
        </aside>
        <section aria-label="Jobs" className="min-w-0 flex-1">
          <FilterRow values={values} total={total} />
          {jobs.length > 0 ? (
            <JobGrid jobs={jobs} columns={2} />
          ) : (
            <div className="rounded-2xl border border-hairline bg-white px-6 py-12 text-center">
              <p className="font-semibold text-lg">{empty.title}</p>
              <p className="mt-1 text-stone-600">{empty.description}</p>
              <AppLink
                preload
                href={jobsLandingPath({})}
                className={cn(pill("light", "outline", "sm"), "mt-5")}
              >
                See all jobs
              </AppLink>
            </div>
          )}
          {pages}
        </section>
      </div>
      {after}
    </>
  );
}

/** A filter that's a choice of one: a pill, ink when chosen. */
function Choice({
  href,
  on,
  children,
  onClick,
}: {
  href: string;
  on: boolean;
  children: ReactNode;
  onClick?: () => void;
}) {
  return (
    <AppLink
      preload
      href={href}
      onClick={onClick}
      aria-current={on ? "true" : undefined}
      className={cn(
        "inline-flex h-9 items-center rounded-full border px-3.5 font-semibold text-sm transition-colors",
        on
          ? "border-stone-900 bg-stone-900 text-bone"
          : "border-hairline bg-white text-stone-900 hover:border-stone-400",
      )}
    >
      {children}
    </AppLink>
  );
}

/** The filters down the side: role as rows, state and job type as pills, and near me. */
function Filters({ values }: { values: JobSearchValues }) {
  const [allRoles, setAllRoles] = useState(false);
  const roles = offeredRoles(useJobRoles(), values.role ? [values.role] : []);
  const shown = allRoles
    ? roles
    : roles.filter((role) => role.popular || role.value === values.role);
  return (
    <>
      <div>
        <Overline className="mb-2">Role</Overline>
        <RowBox>
          <RoleRow href={hrefWith(values, { role: undefined })} on={!values.role}>
            All roles
          </RoleRow>
          {shown.map((role) => (
            <RoleRow
              key={role.value}
              href={hrefWith(values, { role: role.value })}
              on={values.role === role.value}
            >
              {role.label}
            </RoleRow>
          ))}
          {!allRoles && (
            <button
              type="button"
              onClick={() => setAllRoles(true)}
              className="flex min-h-11 w-full items-center px-4 font-semibold text-[15px] text-teal hover:bg-bone-muted"
            >
              All {roles.length} roles
            </button>
          )}
        </RowBox>
      </div>
      <div>
        <Overline className="mb-2">State</Overline>
        <div className="flex flex-wrap gap-2">
          <Choice
            href={hrefWith(values, { state: undefined, suburb: undefined })}
            on={!values.state}
          >
            All
          </Choice>
          {AU_STATES.map((state) => (
            <Choice
              key={state.value}
              href={hrefWith(values, { state: state.value, suburb: undefined, ...NOT_NEAR })}
              on={values.state === state.value}
            >
              {state.value}
            </Choice>
          ))}
        </div>
      </div>
      <div>
        <Overline className="mb-2">Job type</Overline>
        <div className="flex flex-wrap gap-2">
          <Choice href={hrefWith(values, { type: undefined })} on={!values.type}>
            Any type
          </Choice>
          {EMPLOYMENT_TYPES.map((type) => (
            <Choice
              key={type.value}
              href={hrefWith(values, { type: type.value })}
              on={values.type === type.value}
            >
              {type.label}
            </Choice>
          ))}
        </div>
      </div>
      {!isNear(values) && <NearMeButton values={values} look="card" />}
    </>
  );
}

function RoleRow({ href, on, children }: { href: string; on: boolean; children: ReactNode }) {
  return (
    <AppLink
      preload
      href={href}
      aria-current={on ? "true" : undefined}
      className={cn(
        "flex min-h-11 items-center justify-between gap-3 border-bone-muted border-b px-4 text-[15px] text-stone-900 transition-colors hover:bg-bone-muted",
        on && "bg-bone-muted font-semibold",
      )}
    >
      {children}
      {on && <Check className="size-4 shrink-0 text-teal" strokeWidth={2.4} aria-hidden />}
    </AppLink>
  );
}

/** What's chosen, each taken off by its own link. */
function chips(values: JobSearchValues): { label: string; href: string }[] {
  const out: { label: string; href: string }[] = [];
  if (values.q) out.push({ label: `“${values.q}”`, href: hrefWith(values, { q: undefined }) });
  if (values.role)
    out.push({ label: roleLabel(values.role), href: hrefWith(values, { role: undefined }) });
  if (values.suburb && !isNear(values)) {
    out.push({
      label: values.suburbName ?? values.suburb.replace(/-/g, " "),
      href: hrefWith(values, { suburb: undefined }),
    });
  }
  if (values.state && !isNear(values))
    out.push({
      label: values.state,
      href: hrefWith(values, { state: undefined, suburb: undefined }),
    });
  if (values.type)
    out.push({ label: employmentLabel(values.type), href: hrefWith(values, { type: undefined }) });
  if (isNear(values)) {
    const km = values.km ?? DEFAULT_RADIUS_KM;
    out.push({
      label: values.near ? `Near ${values.near}, ${km} km` : `Near you, ${km} km`,
      href: hrefWith(values, NOT_NEAR),
    });
  }
  return out;
}

/** Above the cards: on a phone the Filters button, then what's chosen as chips. */
function FilterRow({ values, total }: { values: JobSearchValues; total: number }) {
  const chosen = chips(values);
  if (chosen.length === 0) {
    return (
      <div className="mb-4 flex flex-wrap gap-2 lg:hidden">
        <PhoneFilters values={values} total={total} count={0} />
        {!isNear(values) && <NearMeButton values={values} look="pill" />}
      </div>
    );
  }
  return (
    <div className="-mx-6 mb-4 flex items-center gap-2 overflow-x-auto px-6 pb-1 lg:mx-0 lg:flex-wrap lg:overflow-visible lg:px-0 lg:pb-0">
      <div className="lg:hidden">
        <PhoneFilters values={values} total={total} count={chosen.length} />
      </div>
      <span className="mr-1 hidden text-sm text-stone-600 lg:inline">Showing</span>
      {chosen.map((chip) => (
        <AppLink
          key={chip.label}
          preload
          href={chip.href}
          className="inline-flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-stone-900 pr-2.5 pl-3.5 font-semibold text-[13px] text-bone hover:opacity-85 lg:h-8"
        >
          {chip.label}
          <X className="size-3.5" strokeWidth={2.4} aria-label="Remove" />
        </AppLink>
      ))}
      {chosen.length > 1 && (
        <AppLink
          preload
          href={jobsLandingPath({})}
          className="ml-1 shrink-0 whitespace-nowrap font-semibold text-sm text-teal hover:text-[#173c43]"
        >
          Clear all
        </AppLink>
      )}
    </div>
  );
}

/** On a phone: every filter in a sheet from the bottom. */
function PhoneFilters({
  values,
  total,
  count,
}: {
  values: JobSearchValues;
  total: number;
  count: number;
}) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  const roles = offeredRoles(useJobRoles(), values.role ? [values.role] : []);
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger className={cn(pill("light", "soft", "sm"), "h-10 text-sm")}>
        <SlidersHorizontal className="size-4" aria-hidden />
        Filters
        {count > 0 && (
          <span className="flex size-5 items-center justify-center rounded-full bg-stone-900 text-[11px] text-bone">
            {count}
          </span>
        )}
      </SheetTrigger>
      <SheetContent
        side="bottom"
        className="max-h-[88dvh] gap-0 rounded-t-[28px] border-0 bg-bone p-0 text-stone-900"
      >
        <div className="flex items-center px-6 pt-6 pb-2">
          <SheetTitle className="font-bold text-xl text-stone-900">Filters</SheetTitle>
          <SheetDescription className="sr-only">Narrow the jobs shown</SheetDescription>
        </div>
        <div className="flex flex-col gap-6 overflow-y-auto px-6 pt-2 pb-6">
          <FilterGroup label="Role">
            {roles.map((role) => (
              <Choice
                key={role.value}
                href={hrefWith(values, {
                  role: values.role === role.value ? undefined : role.value,
                })}
                on={values.role === role.value}
                onClick={close}
              >
                {role.label}
              </Choice>
            ))}
          </FilterGroup>
          <FilterGroup label="State">
            {AU_STATES.map((state) => (
              <Choice
                key={state.value}
                href={hrefWith(values, {
                  state: values.state === state.value ? undefined : (state.value as AuState),
                  suburb: undefined,
                  ...NOT_NEAR,
                })}
                on={values.state === state.value}
                onClick={close}
              >
                {state.value}
              </Choice>
            ))}
          </FilterGroup>
          <FilterGroup label="Job type">
            {EMPLOYMENT_TYPES.map((type) => (
              <Choice
                key={type.value}
                href={hrefWith(values, {
                  type: values.type === type.value ? undefined : type.value,
                })}
                on={values.type === type.value}
                onClick={close}
              >
                {type.label}
              </Choice>
            ))}
          </FilterGroup>
        </div>
        <div className="flex items-center gap-3 border-hairline border-t px-6 pt-4 pb-[max(16px,env(safe-area-inset-bottom))]">
          {count > 0 && (
            <AppLink
              href={jobsLandingPath({})}
              onClick={close}
              className={pill("light", "outline", "md")}
            >
              Clear
            </AppLink>
          )}
          <button
            type="button"
            onClick={close}
            className={cn(pill("light", "solid", "md"), "flex-1")}
          >
            Show {total} {total === 1 ? "job" : "jobs"}
          </button>
        </div>
      </SheetContent>
    </Sheet>
  );
}

function FilterGroup({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <Overline className="mb-2.5">{label}</Overline>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  );
}

/** Previous, the page you're on, and Next. Plain links, so a crawler follows them. */
export function Pages({
  path,
  page,
  pageCount,
  search,
}: {
  path: string;
  page: number;
  pageCount: number;
  /** Other query values to keep (search filters). */
  search?: Record<string, string | undefined>;
}) {
  if (pageCount <= 1) return null;
  const href = (target: number) => {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(search ?? {})) if (value) params.set(key, value);
    if (target > 1) params.set("page", String(target));
    const query = params.toString();
    return query ? `${path}?${query}` : path;
  };
  return (
    <nav aria-label="Pages" className="mt-8 flex items-center justify-between gap-4">
      {page > 1 ? (
        <a href={href(page - 1)} rel="prev" className={pill("light", "outline", "sm")}>
          Previous
        </a>
      ) : (
        <span />
      )}
      <span className="text-sm text-stone-600">
        Page {page} of {pageCount}
      </span>
      {page < pageCount ? (
        <a href={href(page + 1)} rel="next" className={pill("light", "outline", "sm")}>
          Next
        </a>
      ) : (
        <span />
      )}
    </nav>
  );
}

/** Every role and state page, one click (and one crawl) away: on the home page and /jobs. */
export function BrowseJobs({ className }: { className?: string }) {
  const roles = offeredRoles(useJobRoles());
  return (
    <section className={cn(FRAME, className)}>
      <h2 className="mb-4 font-bold text-[22px] leading-7 tracking-[-0.3px] sm:mb-5 sm:text-[26px] sm:leading-8">
        Browse jobs
      </h2>
      <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
        <div className="min-w-0 lg:flex-[2]">
          <Overline as="h3" className="mb-2">
            By role
          </Overline>
          <RowBox className="grid sm:grid-cols-2">
            {roles.map((role) => (
              <RowLink key={role.value} href={jobsLandingPath({ roleSlug: role.slug })}>
                {role.label} jobs
              </RowLink>
            ))}
          </RowBox>
        </div>
        <div className="min-w-0 lg:flex-1">
          <Overline as="h3" className="mb-2">
            By state
          </Overline>
          <RowBox>
            {AU_STATES.map((state) => (
              <RowLink key={state.value} href={jobsLandingPath({ state: state.value })}>
                Jobs in {state.label}
              </RowLink>
            ))}
          </RowBox>
        </div>
      </div>
    </section>
  );
}
