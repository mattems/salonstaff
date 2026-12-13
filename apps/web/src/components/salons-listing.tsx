/**
 * A list of salons on the public pages (D-64): a state's or suburb's salons, or a search. The
 * heading in the serif, the slim search, then the state pills, Hiring now and near me as links to
 * each page, the salons' cards and the pages; under them every state and what next.
 *
 * A state or suburb alone goes to its landing page (`/salons/nsw/surry-hills`), the address search
 * engines know; a name, Hiring now, a suburb without a state, or near me searches `/salons?…`.
 */
import {
  AU_STATES,
  type AuState,
  DEFAULT_RADIUS_KM,
  salonsLandingPath,
  slugify,
} from "@salonstaff/shared";
import { cn } from "@salonstaff/ui/lib/utils";
import { useNavigate, useRouteContext } from "@tanstack/react-router";
import { BriefcaseBusiness, MapPin, Search, X } from "lucide-react";
import type { FormEvent, ReactNode } from "react";
import { addSalonCta } from "@/lib/salon-cta";
import { AppLink } from "./app-link";
import { Breadcrumbs, type Crumb, Overline, RowBox, RowLink, SoftTile } from "./brand/parts";
import { pill } from "./brand/pill";
import { FRAME } from "./brand/public-frame";
import { type ListedSalon, SalonGrid } from "./brand/salon-card";
import { isNear, type NearValues, nearParams, useLocate } from "./near-me";

export interface SalonSearchValues extends NearValues {
  /** Matches the name, suburb and postcode. */
  q?: string | undefined;
  /** Only salons with a live job. */
  hiring?: boolean | undefined;
  state?: AuState | undefined;
  /** A suburb's slug (`surry-hills`). */
  suburb?: string | undefined;
  /** How to show the suburb ("Surry Hills"), when known. Not part of the address. */
  suburbName?: string | undefined;
}

const NOT_NEAR = { lat: undefined, lng: undefined, near: undefined, km: undefined };

/** A search's query values, for the address and the API. Near me takes the place of a place. */
export const salonSearchParams = (values: SalonSearchValues) => {
  const near = isNear(values);
  return {
    q: values.q,
    hiring: values.hiring ? "true" : undefined,
    state: near ? undefined : values.state,
    suburb: near ? undefined : values.suburb,
    ...nearParams(values),
  };
};

/** Whether these values need a search, not a landing page. */
export const isSalonSearch = (values: SalonSearchValues) =>
  Boolean(values.q || values.hiring || isNear(values) || (values.suburb && !values.state));

/** Where a salon search goes. */
export function salonsHref(values: SalonSearchValues): string {
  if (!isSalonSearch(values)) {
    return salonsLandingPath({ state: values.state, suburbSlug: values.suburb });
  }
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(salonSearchParams(values))) {
    if (value) params.set(key, value);
  }
  return `/salons?${params}`;
}

export function SalonsListing({
  crumbs,
  heading,
  summary,
  values,
  salons,
  pages,
  empty,
}: {
  crumbs: Crumb[];
  heading: string;
  summary: string;
  values: SalonSearchValues;
  salons: ListedSalon[];
  pages: ReactNode;
  empty: { title: string; description: string };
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
          <SalonSearchBox values={values} />
        </div>
      </section>
      <section aria-label="Salons" className={cn(FRAME, "pt-6 pb-16 sm:pt-7 lg:pb-[72px]")}>
        <FilterRow values={values} />
        {salons.length > 0 ? (
          <SalonGrid salons={salons} />
        ) : (
          <div className="rounded-2xl border border-hairline bg-white px-6 py-12 text-center">
            <p className="font-semibold text-lg">{empty.title}</p>
            <p className="mt-1 text-stone-600">{empty.description}</p>
            <AppLink preload href="/salons" className={cn(pill("light", "outline", "sm"), "mt-5")}>
              See all salons
            </AppLink>
          </div>
        )}
        {pages}
      </section>
      <div className="rounded-t-[28px] bg-white shadow-[0_-6px_24px_rgba(28,25,23,0.06)]">
        <BrowseSalons current={isNear(values) ? undefined : values.state} />
        <WhatNext />
      </div>
    </>
  );
}

