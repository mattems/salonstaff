/**
 * Public URLs for jobs, salons and the listing ("landing") pages around them. Every link to a
 * public page is built here, so the web app, the sitemap, emails and the mobile app agree.
 *
 * Paths are lowercase and hyphenated with no IDs. States are a fixed list and no role's slug is
 * one's (`roleSlugProblem`), so the first segment after /jobs says what kind of page it is.
 */
import { AU_STATES, type AuState, JOB_ROLE_LIMITS } from "./constants";

/** A state's segment is its name, "victoria", "new-south-wales" (D-74). */
const STATE_SLUG = Object.fromEntries(AU_STATES.map((s) => [s.value, slugify(s.label)])) as Record<
  AuState,
  string
>;

/**
 * The state each segment names: its name, and its code ("vic"), which addresses used until D-74.
 * A code still reads, so its old links work: the API answers them with a 301 to the name.
 */
const STATE_BY_SLUG = new Map<string, AuState>(
  AU_STATES.flatMap((s) => [
    [STATE_SLUG[s.value], s.value],
    [s.value.toLowerCase(), s.value],
  ]),
);

/** "Willow & Ash Hair" → "willow-and-ash-hair". */
export function slugify(input: string, max = 80): string {
  return input
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/&/g, " and ")
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, max)
    .replace(/-+$/g, "");
}

export const stateSlug = (state: AuState) => STATE_SLUG[state];

export function stateFromSlug(slug: string): AuState | null {
  return STATE_BY_SLUG.get(slug) ?? null;
}

/**
 * Why a job role's URL slug can't be used, or null when it can (D-72). The first segment after
 * /jobs is a state or a role, so a role's slug is never a state's name or code.
 */
export function roleSlugProblem(slug: string): string | null {
  if (!slug) return "Give the role a URL";
  if (slug.length > JOB_ROLE_LIMITS.slugMax) {
    return `At most ${JOB_ROLE_LIMITS.slugMax} characters`;
  }
  if (!SLUG_RE.test(slug)) {
    return "Lowercase letters, numbers and single hyphens only (colour-specialist)";
  }
  if (STATE_BY_SLUG.has(slug)) return "That's a state's URL";
  return null;
}

/** The slug a job is stored under (before any -2 suffix for a clash in the same suburb). */
export const jobBaseSlug = (title: string, salonName: string) => slugify(`${title} ${salonName}`);

export interface PlacedSlug {
  state: AuState;
  suburbSlug: string;
  slug: string;
}

export const jobPath = (job: PlacedSlug) =>
  `/jobs/${stateSlug(job.state)}/${job.suburbSlug}/${job.slug}`;
export const salonPath = (salon: PlacedSlug) =>
  `/salons/${stateSlug(salon.state)}/${salon.suburbSlug}/${salon.slug}`;

export interface JobsLanding {
  /** The role's URL slug (`JobRoleInfo.slug`), not its value. */
  roleSlug?: string | undefined;
  state?: AuState | undefined;
  /** Only with a state. */
  suburbSlug?: string | undefined;
}

export function jobsLandingPath({ roleSlug, state, suburbSlug }: JobsLanding): string {
  const parts = ["/jobs"];
  if (roleSlug) parts.push(roleSlug);
  if (state) {
    parts.push(stateSlug(state));
    if (suburbSlug) parts.push(suburbSlug);
  }
  return parts.join("/");
}

export function salonsLandingPath({ state, suburbSlug }: Omit<JobsLanding, "roleSlug">): string {
  const parts = ["/salons"];
  if (state) {
    parts.push(stateSlug(state));
    if (suburbSlug) parts.push(suburbSlug);
  }
  return parts.join("/");
}

export type JobsRoute =
  | { kind: "landing"; roleSlug?: string; state?: AuState; suburbSlug?: string }
  | { kind: "job"; state: AuState; suburbSlug: string; slug: string };

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/**
 * Reads the segments after /jobs. Null when they can't be a page of ours (a 404). A first segment
 * that isn't a state is taken for a role's slug: whether there's such a role is the API's to say.
 */
export function parseJobsPath(segments: string[]): JobsRoute | null {
  if (segments.some((s) => !SLUG_RE.test(s)) || segments.length > 3) return null;
  const [first, second, third] = segments;
  if (first === undefined) return { kind: "landing" };
  const state = stateFromSlug(first);
  if (state) {
    if (second === undefined) return { kind: "landing", state };
    if (third === undefined) return { kind: "landing", state, suburbSlug: second };
    return { kind: "job", state, suburbSlug: second, slug: third };
  }
  const roleSlug = first;
  if (second === undefined) return { kind: "landing", roleSlug };
  const roleState = stateFromSlug(second);
  if (!roleState) return null;
  return third === undefined
    ? { kind: "landing", roleSlug, state: roleState }
    : { kind: "landing", roleSlug, state: roleState, suburbSlug: third };
}

export type SalonsRoute =
  | { kind: "landing"; state?: AuState; suburbSlug?: string }
  | { kind: "salon"; state: AuState; suburbSlug: string; slug: string };

/** Reads the segments after /salons. */
export function parseSalonsPath(segments: string[]): SalonsRoute | null {
  if (segments.some((s) => !SLUG_RE.test(s)) || segments.length > 3) return null;
  const [first, second, third] = segments;
  if (first === undefined) return { kind: "landing" };
  const state = stateFromSlug(first);
  if (!state) return null;
  if (second === undefined) return { kind: "landing", state };
  if (third === undefined) return { kind: "landing", state, suburbSlug: second };
  return { kind: "salon", state, suburbSlug: second, slug: third };
}

/** A job seeker's share page (D-13). Not indexed; the code is unguessable. */
export const profilePath = (code: string) => `/p/${code}`;

/** Where a referee writes an endorsement, from the link in their email. */
export const endorsePath = (token: string) => `/endorse/${token}`;

/** The website's help page: how to contact support. The app links to it. */
export const HELP_PATH = "/help";

/**
 * While the website shows its holding page (D-37), the paths that still open: what the app
 * stores, the app and referees' emails link to, and what those pages load. Every other path goes
 * to the holding page at `/`.
 */
const OPEN_WHILE_HOLDING = {
  exact: ["/privacy", "/terms", "/how-we-verify", "/help", "/api"],
  under: ["/p/", "/endorse/", "/api/", "/assets/", "/.well-known/"],
};

export function openWhileHolding(path: string): boolean {
  const bare = path.length > 1 ? path.replace(/\/+$/, "") : path;
  return (
    OPEN_WHILE_HOLDING.exact.includes(bare) ||
    OPEN_WHILE_HOLDING.under.some(
      (prefix) => path.startsWith(prefix) && path.length > prefix.length,
    )
  );
}

/** Picks the first free slug: `base`, `base-2`, `base-3`… */
export function nextFreeSlug(base: string, taken: ReadonlySet<string>): string {
  if (!taken.has(base)) return base;
  for (let n = 2; ; n++) {
    const candidate = `${base}-${n}`;
    if (!taken.has(candidate)) return candidate;
  }
}
