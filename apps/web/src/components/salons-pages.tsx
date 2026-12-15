/**
 * The /salons pages (D-07): the salons on Salon Staff by place, a search of them, salon pages, and
 * claiming a listing (`{salon page}/claim`, D-04). The listings and salon pages are in the style
 * guide (D-64: `salons-listing.tsx`, `salon-page.tsx`), and so are the claim pages (D-71:
 * `claim.tsx`).
 */
import { notFound, redirect } from "@tanstack/react-router";
import { ApiProblem, api, type Schemas } from "@/lib/api";
import { stateLabel } from "@/lib/format";
import { breadcrumbList, itemList, seo, withPage } from "@/lib/seo";
import { salonBusiness } from "@/lib/structured-data";
import { Pages } from "./jobs-listing";
import { describeNear, isNear, nearQuery } from "./near-me";
import { SalonPageView } from "./salon-page";
import {
  isSalonSearch,
  type SalonSearchValues,
  SalonsListing,
  salonSearchParams,
} from "./salons-listing";

export { isSalonSearch, type SalonSearchValues, salonSearchParams };

export type SalonsLanding = Extract<Schemas["SalonsPath"], { kind: "landing" }>;
export type SalonPage = Extract<Schemas["SalonsPath"], { kind: "salon" }>;
export type SalonsSearch = {
  kind: "search";
  values: SalonSearchValues;
  salons: Schemas["SalonList"];
};
export type SalonClaimPage = { kind: "claim"; page: SalonPage };
export type SalonsPageData = SalonsLanding | SalonPage | SalonsSearch | SalonClaimPage;

/** `then`: what follows the salon's path on the page asked for (its claim page's `/claim`). */
export async function loadSalonsPath(
  path: string,
  page = 1,
  then = "",
): Promise<SalonsLanding | SalonPage> {
  const { data, error, response } = await api.GET("/v1/salons/by-path", {
    params: { query: { path, page } },
  });
  if (response.status === 404 || response.status === 400) throw notFound();
  if (!data) throw new ApiProblem(response.status, error);
  if (data.kind === "redirect")
    throw redirect({ href: `${data.redirect}${then}`, statusCode: 301 });
  if (data.kind === "landing" && page > 1 && page > data.salons.pageCount) throw notFound();
  return data;
}

/** `/salons/{state}/{suburb}/{salon}/claim`: the salon's page, to claim. */
export async function loadClaimPage(salonPath: string): Promise<SalonClaimPage> {
  // A renamed salon's claim page follows it, as does one with a state's code (D-74).
  const page = await loadSalonsPath(salonPath, 1, "/claim");
  if (page.kind !== "salon") throw notFound();
  if (page.salon.path !== salonPath) {
    throw redirect({ href: `${page.salon.path}/claim`, statusCode: 301 });
  }
  return { kind: "claim", page };
}

export async function searchSalons(values: SalonSearchValues, page = 1): Promise<SalonsSearch> {
  const { data, error, response } = await api.GET("/v1/salons", {
    params: {
      query: {
        q: values.q,
        hiring: values.hiring ? ("true" as const) : undefined,
        state: isNear(values) ? undefined : values.state,
        suburb: isNear(values) ? undefined : values.suburb,
        ...nearQuery(values),
        page,
      },
    },
  });
  if (!data) throw new ApiProblem(response.status, error);
  return { kind: "search", values, salons: data };
}