/** The place a search is in, as the "Where" field shows it. */
const whereOf = (values: SalonSearchValues) =>
  values.near ?? values.suburbName ?? values.suburb?.replace(/-/g, " ") ?? "";

const fieldInput =
  "w-full min-w-0 border-0 bg-transparent p-0 py-0.5 text-base text-stone-900 outline-none placeholder:text-stone-500";

/**
 * A salon's name, and a suburb or postcode (a postcode searches near it). Keeps Hiring now, and
 * the state while the suburb is the same one.
 */
function SalonSearchBox({ values }: { values: SalonSearchValues }) {
  const navigate = useNavigate();
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const text = (name: string) => {
      const value = form.get(name);
      return typeof value === "string" && value.trim() ? value.trim() : undefined;
    };
    const typed = text("where");
    const where: SalonSearchValues = !typed
      ? {}
      : /^\d{4}$/.test(typed)
        ? { near: typed, km: values.km ?? DEFAULT_RADIUS_KM }
        : { suburb: slugify(typed) || undefined };
    const sameSuburb = !!where.suburb && where.suburb === values.suburb;
    void navigate({
      href: salonsHref({
        q: text("q"),
        hiring: values.hiring,
        state: !typed || sameSuburb ? values.state : undefined,
        // Nothing typed keeps a near-me search's point.
        ...(typed ? where : { lat: values.lat, lng: values.lng, km: values.km }),
      }),
    });
  }
  return (
    <search>
      <form
        action="/salons"
        onSubmit={submit}
        className="flex max-w-[820px] flex-col gap-1 rounded-3xl border border-hairline bg-white p-1.5 sm:flex-row sm:items-center sm:rounded-full"
      >
        <label className="flex h-12 flex-[2] items-center gap-2.5 px-4">
          <Search className="size-[18px] shrink-0 text-stone-600" aria-hidden />
          <span className="sr-only">Salon name</span>
          <input name="q" placeholder="Salon name" defaultValue={values.q} className={fieldInput} />
        </label>
        <span
          aria-hidden
          className="mx-4 h-px bg-bone-muted sm:mx-0 sm:h-7 sm:w-px sm:bg-hairline"
        />
        <label className="flex h-12 flex-1 items-center gap-2.5 px-4">
          <MapPin className="size-[18px] shrink-0 text-stone-600" aria-hidden />
          <span className="sr-only">Suburb or postcode</span>
          <input
            name="where"
            placeholder="Suburb or postcode"
            autoComplete="address-level2"
            defaultValue={whereOf(values)}
            className={fieldInput}
          />
        </label>
        <button type="submit" className={pill("light", "solid", "md")}>
          Search
        </button>
      </form>
    </search>
  );
}

const choiceClass = (on: boolean) =>
  cn(
    "inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 font-semibold text-sm transition-colors",
    on
      ? "border-stone-900 bg-stone-900 text-bone"
      : "border-hairline bg-white text-stone-900 hover:border-stone-400",
  );

/** A filter as a link, ink when it's on. */
function Choice({ href, on, children }: { href: string; on: boolean; children: ReactNode }) {
  return (
    <AppLink preload href={href} aria-current={on ? "true" : undefined} className={choiceClass(on)}>
      {children}
    </AppLink>
  );
}

/** Something chosen that the pills don't show (a name, a suburb, near me), taken off by its link. */
function Chip({ href, children }: { href: string; children: ReactNode }) {
  return (
    <AppLink
      preload
      href={href}
      className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-stone-900 pr-2.5 pl-3.5 font-semibold text-[13px] text-bone hover:opacity-85"
    >
      {children}
      <X className="size-3.5" strokeWidth={2.4} aria-label="Remove" />
    </AppLink>
  );
}

/**
 * Above the cards: the states, then Hiring now, near me and anything else chosen. On a phone it's
 * one row that scrolls, Hiring now and near me first.
 */
