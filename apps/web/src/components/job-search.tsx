/**
 * The job search forms of the public pages (D-63). Role, state and suburb alone go to their
 * landing page (`/jobs/colourist/new-south-wales/surry-hills`), the address search engines know; a keyword, an
 * employment type, a suburb without a state, or near me searches `/jobs?…`.
 *
 * - `HeroSearch`, on the home page: what, role and where.
 * - `SlimSearch`, on a listing: what and where, keeping the filters already chosen.
 * - `NearMeButton`: the browser's location, then the jobs near it.
 *
 * "Where" takes a suburb or a postcode: a postcode searches near it, within the usual distance.
 */

import type { AuState, EmploymentType, JobRole } from "@salonstaff/shared";
import { DEFAULT_RADIUS_KM, jobsLandingPath, offeredRoles, slugify } from "@salonstaff/shared";
import { cn } from "@salonstaff/ui/lib/utils";
import { useNavigate } from "@tanstack/react-router";
import { Crosshair, MapPin, Search } from "lucide-react";
import type { FormEvent } from "react";
import { roleSlug, useJobRoles } from "@/lib/job-roles";
import { pill } from "./brand/pill";
import { isNear, type NearValues, nearFromForm, nearParams, useLocate } from "./near-me";

export interface JobSearchValues extends NearValues {
  q?: string | undefined;
  role?: JobRole | undefined;
  state?: AuState | undefined;
  type?: EmploymentType | undefined;
  /** A suburb's slug (`surry-hills`). */
  suburb?: string | undefined;
  /** How to show the suburb in the form ("Surry Hills"), when known. Not part of the address. */
  suburbName?: string | undefined;
}

/** Where a search goes. */
export function searchHref(values: JobSearchValues): string {
  const { q, role, type } = values;
  const near = isNear(values);
  // Near me takes the place of a suburb and state.
  const state = near ? undefined : values.state;
  const suburb = near ? undefined : values.suburb;
  // A role's landing page needs its slug: one we don't know is searched for instead.
  const slug = role ? roleSlug(role) : undefined;
  if (!q && !type && !near && (!suburb || state) && (!role || slug))
    return jobsLandingPath({ roleSlug: slug, state, suburbSlug: suburb });
  const params = new URLSearchParams();
  if (q) params.set("q", q);
  if (role) params.set("role", role);
  if (state) params.set("state", state);
  if (suburb) params.set("suburb", suburb);
  if (type) params.set("type", type);
  for (const [key, value] of Object.entries(nearParams(values))) if (value) params.set(key, value);
  return `/jobs?${params}`;
}

/** What a "Where" field says: a postcode to search near, or a suburb. */
function whereValues(where: string | undefined): JobSearchValues {
  if (!where) return {};
  if (/^\d{4}$/.test(where)) return { near: where, km: DEFAULT_RADIUS_KM };
  const suburb = slugify(where);
  return suburb ? { suburb } : {};
}

/** Submits a search form: its fields, read by name, become the search's address. */
function useSubmitSearch() {
  const navigate = useNavigate();
  return (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const text = (name: string) => {
      const value = form.get(name);
      return typeof value === "string" && value.trim() ? value.trim() : undefined;
    };
    const typed = text("where");
    const where = whereValues(typed);
    // The same suburb as the listing's keeps its state (and so its landing page); another place
    // replaces it, and a postcode replaces both. Nothing typed keeps a near-me search's point.
    const sameSuburb = !!where.suburb && where.suburb === text("currentSuburb");
    void navigate({
      href: searchHref({
        q: text("q"),
        role: text("role") as JobRole | undefined,
        type: text("type") as EmploymentType | undefined,
        state: !typed || sameSuburb ? (text("state") as AuState | undefined) : undefined,
        ...(typed ? where : nearFromForm(form)),
      }),
    });
  };
}

/** The place a search is in, as the "Where" field shows it. */
const whereOf = (values: JobSearchValues) =>
  values.near ?? values.suburbName ?? values.suburb?.replace(/-/g, " ") ?? "";

const fieldLabel = "font-semibold text-stone-600 text-xs";
const fieldInput =
  "w-full min-w-0 border-0 bg-transparent p-0 py-0.5 text-base text-stone-900 outline-none placeholder:text-stone-500";

