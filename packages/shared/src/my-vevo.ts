/**
 * My VEVO (D-08): a visa holder sends their work rights to us from Home Affairs' VEVO (the website or
 * the myVEVO app), to an address that is theirs alone, e.g. `vevo-k7x2m9qd4h@salonstaff.com.au`.
 * Staff read the email and decide. These rules say which address is whose, and whether an email
 * really came from Home Affairs.
 */

/**
 * The domains VEVO sends from (or a subdomain of one). Mail from anywhere else is turned away.
 * Seen in the first real VEVO email (2026-12-18, D-08): From `VEVO-noreply@homeaffairs.gov.au`,
 * DMARC passed, the visa's details as a PDF. Home Affairs' older domains (`immi.gov.au`,
 * `border.gov.au`) aren't taken: if VEVO ever sends from another, the refusal's log says which.
 */
export const HOME_AFFAIRS_DOMAINS = ["homeaffairs.gov.au"] as const;

/** Home Affairs' own steps for looking up a visa in VEVO and emailing it, for visa holders. */
export const VEVO_HELP_URL =
  "https://immi.homeaffairs.gov.au/visas/already-have-a-visa/check-visa-details-and-conditions/check-conditions-online/visa-holders";

/** Who adds the `Authentication-Results` we trust: Cloudflare Email Routing, our receiving server. */
export const EMAIL_ROUTING_AUTHSERV_ID = "mx.cloudflare.net";

/** The token in a My VEVO address: lowercase letters and digits that can't be mistaken (see `addressToken`). */
const TOKEN = "[2-9a-hjkmnp-z]{10}";

/** Where a visa holder sends their VEVO email: `vevo-<token>@<domain>`. */
export function myVevoAddress(token: string, domain: string): string {
  return `vevo-${token}@${domain}`;
}

/**
 * The token in an address we received mail at, or null if it isn't a My VEVO address on our
 * domain. Takes `vevo-<token>` (a catch-all routes it) and `vevo+<token>` (subaddressing on a
 * `vevo@` rule), so either way of setting up Email Routing works.
 */
export function myVevoTokenOf(address: string, domain: string): string | null {
  const match = new RegExp(`^vevo[-+](${TOKEN})@(.+)$`).exec(address.trim().toLowerCase());
  if (!match || match[2] !== domain.toLowerCase()) return null;
  return match[1] ?? null;
}

/** One result in an `Authentication-Results` field (RFC 8601): `dkim=pass header.d=example.com`. */
export interface AuthResult {
  method: string;
  result: string;
  /** Its properties, e.g. `header.d` → `example.com`. */
  props: Record<string, string>;
}

/**
 * Reads an `Authentication-Results` field's value. Null when it can't be read. Comments in
 * parentheses are dropped (they may hold anything, a `;` included).
 */
export function parseAuthenticationResults(
  value: string,
): { authservId: string; results: AuthResult[] } | null {
  let text = value.replace(/\r?\n[ \t]+/g, " ");
  // Comments can nest: drop the innermost until none are left.
  for (let i = 0; i < 10 && /\([^()]*\)/.test(text); i++) text = text.replace(/\([^()]*\)/g, " ");
  const [head, ...rest] = text.split(";");
  const authservId = head?.trim().split(/\s+/)[0]?.toLowerCase();
  if (!authservId) return null;
  const results: AuthResult[] = [];
  for (const part of rest) {
    const words = part.trim().split(/\s+/).filter(Boolean);
    const [first, ...others] = words;
    const pair = first ? /^([a-z0-9_-]+)=([a-z0-9_-]+)$/i.exec(first) : null;
    if (!pair) continue;
    const props: Record<string, string> = {};
    for (const word of others) {
      const prop = /^([a-z0-9_-]+\.[a-z0-9_.-]+)=(.+)$/i.exec(word);
      if (prop?.[1] && prop[2]) props[prop[1].toLowerCase()] = prop[2].replace(/^"|"$/g, "");
    }
    results.push({
      method: (pair[1] as string).toLowerCase(),
      result: (pair[2] as string).toLowerCase(),
      props,
    });
  }
  return { authservId, results };
}

