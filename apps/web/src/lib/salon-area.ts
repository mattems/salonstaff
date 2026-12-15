/**
 * What the salon area's layouts read for the page under them (D-57): your salons and business
 * (`/employer`) and the salon whose page it is (`/employer/$salonId`). Their loaders run alongside the page's
 * own, so a page reads them here, or its loader awaits them next to its own requests.
 */
import { getRouteApi, notFound } from "@tanstack/react-router";

const area = getRouteApi("/employer");
const oneSalon = getRouteApi("/employer/$salonId");

/** The salons you reach, with their unread counts, as read with this page. */
export const useSalons = () => area.useLoaderData().salons;

/** Your business (D-76), with its requests to pay; null before you add or claim a salon. */
export const useBusiness = () => area.useLoaderData().business;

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
