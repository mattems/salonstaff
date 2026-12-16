/**
 * What the salon area's layouts read for the page under them (D-57): your salons and businesses
 * (`/employer`) and the salon whose page it is (`/employer/$salonId`). Their loaders run alongside the page's
 * own, so a page reads them here, or its loader awaits them next to its own requests.
 *
 * Also which of your businesses you're working in (D-76): an account can be on several, and the
 * area shows one at a time. A page says which when it's about a salon (in its path or `?salon=`)
 * or names one (`?business=`, as emails' links do); otherwise it's the one this browser was last
 * in (a cookie), or the first.
 */
import { getRouteApi, notFound } from "@tanstack/react-router";
import type { BusinessSummary, SalonSummary } from "@/components/salon-shell";
import type { Area } from "@/routes/employer";
import { serverHooks } from "./server-context";

const area = getRouteApi("/employer");
const oneSalon = getRouteApi("/employer/$salonId");

/** The salons you reach in the business you're working in, with their unread counts. */
export const useSalons = () => area.useLoaderData().salons;

/** The business you're working in (D-76); null before you add or claim a salon. */
export const useBusiness = () => area.useLoaderData().business;

/** Every business you're on, the one you're working in among them. */
export const useBusinesses = () => area.useLoaderData().businesses;

/** The salon whose page this is, as read with this page. */
export const useSalon = () => oneSalon.useLoaderData();

/**
 * In a loader under one of those layouts (its `parentMatchPromise`): what the layout read. Await
 * it in a `Promise.all` with the page's own requests, so they go together.
 */
export async function layoutData<T>(parent: Promise<{ loaderData?: T }>): Promise<T> {
  const match = await parent;
  // The layout redirected or failed: that's what shows, never this page's data.
  if (match.loaderData === undefined) throw notFound();
  return match.loaderData;
}

const BUSINESS_COOKIE = "ss_business";
const BUSINESS_ID = /^biz_[a-z0-9]{1,40}$/;
const SALON_ID = /^sln_[a-z0-9]{1,40}$/;

const businessIdOf = (value: unknown) =>
  typeof value === "string" && BUSINESS_ID.test(value) ? value : undefined;

/** The business this browser was last working in: from the page's request on the server. */
export function rememberedBusiness(): string | undefined {
  const header =
    typeof document === "undefined"
      ? (serverHooks()?.current()?.request.headers.get("Cookie") ?? "")
      : document.cookie;
  for (const part of header.split(";")) {
    const [name, value] = part.trim().split("=");
    if (name === BUSINESS_COOKIE) return businessIdOf(value);
  }
  return undefined;
}

/** Remembers the business you're working in, for the next page and the next visit. */
export function rememberBusiness(id: string) {
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  // biome-ignore lint/suspicious/noDocumentCookie: the Cookie Store API isn't in every browser we serve.
  document.cookie = `${BUSINESS_COOKIE}=${id}; Path=/; Max-Age=31536000; SameSite=Lax${secure}`;
}

interface Place {
  pathname: string;
  search: unknown;
}

/** What a page says about its business: `?business=`, or a salon in its path or `?salon=`. */
function askedOf({ pathname, search }: Place): { businessId?: string; salonId?: string } {
  const query = (search ?? {}) as Record<string, unknown>;
  const [, , first] = pathname.split("/");
  const salonId = first && SALON_ID.test(first) ? first : query.salon;
  return {
    businessId: businessIdOf(query.business),
    salonId: typeof salonId === "string" && SALON_ID.test(salonId) ? salonId : undefined,
  };
}

/** The business a page is about, of yours: see the top of this file. */
export function businessFor(
  place: Place,
  businesses: BusinessSummary[],
  salons: SalonSummary[],
): BusinessSummary | null {
  const asked = askedOf(place);
  const find = (id: string | undefined) => (id ? businesses.find((b) => b.id === id) : undefined);
  const ofSalon = salons.find((s) => s.id === asked.salonId)?.business?.id;
  return (
    find(asked.businessId) ?? find(ofSalon) ?? find(rememberedBusiness()) ?? businesses[0] ?? null
  );
}

/**
 * For the loader of a page about one business (its salons' jobs, applicants and messages, its
 * team or billing): `read` with the business the layout settles on. It starts with this browser's
 * guess, alongside the layout's own requests; only when the layout settles on another (a new
 * browser, or a business you've left) does it read again. Undefined: you're on no business yet.
 */
export async function forBusiness<T>(
  {
    location,
    parentMatchPromise,
  }: { location: Place; parentMatchPromise: Promise<{ loaderData?: Area }> },
  read: (businessId: string | undefined) => Promise<T>,
): Promise<T> {
  const asked = askedOf(location);
  const guess = asked.salonId ? undefined : (asked.businessId ?? rememberedBusiness());
  const early = guess
    ? read(guess).then(
        (value) => ({ ok: true as const, value }),
        (error: unknown) => ({ ok: false as const, error }),
      )
    : null;
  const { business } = await layoutData(parentMatchPromise);
  if (early && guess === business?.id) {
    const result = await early;
    if (!result.ok) throw result.error;
    return result.value;
  }
  return read(business?.id);
}
