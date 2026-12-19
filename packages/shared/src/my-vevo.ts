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

/**
 * What a VEVO email's PDF says (VEVO's "Visa Details Check"), as far as staff need it to decide:
 * whose visa, when it was checked, whether it's in effect and whether it lets them work. Never
 * its document or grant number (D-03). Kept with the check only until staff decide.
 */
export interface VevoDetails {
  /** As VEVO writes it: given names, then the family name in capitals. */
  name: string | null;
  /** When the VEVO check was done (its "Valid as at"), e.g. `2026-12-18`. */
  checkedOn: string | null;
  /** "Visa status": `In Effect` while the visa is current. */
  status: string | null;
  /** The visa's expiry date, if it has one, e.g. `2027-03-01`. */
  expiresOn: string | null;
  /** "Period of stay", e.g. `Indefinite`. */
  stay: string | null;
  /** What its work entitlements say. */
  work: "unlimited" | "limited" | "none" | null;
  /** Its visa conditions' numbers, e.g. `8105`. */
  conditions: string[];
}

const MONTHS = [
  "january",
  "february",
  "march",
  "april",
  "may",
  "june",
  "july",
  "august",
  "september",
  "october",
  "november",
  "december",
];

/** A date as VEVO writes it ("15 October 2024", "December 18, 2026", "15/10/2024"), as `2024-10-15`. */
function vevoDate(text: string | null | undefined): string | null {
  if (!text) return null;
  const iso = (year: string, month: number, day: string) =>
    month >= 1 && month <= 12 && Number(day) >= 1 && Number(day) <= 31
      ? `${year}-${String(month).padStart(2, "0")}-${day.padStart(2, "0")}`
      : null;
  const monthOf = (name: string) =>
    MONTHS.findIndex((m) => m.startsWith(name.toLowerCase()) && name.length >= 3) + 1;
  let match = /\b(\d{1,2}) ([A-Za-z]{3,9}),? (\d{4})\b/.exec(text);
  if (match?.[1] && match[2] && match[3]) return iso(match[3], monthOf(match[2]), match[1]);
  match = /\b([A-Za-z]{3,9}) (\d{1,2}),? (\d{4})\b/.exec(text);
  if (match?.[1] && match[2] && match[3]) return iso(match[3], monthOf(match[1]), match[2]);
  match = /\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/.exec(text);
  if (match?.[1] && match[2] && match[3]) return iso(match[3], Number(match[2]), match[1]);
  return null;
}

/** Headings in a VEVO PDF that end the section above them. */
const VEVO_HEADINGS =
  /^(work entitlements|workplace rights|study entitlements|visa conditions|conditions|important information|visa details check)$/i;

/**
 * Reads a VEVO PDF's text, given as lines of cells left to right (a label, then its value): what
 * `pdfTextLines` gets out of it. Null when it isn't a VEVO Visa Details Check.
 */
export function vevoDetailsOf(lines: string[][]): VevoDetails | null {
  const text = lines.map((cells) => cells.join(" ").replace(/\s+/g, " ").trim());
  if (!text.some((line) => /VEVO/.test(line))) return null;
  const label = (cells: string[]) => (cells[0] ?? "").trim().replace(/:$/, "").toLowerCase();
  const row = (test: (label: string) => boolean) => {
    const cells = lines.find((cells) => cells.length > 1 && test(label(cells)));
    return cells?.slice(1).join(" ").replace(/\s+/g, " ").trim() || null;
  };
  /** The lines under a heading, up to the next. */
  const section = (heading: RegExp) => {
    const start = text.findIndex((line) => heading.test(line));
    if (start < 0) return [];
    const rest = text.slice(start + 1);
    const end = rest.findIndex((line) => VEVO_HEADINGS.test(line));
    return rest.slice(0, end < 0 ? 8 : end);
  };

  const given = row((l) => l.startsWith("given name"));
  const family = row((l) => l === "family name");
  const name = [given, family].filter(Boolean).join(" ") || null;
  // The first "valid as at" may wrap before its year (the intro): take the first that reads.
  const checkedOn =
    text
      .filter((line) => /valid as at/i.test(line))
      .map((line) => vevoDate(line.replace(/^.*valid as at:?/i, "")))
      .find(Boolean) ?? null;
  const conditions = section(/^(visa )?conditions$/i)
    .map((line) => /^(\d{4})\b/.exec(line)?.[1])
    .filter((code): code is string => Boolean(code));
  const entitlements = section(/^work entitlements$/i).join(" ");
  const work = /\bunlimited\b/i.test(entitlements)
    ? "unlimited"
    : /\bno work\b|\bnot (?:permitted|entitled|allowed) to work\b|\bmust not work\b|\bno entitlement/i.test(
          entitlements,
        ) || conditions.includes("8101")
      ? "none"
      : entitlements.trim()
        ? "limited"
        : null;
  const details: VevoDetails = {
    name,
    checkedOn,
    status: row((l) => l === "visa status"),
    expiresOn: vevoDate(row((l) => /\bexpiry\b|\bexpires?\b/.test(l))),
    stay: row((l) => l === "period of stay"),
    work,
    conditions,
  };
  return details.name || details.status || details.work ? details : null;
}