function FilterRow({ values }: { values: SalonSearchValues }) {
  const navigate = useNavigate();
  const { locate, locating, problem } = useLocate();
  const near = isNear(values);
  const findNear = () =>
    locate(({ lat, lng }) =>
      navigate({
        href: salonsHref({
          q: values.q,
          hiring: values.hiring,
          lat,
          lng,
          km: values.km ?? DEFAULT_RADIUS_KM,
        }),
      }),
    );
  const km = values.km ?? DEFAULT_RADIUS_KM;
  const looseSuburb = values.suburb && !values.state && !near;
  return (
    <div className="mb-5 sm:mb-6">
      <div className="-mx-6 flex items-center gap-2 overflow-x-auto px-6 pb-1 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 sm:pb-0">
        <Choice
          href={salonsHref({ ...values, state: undefined, suburb: undefined })}
          on={!near && !values.state && !values.suburb}
        >
          All
        </Choice>
        {AU_STATES.map((state) => (
          <Choice
            key={state.value}
            href={salonsHref({ ...values, ...NOT_NEAR, state: state.value, suburb: undefined })}
            on={!near && values.state === state.value}
          >
            {state.value}
          </Choice>
        ))}
        <span aria-hidden className="mx-1.5 hidden h-6 w-px shrink-0 bg-hairline sm:block" />
        <div className="flex shrink-0 items-center gap-2 max-sm:order-first">
          <Choice href={salonsHref({ ...values, hiring: !values.hiring })} on={!!values.hiring}>
            <BriefcaseBusiness className="size-[15px]" aria-hidden />
            Hiring now
          </Choice>
          {near ? (
            <Chip href={salonsHref({ ...values, ...NOT_NEAR })}>
              {values.near ? `Near ${values.near}, ${km} km` : `Near you, ${km} km`}
            </Chip>
          ) : (
            <button
              type="button"
              onClick={findNear}
              disabled={locating}
              className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2 font-semibold text-[15px] text-teal hover:text-[#173c43] disabled:opacity-60"
            >
              <MapPin className="size-4" aria-hidden />
              {locating ? "Finding you…" : "Salons near me"}
            </button>
          )}
          {looseSuburb && (
            <Chip href={salonsHref({ ...values, suburb: undefined })}>
              {values.suburbName ?? values.suburb?.replace(/-/g, " ")}
            </Chip>
          )}
          {values.q && <Chip href={salonsHref({ ...values, q: undefined })}>“{values.q}”</Chip>}
        </div>
      </div>
      {problem && (
        <p role="alert" className="mt-2 text-sm text-stone-600">
          {problem}
        </p>
      )}
    </div>
  );
}

/** Every state's salons, one click (and one crawl) away. */
function BrowseSalons({ current }: { current?: AuState | undefined }) {
  return (
    <section className={cn(FRAME, "pt-9 sm:pt-14")}>
      <h2 className="mb-4 font-bold text-[22px] leading-7 tracking-[-0.3px] sm:mb-5 sm:text-[26px] sm:leading-8">
        Browse salons
      </h2>
      <Overline as="h3" className="mb-2">
        By state
      </Overline>
      <RowBox className="grid sm:grid-cols-2">
        {AU_STATES.map((state) => (
          <RowLink
            key={state.value}
            href={salonsLandingPath({ state: state.value })}
            current={current === state.value}
          >
            Salons in {state.label}
          </RowLink>
        ))}
      </RowBox>
    </section>
  );
}

/**
 * The two tiles: the jobs, and adding your salon. Each account is one kind (D-61), so a salon's
 * doesn't see the jobs tile and a job seeker's doesn't see the salon one.
 */
function WhatNext() {
  const { me } = useRouteContext({ from: "__root__" });
  const salon = me?.kind === "salon";
  if (salon) return <div className="pb-14 sm:pb-16" />;
  // Signed out, the salon sign-in; none for a job seeker's account.
  const addSalon = addSalonCta(me);
  return (
    <section className={cn(FRAME, "flex flex-col gap-3 pt-10 pb-14 sm:flex-row sm:gap-4 sm:pb-16")}>
      <SoftTile tone="rose" title="Looking for work" action="See all jobs" href="/jobs">
        See the jobs these salons are hiring for, and apply with one profile.
      </SoftTile>
      {addSalon && (
        <SoftTile tone="sage" title="Run a salon?" action={addSalon.label} href={addSalon.href}>
          Add your salon to get a page like these, post jobs and see each applicant’s profile.
        </SoftTile>
      )}
    </section>
  );
}