export function salonsHead(data: SalonsPageData | undefined) {
  if (!data) return {};
  if (data.kind === "claim") {
    return seo({ title: `Claim ${data.page.salon.name}`, noindex: true });
  }
  if (data.kind === "salon") {
    const { salon } = data;
    const hiring = salon.liveJobs
      ? `Hiring now: ${salon.liveJobs} job${salon.liveJobs === 1 ? "" : "s"}.`
      : "";
    const about = salon.about ? ` ${salon.about.replace(/\s+/g, " ")}` : "";
    const description = `${salon.name}, a salon in ${salon.suburb} ${salon.state}. ${hiring}${about}`;
    return seo({
      title: `${salon.name}, ${salon.suburb} ${salon.state}`,
      description: description.length > 160 ? `${description.slice(0, 157)}…` : description,
      path: salon.path,
      noindex: data.noindex,
      image: salon.heroUrl ?? salon.logoUrl,
      jsonLd: [salonBusiness(salon, data.jobs), breadcrumbList(data.breadcrumbs)],
    });
  }
  if (data.kind === "search") {
    return seo({ title: "Search salons", path: "/salons", noindex: true });
  }
  const { salons } = data;
  return seo({
    title: salons.page > 1 ? `${data.heading} (page ${salons.page})` : data.heading,
    description: `${data.heading}: ${salons.total} salon${salons.total === 1 ? "" : "s"}, with the jobs they're hiring for.`,
    path: withPage(data.path, salons.page),
    noindex: data.noindex,
    jsonLd: [
      breadcrumbList(data.breadcrumbs),
      itemList(
        salons.items.map((salon) => salon.path),
        (salons.page - 1) * salons.pageSize,
      ),
    ],
  });
}

export function SalonsPage({
  data,
  claim,
}: {
  data: SalonsPageData;
  /** The claim page's content, given by the route (it needs who's signed in). */
  claim?: (page: SalonPage) => React.ReactNode;
}) {
  if (data.kind === "salon") return <SalonPageView page={data} />;
  if (data.kind === "claim") return <>{claim?.(data.page)}</>;
  if (data.kind === "search") return <SearchView data={data} />;
  return <LandingView landing={data} />;
}

const salonsCount = (n: number) => (n === 1 ? "1 salon" : `${n} salons`);

function LandingView({ landing }: { landing: SalonsLanding }) {
  const { salons } = landing;
  const values: SalonSearchValues = {
    state: landing.state ?? undefined,
    suburb: landing.suburbSlug ?? undefined,
    suburbName: landing.suburbName ?? undefined,
  };
  return (
    <SalonsListing
      crumbs={landing.breadcrumbs}
      heading={landing.heading}
      summary={
        salons.total === 0
          ? "No salons on Salon Staff here yet."
          : `${salonsCount(salons.total)} on Salon Staff${salons.total > 1 ? ", those hiring first" : ""}`
      }
      values={values}
      salons={salons.items}
      empty={{
        title: "No salons listed here yet",
        description: "Try the whole state, or search near a postcode.",
      }}
      pages={<Pages path={landing.path} page={salons.page} pageCount={salons.pageCount} />}
    />
  );
}

/** Where a search is: the suburb, else the state. */
const placeOf = (values: SalonSearchValues) =>
  isNear(values)
    ? undefined
    : (values.suburbName ?? values.suburb?.replace(/-/g, " ")) ||
      (values.state ? stateLabel(values.state) : undefined);

function SearchView({ data }: { data: SalonsSearch }) {
  const { salons, values } = data;
  const place = placeOf(values);
  // Hiring now on a state's or suburb's page keeps its heading's place.
  const heading =
    values.hiring && !values.q && !isNear(values)
      ? place
        ? `Salons hiring in ${place}`
        : "Salons hiring now"
      : "Search salons";
  const found = [
    values.hiring && heading === "Search salons" ? "hiring now" : "",
    values.q ? `for “${values.q}”` : "",
    place && heading === "Search salons" ? `in ${place}` : "",
    isNear(values) ? `${describeNear(values)}, nearest first` : "",
  ].filter(Boolean);
  return (
    <SalonsListing
      crumbs={[
        { name: "Salons", path: "/salons" },
        { name: "Search", path: "#search" },
      ]}
      heading={heading}
      summary={`${salonsCount(salons.total)} found${found.length ? ` ${found.join(" ")}` : ""}`}
      values={values}
      salons={salons.items}
      empty={{
        title: "No salons match",
        description: "Try a wider distance, a suburb or postcode, or another name.",
      }}
      pages={
        <Pages
          path="/salons"
          page={salons.page}
          pageCount={salons.pageCount}
          search={salonSearchParams(values)}
        />
      }
    />
  );
}
