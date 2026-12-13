import { AU_STATE_VALUES, type AuState, slugify } from "@salonstaff/shared";
import { createFileRoute } from "@tanstack/react-router";
import { pageNumber } from "@/components/jobs-pages";
import { parseNear } from "@/components/near-me";
import {
  isSalonSearch,
  loadSalonsPath,
  type SalonSearchValues,
  SalonsPage,
  salonsHead,
  searchSalons,
} from "@/components/salons-pages";

const text = (value: unknown, max: number) =>
  typeof value === "string" && value.trim() ? value.trim().slice(0, max) : undefined;

/**
 * /salons: every salon on Salon Staff, or a search of them (`?q=`, `?hiring=true`, a state or
 * suburb with those, near me; not indexed).
 */
export const Route = createFileRoute("/salons/")({
  validateSearch: (
    search: Record<string, unknown>,
  ): SalonSearchValues & { page?: number | undefined } => ({
    q: text(search.q, 100),
    hiring: search.hiring === "true" || search.hiring === true ? true : undefined,
    state: AU_STATE_VALUES.find((state) => state === search.state) as AuState | undefined,
    suburb: slugify(text(search.suburb, 80) ?? "") || undefined,
    ...parseNear(search),
    page: pageNumber(search.page),
  }),
  loaderDeps: ({ search }) => search,
  loader: ({ deps }) => {
    const { page, ...values } = deps;
    return isSalonSearch(values) ? searchSalons(values, page) : loadSalonsPath("/salons", page);
  },
  head: ({ loaderData }) => salonsHead(loaderData),
  component: SalonsIndex,
});

function SalonsIndex() {
  return <SalonsPage data={Route.useLoaderData()} />;
}