/** The home page's search: what, role and where, in one white box. */
export function HeroSearch({ className }: { className?: string }) {
  const submit = useSubmitSearch();
  const roles = offeredRoles(useJobRoles());
  return (
    <search className={className}>
      <form
        action="/jobs"
        onSubmit={submit}
        className="flex max-w-[940px] flex-col gap-1 rounded-3xl border border-hairline bg-white p-1.5 shadow-[0_2px_12px_rgba(28,25,23,0.06)] md:flex-row md:items-stretch md:p-2"
      >
        <label className="flex flex-[1.5] flex-col justify-center rounded-2xl px-4 py-2.5 focus-within:bg-bone-muted md:px-[18px]">
          <span className={fieldLabel}>What</span>
          <input name="q" placeholder="Job title, salon or skill" className={fieldInput} />
        </label>
        <span
          aria-hidden
          className="mx-4 h-px bg-bone-muted md:mx-0 md:my-3 md:h-auto md:w-px md:bg-hairline"
        />
        <label className="flex flex-1 flex-col justify-center rounded-2xl px-4 py-2.5 focus-within:bg-bone-muted md:px-[18px]">
          <span className={fieldLabel}>Role</span>
          <select
            name="role"
            defaultValue=""
            className={cn(fieldInput, "cursor-pointer appearance-none")}
          >
            <option value="">All roles</option>
            {roles.map((role) => (
              <option key={role.value} value={role.value}>
                {role.label}
              </option>
            ))}
          </select>
        </label>
        <span
          aria-hidden
          className="mx-4 h-px bg-bone-muted md:mx-0 md:my-3 md:h-auto md:w-px md:bg-hairline"
        />
        <label className="flex flex-[1.3] flex-col justify-center rounded-2xl px-4 py-2.5 focus-within:bg-bone-muted md:px-[18px]">
          <span className={fieldLabel}>Where</span>
          <input
            name="where"
            placeholder="Suburb or postcode"
            autoComplete="address-level2"
            className={fieldInput}
          />
        </label>
        {/* Corners that follow the box's (24px less its 8px padding), not a pill's (D-68). */}
        <button
          type="submit"
          className={cn(pill("light", "solid", "lg"), "rounded-2xl md:h-auto md:min-h-14")}
        >
          <Search className="size-[18px]" aria-hidden />
          Search jobs
        </button>
      </form>
    </search>
  );
}

/** A listing's search: what and where, keeping its role, state and job type. */
export function SlimSearch({ values }: { values: JobSearchValues }) {
  const submit = useSubmitSearch();
  return (
    <search>
      <form
        action="/jobs"
        onSubmit={submit}
        className="flex max-w-[820px] flex-col gap-1 rounded-3xl border border-hairline bg-white p-1.5 sm:flex-row sm:items-center sm:rounded-full"
      >
        {values.role && <input type="hidden" name="role" value={values.role} />}
        {values.state && <input type="hidden" name="state" value={values.state} />}
        {values.type && <input type="hidden" name="type" value={values.type} />}
        {values.suburb && <input type="hidden" name="currentSuburb" value={values.suburb} />}
        {values.lat !== undefined && values.lng !== undefined && (
          <>
            <input type="hidden" name="lat" value={values.lat} />
            <input type="hidden" name="lng" value={values.lng} />
            <input type="hidden" name="km" value={values.km ?? DEFAULT_RADIUS_KM} />
          </>
        )}
        <label className="flex h-12 flex-[2] items-center gap-2.5 px-4">
          <Search className="size-[18px] shrink-0 text-stone-600" aria-hidden />
          <span className="sr-only">Keywords</span>
          <input
            name="q"
            placeholder="Job title, salon or skill"
            defaultValue={values.q}
            className={fieldInput}
          />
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

/**
 * Jobs near me: asks the browser where it is, then searches near there, keeping `values`' role,
 * keywords and job type. Says why when it can't.
 */
export function NearMeButton({
  values = {},
  look = "link",
  className,
}: {
  values?: JobSearchValues;
  /** `link`: teal words with a pin; `card`: the listing's tile with a line under it. */
  look?: "link" | "card" | "pill";
  className?: string;
}) {
  const navigate = useNavigate();
  const { locate, locating, problem } = useLocate();
  const find = () =>
    locate(({ lat, lng }) =>
      navigate({
        href: searchHref({
          q: values.q,
          role: values.role,
          type: values.type,
          lat,
          lng,
          km: values.km ?? DEFAULT_RADIUS_KM,
        }),
      }),
    );
  const label = locating ? "Finding you…" : "Jobs near me";
  return (
    <div className={cn("flex flex-col gap-1", className)}>
      {look === "card" ? (
        <button
          type="button"
          onClick={find}
          disabled={locating}
          className="flex w-full cursor-pointer items-center gap-3 rounded-2xl bg-teal-tint p-4 text-left text-stone-900 transition-colors hover:bg-teal-soft disabled:cursor-default disabled:opacity-60"
        >
          <Crosshair className="size-5 shrink-0 text-teal" aria-hidden />
          <span>
            <span className="block font-semibold text-[15px]">{label}</span>
            <span className="block text-[13px] text-stone-600">
              Nearest first, within {values.km ?? DEFAULT_RADIUS_KM} km
            </span>
          </span>
        </button>
      ) : look === "pill" ? (
        <button
          type="button"
          onClick={find}
          disabled={locating}
          className={cn(pill("light", "soft", "sm"), "font-semibold text-sm")}
        >
          <Crosshair className="size-4" aria-hidden />
          {label}
        </button>
      ) : (
        <button
          type="button"
          onClick={find}
          disabled={locating}
          className="inline-flex h-11 cursor-pointer items-center gap-1.5 self-start rounded-full px-2 font-semibold text-[15px] text-teal hover:text-teal-dark disabled:cursor-default disabled:opacity-60"
        >
          {/* The pin is taller than the capitals: centred on them, not on the line, so it doesn't
              hang below the words. */}
          <MapPin className="-translate-y-[1.5px] size-[15px]" aria-hidden />
          {label}
        </button>
      )}
      {problem && (
        <p role="alert" className="text-sm text-stone-600">
          {problem}
        </p>
      )}
    </div>
  );
}