/** The Home Affairs domain a domain belongs to (itself or a subdomain of it), or null. */
export function homeAffairsDomainOf(domain: string | null | undefined): string | null {
  const name = domain?.trim().toLowerCase().replace(/\.$/, "");
  if (!name) return null;
  return HOME_AFFAIRS_DOMAINS.find((root) => name === root || name.endsWith(`.${root}`)) ?? null;
}

export type HomeAffairsEmailVerdict =
  | { genuine: true; via: "dmarc" | "dkim" }
  | { genuine: false; reason: "no_results" | "not_home_affairs" | "not_authenticated" };

/**
 * Whether an email really came from Home Affairs: what our receiving server (Cloudflare Email
 * Routing) found when it checked the sender. Give it the message's FIRST `Authentication-Results`
 * field, the one Cloudflare adds on top; any below it came with the message and prove nothing.
 *
 * Genuine when the From address is on a Home Affairs domain and either DMARC passed for that
 * domain, or a DKIM signature by the same Home Affairs domain passed. SPF alone is never enough:
 * it vouches for the envelope's sender, not for the From address a person reads.
 */
export function homeAffairsEmail(input: {
  authenticationResults: string | null | undefined;
  /** The From header's address. */
  from: string | null | undefined;
}): HomeAffairsEmailVerdict {
  const fromDomain = input.from?.trim().toLowerCase().split("@").pop();
  const root = homeAffairsDomainOf(fromDomain);
  if (!root || !fromDomain) return { genuine: false, reason: "not_home_affairs" };
  const parsed = input.authenticationResults
    ? parseAuthenticationResults(input.authenticationResults)
    : null;
  if (!parsed || parsed.authservId !== EMAIL_ROUTING_AUTHSERV_ID) {
    return { genuine: false, reason: "no_results" };
  }
  const dmarc = parsed.results.find(
    (r) =>
      r.method === "dmarc" &&
      r.result === "pass" &&
      // When it says which domain it checked, it must be the From address's.
      (!r.props["header.from"] || r.props["header.from"].toLowerCase() === fromDomain),
  );
  if (dmarc) return { genuine: true, via: "dmarc" };
  const dkim = parsed.results.find(
    (r) =>
      r.method === "dkim" &&
      r.result === "pass" &&
      homeAffairsDomainOf(r.props["header.d"]) === root,
  );
  if (dkim) return { genuine: true, via: "dkim" };
  return { genuine: false, reason: "not_authenticated" };
}

/**
 * The visa holder's name in a VEVO email's subject, as VEVO writes it (family name in capitals):
 * "VEVO Visa Details Check for Alex Jordan TAYLOR as of Friday December 18, 2026 17:39:07
 * (AEDT) …". Null when the subject isn't VEVO's.
 */
export function vevoNameOf(subject: string | null | undefined): string | null {
  const match = /^\s*VEVO Visa Details Check for (.+?) as of /i.exec(subject ?? "");
  return match?.[1]?.replace(/\s+/g, " ").trim() || null;
}

/** A name's words for comparing: lowercase, without accents or apostrophes, split at spaces and hyphens. */
function nameWords(name: string): string[] {
  return name
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/['’.]/g, "")
    .split(/[\s-]+/)
    .filter(Boolean);
}

/**
 * Whether the name in a VEVO email is the person's: whether a friend's (or anyone else's) genuine
 * VEVO email was sent to their address. It matches when every word of one name is in the other,
 * in any order, and the shorter has at least two (a given and a family name): so a middle name
 * left out on either side still matches. A hint for staff, who decide; never a decision (D-08).
 */
export function vevoNameMatches(vevoName: string, profileName: string): boolean {
  const vevo = nameWords(vevoName);
  const profile = nameWords(profileName);
  const [shorter, longer] = vevo.length <= profile.length ? [vevo, profile] : [profile, vevo];
  return shorter.length >= 2 && shorter.every((word) => longer.includes(word));
}
