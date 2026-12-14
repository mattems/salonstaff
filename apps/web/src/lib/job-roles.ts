/**
 * The job roles (D-72), which staff manage in the admin portal: `GET /v1/site/job-roles`. The root
 * route reads them for every page (`loadJobRoles`), kept a minute on the server and a few in the
 * browser, so they're rarely waited on.
 *
 * Components use `useJobRoles()`. `roleLabel` and `roleSlug` (for code outside components, such as
 * a page's `head`) read the list last loaded, which is the same list for everyone.
 */
import { type JobRoleInfo, labelFor, roleSlugOf } from "@salonstaff/shared";
import { useRouteContext } from "@tanstack/react-router";
import { ApiProblem, api } from "./api";

const SERVER_TTL_MS = 60_000;
const BROWSER_TTL_MS = 5 * 60_000;

/** The list last loaded. */
let known: JobRoleInfo[] = [];
let loadedAt = 0;
/** In the browser, the load under way, so pages loading together share it. */
let loading: Promise<JobRoleInfo[]> | undefined;

async function fetchRoles(): Promise<JobRoleInfo[]> {
  const { data, error, response } = await api.GET("/v1/site/job-roles");
  if (!data) throw new ApiProblem(response.status, error);
  known = data.roles;
  loadedAt = Date.now();
  return known;
}

/**
 * The roles, from the API when the last load is old. If the API doesn't answer, the last list
 * (empty on a fresh server) rather than a broken page.
 */
export async function loadJobRoles(): Promise<JobRoleInfo[]> {
  const server = typeof window === "undefined";
  const fresh =
    known.length > 0 && Date.now() - loadedAt < (server ? SERVER_TTL_MS : BROWSER_TTL_MS);
  if (fresh) return known;
  try {
    // On the server a load isn't shared between requests: a Worker can't wait on another
    // request's fetch. In the browser one load serves every page asking at once.
    if (server) return await fetchRoles();
    loading ??= fetchRoles().finally(() => {
      loading = undefined;
    });
    return await loading;
  } catch (error) {
    console.error("Couldn't load the job roles", error);
    return known;
  }
}

/** In the browser, the list the server rendered the page with, so the first render matches it. */
export function rememberJobRoles(roles: JobRoleInfo[]) {
  if (typeof window === "undefined" || known.length > 0) return;
  known = roles;
  loadedAt = Date.now();
}

/** Every role, retired ones too, in the order staff set. */
export function useJobRoles(): JobRoleInfo[] {
  return useRouteContext({ from: "__root__" }).jobRoles;
}

/** The list last loaded, for code outside components. */
export const jobRoleList = (): readonly JobRoleInfo[] => known;

/** The role's name ("Hairdresser / Stylist"), or the value itself for one that isn't known. */
export const roleLabel = (value: string) => labelFor(known, value);

/** The role's listing page slug, or undefined for one that isn't known. */
export const roleSlug = (value: string | null | undefined) => roleSlugOf(known, value);