/** How long before it's sent a VEVO check may have been done: older, it may be someone's old email. */
export const VEVO_FRESH_DAYS = 7;

export type VevoVerdict = "passed" | "failed" | "look";

/**
 * What a VEVO email shows, as passed, failed or for staff to look at in the PDF (D-08): whose visa
 * it is, whether the check is recent, whether the visa is in effect and whether it lets them work.
 * Without the PDF's details (an email before they were read, or a PDF that couldn't be), only the
 * subject's name is known and the rest is for staff. Hints for staff, who decide.
 */
export function vevoVerdicts(input: {
  details: VevoDetails | null;
  /** The name in the email's subject, if there's no name from the PDF. */
  subjectName: string | null;
  /** The person's profile name. */
  profileName: string;
  /** When the email came, ISO. */
  receivedAt: string | null;
  /** Today, `YYYY-MM-DD`. */
  today: string;
}) {
  const { details, today } = input;
  const name = details?.name ?? input.subjectName;
  const day = 24 * 60 * 60 * 1000;
  const received = (input.receivedAt ?? today).slice(0, 10);
  const checkedDaysBefore = details?.checkedOn
    ? Math.round((Date.parse(received) - Date.parse(details.checkedOn)) / day)
    : null;
  const inEffect = details?.status ? /^in effect$/i.test(details.status) : null;
  const expired = Boolean(details?.expiresOn && details.expiresOn < today);
  return {
    name: {
      verdict: (!name
        ? "look"
        : vevoNameMatches(name, input.profileName)
          ? "passed"
          : "failed") as VevoVerdict,
      name,
    },
    checked:
      checkedDaysBefore === null || !details?.checkedOn
        ? null
        : {
            // A day either side: the check's date is Canberra's, the email's time UTC.
            verdict: (checkedDaysBefore >= -1 && checkedDaysBefore <= VEVO_FRESH_DAYS
              ? "passed"
              : "failed") as VevoVerdict,
            on: details.checkedOn,
          },
    visa: {
      verdict: (inEffect === null
        ? "look"
        : inEffect && !expired
          ? "passed"
          : "failed") as VevoVerdict,
      status: details?.status ?? null,
      expiresOn: details?.expiresOn ?? null,
      expired,
      stay: details?.stay ?? null,
    },
    work: {
      verdict: (details?.work === "unlimited"
        ? "passed"
        : details?.work === "none"
          ? "failed"
          : "look") as VevoVerdict,
      work: details?.work ?? null,
      conditions: details?.conditions ?? [],
    },
  };
}

/**
 * How long a VEVO email that approved itself is kept for staff to double-check (D-78). Not
 * double-checked by then, the email is deleted and the approval stands.
 */
export const VEVO_DOUBLE_CHECK_DAYS = 14;

/**
 * Whether a VEVO email approves itself, without waiting for staff (D-78): its PDF was read and
 * everything in it passed, a check from the last week, their name, a visa in effect and
 * unlimited work. Anything else, limited work included, waits for staff. Staff double-check
 * what approved itself afterwards.
 */
export function vevoApprovesItself(verdicts: ReturnType<typeof vevoVerdicts>): boolean {
  const { name, checked, visa, work } = verdicts;
  return [name, checked, visa, work].every((item) => item?.verdict === "passed");
}
