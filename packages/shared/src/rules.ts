/**
 * The rules that decide things, as pure functions with table tests. Change a rule here and
 * nowhere else: the API, web app and admin portal all call these.
 */
import {
  APPLICATION_STATUSES,
  type ApplicationStatus,
  type AuState,
  AWAITING_DECISION_STATUSES,
  CAPITAL_CITIES,
  CHECK_REJECT_REASONS,
  type CheckRejectReason,
  CLAIM_REJECT_REASONS,
  type ClaimRejectReason,
  CONTACT_LIMITS,
  type ContactBy,
  type JobRole,
  NEW_JOB_ALERTS,
  NOTIFIED_APPLICATION_STATUSES,
  PROGRESSED_STATUSES,
  type ProfileVisibility,
  type ReviewedCheckKind,
  type SalonApplicationStatus,
  type VerificationStatus,
} from "./constants";
import { normaliseAuLandline, normaliseAuMobile } from "./schemas";

// ---------- ABN ----------

const ABN_WEIGHTS = [10, 1, 3, 5, 7, 9, 11, 13, 15, 17, 19];

/** Australian Business Number checksum (ATO algorithm). Catches typos and made-up numbers. */
export function isValidAbn(abn: string): boolean {
  const digits = abn.replace(/\s+/g, "");
  if (!/^\d{11}$/.test(digits)) return false;
  const nums = digits.split("").map(Number);
  nums[0] = (nums[0] ?? 0) - 1;
  return nums.reduce((acc, n, i) => acc + n * (ABN_WEIGHTS[i] ?? 0), 0) % 89 === 0;
}

export function formatAbn(abn: string | null | undefined): string {
  if (!abn) return "—";
  const d = abn.replace(/\s+/g, "");
  return `${d.slice(0, 2)} ${d.slice(2, 5)} ${d.slice(5, 8)} ${d.slice(8)}`;
}

// ---------- Listing entitlements ----------

export interface EntitlementInput {
  /** The salon's. */
  status: "active" | "suspended" | "removed";
  /** A free period staff gave the salon's business (D-76). */
  freeUntil: Date | null;
  /** Its business's listings left (D-76). */
  listingCredits: number;
}

export type Entitlement =
  | { ok: true; via: "free" | "free_period" | "credit" }
  | { ok: false; reason: "suspended" | "needs_listing" };

/**
 * How a salon may publish a job right now (D-32): free while `freeListings` is on, then a free period
 * staff gave it, then a listing credit.
 */
export function entitlementOf(
  salon: EntitlementInput,
  freeListings: boolean,
  now = new Date(),
): Entitlement {
  if (salon.status !== "active") return { ok: false, reason: "suspended" };
  if (freeListings) return { ok: true, via: "free" };
  if (salon.freeUntil && salon.freeUntil > now) return { ok: true, via: "free_period" };
  if (salon.listingCredits > 0) return { ok: true, via: "credit" };
  return { ok: false, reason: "needs_listing" };
}

/** Owners can always pay with the business's card; a manager only with Can pay (D-76). */
export const mayPay = (member: { role: "owner" | "manager"; canPay: boolean }) =>
  member.role === "owner" || member.canPay;

/**
 * What publishing a job comes to for this person (D-76): `publish` (free, or a listing the business
 * has), `pay` (Pay and publish), `ask` (Ask an owner to pay), or `blocked` (the salon is suspended).
 */
export function payPathOf(
  entitlement: Entitlement,
  member: { role: "owner" | "manager"; canPay: boolean },
): "publish" | "pay" | "ask" | "blocked" {
  if (entitlement.ok) return "publish";
  if (entitlement.reason === "suspended") return "blocked";
  return mayPay(member) ? "pay" : "ask";
}

// ---------- Mobiles ----------

/**
 * Line types (Twilio Lookup's `line_type_intelligence.type`) a sign-in code may not go to (D-41):
 * landlines, VoIP and online numbers, and the rest that aren't someone's own mobile.
 */
const NOT_A_MOBILE = new Set([
  "landline",
  "fixedVoip",
  "nonFixedVoip",
  "tollFree",
  "premium",
  "sharedCost",
  "uan",
  "voicemail",
  "pager",
]);

/**
 * Whether a number of this line type may have a code. Unknown (null, or a type Twilio adds later)
 * is let through: the number already had to look like an Australian or NZ mobile.
 */
export const lineTypeAllowed = (type: string | null | undefined) =>
  !type || !NOT_A_MOBILE.has(type);

// ---------- Verification ----------

/** 0 = not verified, 1 = ID verified, 2 = work-ready (ID + right to work). */
export function verificationLevel(
  identity: VerificationStatus,
  rightToWork: VerificationStatus,
): 0 | 1 | 2 {
  if (identity !== "verified") return 0;
  return rightToWork === "verified" ? 2 : 1;
}

/**
 * What each passed check adds to a job seeker's verification score (D-41), out of 100. Only checks
 * passed count, never anything about who someone is (D-08).
 */
export const VERIFICATION_SCORE_WEIGHTS = {
  mobile: 20,
  email: 15,
  identity: 30,
  rightToWork: 25,
  qualification: 10,
} as const;

export type VerificationScorePart = keyof typeof VERIFICATION_SCORE_WEIGHTS;

/** "Mobile 20, email 15, ID 30, right to work 25, a qualification 10": what the score counts. */
export const VERIFICATION_SCORE_PARTS = (() => {
  const w = VERIFICATION_SCORE_WEIGHTS;
  return `Mobile ${w.mobile}, email ${w.email}, ID ${w.identity}, right to work ${w.rightToWork}, a qualification ${w.qualification}`;
})();

export type VerificationScoreInput = {
  mobile: boolean;
  email: boolean;
  identity: VerificationStatus;
  rightToWork: VerificationStatus;
  qualification: VerificationStatus;
};

/** What each part of the score is called where it's listed. */
export const VERIFICATION_SCORE_LABELS: Record<VerificationScorePart, string> = {
  mobile: "Mobile",
  email: "Email",
  identity: "ID",
  rightToWork: "Right to work",
  qualification: "Qualification",
};

/**
 * The score's parts in order, each with its points and whether it's passed: the list the job seeker
 * and salons see under the score (D-52).
 */
export function verificationScoreParts(input: VerificationScoreInput): {
  part: VerificationScorePart;
  label: string;
  points: number;
  passed: boolean;
}[] {
  const passed: Record<VerificationScorePart, boolean> = {
    mobile: input.mobile,
    email: input.email,
    identity: input.identity === "verified",
    rightToWork: input.rightToWork === "verified",
    qualification: input.qualification === "verified",
  };
  return (Object.keys(VERIFICATION_SCORE_WEIGHTS) as VerificationScorePart[]).map((part) => ({
    part,
    label: VERIFICATION_SCORE_LABELS[part],
    points: VERIFICATION_SCORE_WEIGHTS[part],
    passed: passed[part],
  }));
}

/**
 * How thoroughly a job seeker is checked, 0 to 100: a verified mobile and email, their ID, their
 * right to work and a qualification. Separate from `verificationLevel` (the badge) and
 * `profileStrength` (how complete the profile is).
 */
export function verificationScore(input: VerificationScoreInput): number {
  return verificationScoreParts(input).reduce((sum, p) => sum + (p.passed ? p.points : 0), 0);
}

const nameKey = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z]/g, "");

/**
 * Whether the name on an ID matches the profile: same last name, and first names where one
 * starts with the other ("Sam" / "Samantha"). Ignores case, accents and punctuation.
 */
export function nameMatches(
  profile: { firstName: string; lastName: string },
  id: { firstName?: string | null; lastName?: string | null },
): boolean {
  if (!id.firstName || !id.lastName) return false;
  const [pf, pl, idf, idl] = [profile.firstName, profile.lastName, id.firstName, id.lastName].map(
    nameKey,
  );
  if (!pf || !pl || !idf || !idl) return false;
  return pl === idl && (idf.startsWith(pf) || pf.startsWith(idf));
}

/**
 * Whether a profile name change means the ID check has to be done again (D-16): the first or last
 * name is different, ignoring case, accents and punctuation ("jess o'brien" → "Jess OBrien" isn't).
 */
export function nameChangeExpiresIdentity(
  before: { firstName: string; lastName: string },
  after: { firstName: string; lastName: string },
): boolean {
  return (
    nameKey(before.firstName) !== nameKey(after.firstName) ||
    nameKey(before.lastName) !== nameKey(after.lastName)
  );
}

// ---------- Kinds of account (D-61) ----------

/**
 * Every account is one kind, fixed when it's made (D-61): a job seeker's, or a salon's (owners and
 * managers). Someone who is both has two accounts, which may share an email and a mobile.
 */
export const ACCOUNT_KINDS = ["seeker", "salon"] as const;
export type AccountKind = (typeof ACCOUNT_KINDS)[number];

export type SignInMethod = "mobile" | "email" | "google" | "apple";

/**
 * The kind of account a way of signing in reaches (D-61): a code to a mobile is a job seeker's
 * account; an email code, Google or Apple a salon's. A first sign-in makes an account of that kind.
 */
export function kindOfSignIn(method: SignInMethod): AccountKind {
  return method === "mobile" ? "seeker" : "salon";
}

/**
 * Whether an account may sign in (or connect) this way (D-61): only the way its kind uses. The one
 * exception is "Lost your number?" (`recovering`), where a job seeker signs in by a code to their
 * email and then has to verify a mobile before anything else.
 */
export function signInAllowed(input: {
  method: SignInMethod;
  kind: AccountKind;
  /** "Lost your number?": an email code for a job seeker's account. */
  recovering?: boolean;
}): boolean {
  if (kindOfSignIn(input.method) === input.kind) return true;
  return input.recovering === true && input.method === "email" && input.kind === "seeker";
}

/** What a job seeker refused another way (connecting Google or Apple) is told (D-61). */
export const MOBILE_ONLY_MESSAGE =
  "Job seekers sign in with a code to their mobile. Google, Apple and email codes are for salon accounts.";

// ---------- Applying ----------

export type ApplyBlocker =
  "login" | "salon_account" | "applied" | "salon_blocked" | "profile" | "mobile" | "qualification";

export interface EligibilityInput {
  signedIn: boolean;
  /** Signed in with a salon's account, which never applies (D-61). */
  salonAccount: boolean;
  hasProfile: boolean;
  /** A verified Australian or New Zealand mobile on the account (D-08). */
  hasMobile: boolean;
  qualification: VerificationStatus;
  alreadyApplied: boolean;
  /** The salon blocked them (D-81). */
  blockedBySalon: boolean;
  requireQualification: boolean;
}

const BLOCKER_REASONS: Record<ApplyBlocker, string> = {
  login: "Sign in to apply",
  salon_account: "Job seekers apply with their own account",
  applied: "You've already applied",
  salon_blocked: "This salon isn't taking applications from you",
  profile: "Complete your profile first",
  mobile: "Add your mobile number before applying",
  qualification: "This salon requires a verified qualification",
};

/**
 * Whether someone may apply for a job, and if not, why (in the order they'd fix it). At launch a
 * verified Australian or NZ mobile is enough, with the apply form's work-rights tick box (D-08): the
 * ID check is optional and earns a badge.
 */
export function eligibilityOf(
  input: EligibilityInput,
): { canApply: true } | { canApply: false; blocker: ApplyBlocker; reason: string } {
  const no = (blocker: ApplyBlocker) => ({
    canApply: false as const,
    blocker,
    reason: BLOCKER_REASONS[blocker],
  });
  if (!input.signedIn) return no("login");
  if (input.salonAccount) return no("salon_account");
  if (input.alreadyApplied) return no("applied");
  if (input.blockedBySalon) return no("salon_blocked");
  if (!input.hasProfile) return no("profile");
  if (!input.hasMobile) return no("mobile");
  if (input.requireQualification && input.qualification !== "verified") return no("qualification");
  return { canApply: true };
}

// ---------- Job seeker profiles (D-13) ----------

export interface SalonAccessInput {
  visibility: ProfileVisibility;
  /** They applied to one of this salon's jobs. */
  applied: boolean;
  /** They hid their profile from this salon. */
  hiddenFromSalon: boolean;
  /** They blocked this salon (D-28): hidden, and no messages or number, even after applying. */
  blockedSalon: boolean;
  /** The salon blocked them (D-81): it doesn't write to or call them until it unblocks them. */
  blockedBySalon: boolean;
  contactBy: ContactBy;
  /** The account has a verified mobile to show. */
  hasMobile: boolean;
  /**
   * We've checked that whoever runs the salon really does (`checkedAt`, D-62). Until then it
   * reaches only the people who applied to it, and only in its conversations with them: anyone can
   * make a salon, so no profile opens to an unproven one and no number is shown to it.
   */
  salonChecked: boolean;
}

export interface SalonAccess {
  view: boolean;
  /** Can write to them in their conversation with the salon (D-19). */
  message: boolean;
  /** Can reveal their mobile. */
  phone: boolean;
  /**
   * They share their number, but the salon isn't checked yet (D-62): it shows once we've
   * checked the salon.
   */
  phoneAfterCheck: boolean;
  /**
   * They haven't applied here and the salon isn't checked yet: our check is the way in. Said
   * whatever their profile's settings, so it tells an unchecked salon nothing about them.
   */
  needsCheck: boolean;
  /** The salon blocked them (D-81): it can unblock them. */
  blocked: boolean;
}

/**
 * What a salon's team may do with a job seeker's profile. Applying always lets the salon in, and
 * write to them; otherwise the salon must be checked (D-62), a hidden profile, or one hidden from
 * this salon, stays shut, and messages need "Messages" in how they take contact. Their number
 * shows only to a checked salon. A salon they blocked (D-28) sees only what they applied with: no
 * messages, no number. Nor for someone the salon blocked (D-81), whose profile it still sees.
 */
export function salonAccessTo(input: SalonAccessInput): SalonAccess {
  const needsCheck = !input.applied && !input.salonChecked;
  const hidden = input.hiddenFromSalon || input.blockedSalon;
  const view = input.applied || (!needsCheck && input.visibility !== "hidden" && !hidden);
  const contact = view && !input.blockedSalon && !input.blockedBySalon;
  const sharesNumber = contact && input.contactBy !== "email" && input.hasMobile;
  return {
    view,
    message: contact && (input.applied || input.contactBy !== "phone"),
    phone: sharesNumber && input.salonChecked,
    phoneAfterCheck: sharesNumber && !input.salonChecked,
    needsCheck,
    blocked: input.blockedBySalon,
  };
}

/**
 * An application still in play, for the job seeker's Profile tab (D-50). Shortlisted or at
 * interview: yes, even once the ad closes. Waiting on the salon: only while the job is live, so
 * an ad that closed without an answer stops counting. Decided or withdrawn: no.
 */
export function applicationIsActive(input: {
  status: ApplicationStatus;
  jobLive: boolean;
}): boolean {
  const status = input.status as SalonApplicationStatus;
  if (PROGRESSED_STATUSES.includes(status)) return true;
  return AWAITING_DECISION_STATUSES.includes(status) && input.jobLive;
}

/**
 * A conversation waiting on the job seeker's reply (D-50): the salon wrote last, and they can
 * still write back (the salon is active and they haven't blocked it). A number look isn't
 * something to answer, so `lastTextFrom` is who sent the newest text message.
 */
export function awaitingReply(input: {
  lastTextFrom: "salon" | "seeker" | null;
  salonActive: boolean;
  blocked: boolean;
  /** The salon closed the conversation (D-51): nothing to answer. */
  closed?: boolean;
}): boolean {
  return input.lastTextFrom === "salon" && input.salonActive && !input.blocked && !input.closed;
}

/** A share link works only while the profile is public. */
export const shareLinkWorks = (visibility: ProfileVisibility) => visibility === "public";

/**
 * Link previews, crawlers and scripts: they open a posted link without anyone looking. Matched in
 * the browser's User-Agent.
 */
const NOT_A_PERSON =
  /bot\b|bot\/|crawl|spider|slurp|preview|facebookexternalhit|facebookcatalog|meta-external|whatsapp|telegram|discord|slack|skype|embedly|vkshare|pinterest|redditbot|applebot|google-|googleother|bingpreview|headless|lighthouse|curl\/|wget|python|go-http|okhttp|axios|node-fetch|undici|postman|insomnia|httpclient/i;

/**
 * Who opened a share link, for counting different visitors (D-49), or null when it doesn't count:
 * the job seeker themselves, a link preview or crawler, or a request with no IP address or
 * browser. Signed in, it's the account, so one person on two devices counts once. The caller
 * hashes the answer with a secret before storing it.
 */
export function shareLinkVisitor(input: {
  seekerId: string;
  viewerId: string | null;
  ip: string | null | undefined;
  userAgent: string | null | undefined;
}): string | null {
  if (input.viewerId === input.seekerId) return null;
  const agent = input.userAgent?.trim();
  if (!agent || NOT_A_PERSON.test(agent)) return null;
  if (input.viewerId) return `user:${input.viewerId}`;
  const ip = input.ip?.trim();
  return ip ? `ip:${ip}|${agent}` : null;
}

/** "Jess", "Taylor" → "Jess T.": the name on a share page. */
export function publicName(firstName: string, lastName: string): string {
  const initial = lastName.trim().charAt(0).toUpperCase();
  return initial ? `${firstName.trim()} ${initial}.` : firstName.trim();
}

export type ContactLimit = "salon_messages" | "salon_reveals" | "same_person";

/**
 * Whether a salon has used up today's contact (D-13, D-19).
 * - Number looks: `salonToday` counts the salon's looks in the last 24 hours.
 * - Messages are limited only while it's cold: the person hasn't applied to the salon or replied.
 *   `salonColdToday` counts the people the salon wrote to cold in the last 24 hours; `personToday`
 *   its messages to this person.
 */
export function contactLimitReached(
  input:
    | { kind: "phone"; salonToday: number; senderToday?: number }
    | {
        kind: "message";
        cold: boolean;
        salonColdToday: number;
        personToday: number;
        senderColdToday?: number;
      },
): ContactLimit | null {
  // `sender…` counts the same thing for the person doing it, across every salon they're on:
  // making more salons doesn't make more allowance.
  if (input.kind === "phone") {
    const most = Math.max(input.salonToday, input.senderToday ?? 0);
    return most >= CONTACT_LIMITS.phoneRevealsPerDay ? "salon_reveals" : null;
  }
  if (!input.cold) return null;
  if (input.personToday >= CONTACT_LIMITS.messagesPerPersonPerDay) return "same_person";
  if (Math.max(input.salonColdToday, input.senderColdToday ?? 0) >= CONTACT_LIMITS.messagesPerDay)
    return "salon_messages";
  return null;
}

// ---------- How complete and current a profile is (D-24) ----------

/**
 * The parts of a profile that make it strong, and what each is worth (they add up to 100), most
 * valuable first (D-53). What someone has done and wants (experience, specialties, qualifications,
 * availability, pay, an endorsement) counts for more than how the profile looks: photos alone
 * never get past "Getting there". Checks aren't here: they're the verification score (D-41, D-52).
 */
export const PROFILE_PARTS = [
  { part: "basics", label: "Your basics", points: 10 },
  { part: "experience", label: "Your experience", points: 15 },
  { part: "skills", label: "Your specialties", points: 10 },
  { part: "availability", label: "When you can work", points: 10 },
  { part: "pay", label: "Your pay", points: 10 },
  { part: "qualifications", label: "A qualification", points: 10 },
  { part: "endorsement", label: "An endorsement", points: 10 },
  { part: "about", label: "A headline and a few words about you", points: 10 },
  { part: "portfolio", label: "At least 3 portfolio photos", points: 10 },
  { part: "photo", label: "A profile photo", points: 5 },
] as const;
export type ProfilePart = (typeof PROFILE_PARTS)[number]["part"];

export interface ProfileStrengthInput {
  photoUrl: string | null;
  headline: string | null;
  about: string | null;
  specialties: readonly string[];
  availableDays: readonly string[];
  employmentTypes: readonly string[];
  payMin: number | null;
  portfolio: number;
  experience: number;
  /** Qualifications on the profile (its education entries), checked or not. */
  qualifications: number;
  endorsements: number;
}

/**
 * How complete a profile is, out of 100, and what's still missing, most valuable first (so the
 * first is the one to suggest next). Having a profile at all means the basics are done.
 */
export function profileStrength(p: ProfileStrengthInput): {
  score: number;
  missing: { part: ProfilePart; label: string; points: number }[];
} {
  const done: Record<ProfilePart, boolean> = {
    basics: true,
    experience: p.experience > 0,
    skills: p.specialties.length > 0,
    availability: p.availableDays.length > 0 || p.employmentTypes.length > 0,
    pay: p.payMin !== null,
    qualifications: p.qualifications > 0,
    endorsement: p.endorsements > 0,
    about: Boolean(p.headline?.trim() && p.about?.trim()),
    portfolio: p.portfolio >= 3,
    photo: Boolean(p.photoUrl),
  };
  return {
    score: PROFILE_PARTS.reduce((sum, x) => sum + (done[x.part] ? x.points : 0), 0),
    missing: PROFILE_PARTS.filter((x) => !done[x.part]).map((x) => ({ ...x })),
  };
}

/**
 * How strong a profile is, in a word rather than a number (D-24): the lowest level whose `from` the
 * score reaches, so "Strong" starts where the app stops nudging them to finish (70) and "All-star"
 * is a complete profile. `tone` is the colour the app shows it in, from red to green.
 */
export const STRENGTH_LEVELS = [
  { from: 100, word: "All-star", tone: "great" },
  { from: 70, word: "Strong", tone: "good" },
  { from: 50, word: "Good", tone: "fair" },
  { from: 30, word: "Getting there", tone: "low" },
  { from: 0, word: "Just started", tone: "low" },
] as const;

export type StrengthLevel = (typeof STRENGTH_LEVELS)[number];

export function strengthLevel(score: number): StrengthLevel {
  return STRENGTH_LEVELS.find((level) => score >= level.from) ?? STRENGTH_LEVELS[4];
}

/**
 * Parts a profile needn't have for AI to write its headline and about (D-26): the headline and
 * about themselves, the photos (it writes from words, and never sees them), a referee (they wait on
 * someone else) and qualifications (an apprentice may have none yet).
 */
const NOT_NEEDED_FOR_ABOUT_DRAFT: readonly ProfilePart[] = [
  "about",
  "photo",
  "portfolio",
  "endorsement",
  "qualifications",
];

/**
 * Whether AI may write a job seeker's headline and about (D-26): only once they've filled in
 * their work (specialties, experience, availability and pay), so it has something to write from. `missing` is
 * what's left, most valuable first. Writing them by hand is always open.
 */
export function aboutDraftReadiness(p: ProfileStrengthInput): {
  ready: boolean;
  missing: { part: ProfilePart; label: string; points: number }[];
} {
  const missing = profileStrength(p).missing.filter(
    (m) => !NOT_NEEDED_FOR_ABOUT_DRAFT.includes(m.part),
  );
  return { ready: missing.length === 0, missing };
}

/** Days without a change before the app asks whether a profile is still current. */
export const PROFILE_STALE_DAYS = 90;

/** Whether to ask "Still looking? Check your profile is up to date". */
export function profileIsStale(updatedAt: Date | string, now = new Date()): boolean {
  const then = typeof updatedAt === "string" ? new Date(updatedAt) : updatedAt;
  return now.getTime() - then.getTime() > PROFILE_STALE_DAYS * 24 * 60 * 60 * 1000;
}

// ---------- A salon's ABN ----------

const ABN_NAME_NOISE = new Set([
  "the",
  "and",
  "pty",
  "ltd",
  "limited",
  "trustee",
  "for",
  "trust",
  "as",
  "atf",
  "co",
]);

const abnNameWords = (name: string) =>
  name
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .split(" ")
    .filter((word) => word && !ABN_NAME_NOISE.has(word));

/**
 * Whether a salon's name is one the Australian Business Register has for its ABN (the entity
 * or one of its business names). ABNs are public, so an active ABN alone says nothing about who
 * typed it: a salon is shown as verified only when its name is the ABN's, or staff say so.
 * The salon's name may be shorter than the registered one ("Fade Room" for "The Fade Room Fitzroy
 * Pty Ltd") but not add to it; a name of one short word doesn't count.
 */
export function abnNameMatches(salonName: string, registeredNames: readonly string[]): boolean {
  const mine = abnNameWords(salonName);
  if (mine.join("").length < 4) return false;
  return registeredNames.some((registered) => {
    const theirs = abnNameWords(registered);
    if (theirs.join("").length < 4) return false;
    // One way only: every word of the salon's name is in the registered one. The other way
    // round would let a registered "Hair Studio" vouch for "Someone Famous Hair Studio".
    return mine.every((word) => theirs.includes(word));
  });
}

/**
 * The ABN status a salon gets from a register lookup (`register`). An active ABN counts as
 * verified only when the salon's name is one of the ABN's, or the person already owns a verified
 * salon with that ABN (another location). Otherwise it waits for staff.
 */
export function salonAbnStatus(input: {
  register: VerificationStatus;
  salonName: string;
  registeredNames: readonly string[];
  ownsVerifiedSalonWithAbn: boolean;
}): VerificationStatus {
  if (input.register !== "verified") return input.register;
  if (input.ownsVerifiedSalonWithAbn) return "verified";
  return abnNameMatches(input.salonName, input.registeredNames) ? "verified" : "pending";
}

// ---------- Claims ----------

/** Second-level labels under a country code, kept whole in a masked email: `.com.au`, `.co.nz`. */
const SECOND_LEVEL = new Set(["com", "net", "org", "edu", "gov", "asn", "id", "co"]);

/**
 * "esther@toniandguy.com.au" → "e•••@t•••.com.au", for showing where a claim code goes (D-36).
 * Only the first letter of the name and of the domain, and always three dots, so it hints to the
 * owner without giving away the address or its length; the domain is often the salon's website.
 */
export function maskEmail(email: string): string {
  const at = email.lastIndexOf("@");
  const user = email.slice(0, at);
  const labels = email
    .slice(at + 1)
    .toLowerCase()
    .split(".");
  const keep =
    labels.length > 2 && labels.at(-1)?.length === 2 && SECOND_LEVEL.has(labels.at(-2) ?? "")
      ? 2
      : Math.min(1, labels.length - 1);
  const name = labels.slice(0, labels.length - keep).join(".");
  const suffix = keep > 0 ? `.${labels.slice(-keep).join(".")}` : "";
  return `${user.slice(0, 1)}•••@${name.slice(0, 1)}•••${suffix}`;
}

/**
 * Whether the email a claimant typed is the listing's own (D-36): the listing's address is only
 * ever shown masked, so typing it in full shows they know it. Case and spaces around it don't count.
 */
export function sameEmail(typed: string | null | undefined, listing: string): boolean {
  return (typed ?? "").trim().toLowerCase() === listing.trim().toLowerCase();
}

/**
 * Whether the number a claimant typed is the listing's own (D-36), compared as we'd dial them, so
 * "0412 345 678" and "+61412345678" match. A landline needs its area code.
 */
export function samePhone(typed: string | null | undefined, listing: string): boolean {
  const number = callableNumber(typed);
  return number !== null && number === callableNumber(listing);
}

/** "+61412345678" → "04•• ••• 678", for showing where a claim code went. */
export function maskPhone(phone: string): string {
  const digits = phone.replace(/\D/g, "").replace(/^61/, "0");
  return `${digits.slice(0, 2)}•• ••• ${digits.slice(-3)}`;
}

export type ClaimMethod = "email" | "phone" | "call" | "review";

/**
 * How a claim can be proven (D-04, D-22). ABNs are public, so a matching ABN is necessary but not
 * enough: the claimant also types a code sent to the listing's own business email (which also
 * carries a link), texted to its own mobile, or read out in a phone call to its own landline, or
 * staff check it. Only details already on the listing count: never an address or number the
 * claimant gives.
 */
export function claimMethods(listing: {
  email: string | null;
  phone: string | null;
}): ClaimMethod[] {
  const methods: ClaimMethod[] = [];
  if (listing.email) methods.push("email");
  if (listing.phone && normaliseAuMobile(listing.phone)) methods.push("phone");
  if (callableNumber(listing.phone)) methods.push("call");
  methods.push("review");
  return methods;
}

/**
 * The number a claim code call goes to: the listing's landline or its mobile (a mobile can take a
 * text or a call, D-22). E.164, or null for a routed 13/1300/1800 number or anything else.
 */
export function callableNumber(phone: string | null | undefined): string | null {
  if (!phone) return null;
  return normaliseAuLandline(phone) ?? normaliseAuMobile(phone);
}

/** Calls that read out a claim code are made only in these hours, the salon's own time. */
export const CLAIM_CALL_HOURS = { from: 8, until: 20 } as const;

const STATE_TIME_ZONES: Record<AuState, string> = {
  NSW: "Australia/Sydney",
  ACT: "Australia/Sydney",
  VIC: "Australia/Melbourne",
  TAS: "Australia/Hobart",
  QLD: "Australia/Brisbane",
  SA: "Australia/Adelaide",
  NT: "Australia/Darwin",
  WA: "Australia/Perth",
};

/** The hour (0–23) it is in a state's capital at `now`. */
export function hourIn(state: AuState, now: Date): number {
  const hour = new Intl.DateTimeFormat("en-AU", {
    timeZone: STATE_TIME_ZONES[state],
    hour: "numeric",
    hourCycle: "h23",
  }).format(now);
  return Number(hour) % 24;
}

/** The day it is in a state's capital at `at`, as Australians write it: "13 Dec 2026". */
export function dayIn(state: AuState, at: Date): string {
  return new Intl.DateTimeFormat("en-AU", {
    timeZone: STATE_TIME_ZONES[state],
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(at);
}

/** Whether a salon in `state` may be phoned with a claim code at `now` (8am to 8pm there). */
export function withinCallingHours(state: AuState, now: Date): boolean {
  const hour = hourIn(state, now);
  return hour >= CLAIM_CALL_HOURS.from && hour < CLAIM_CALL_HOURS.until;
}

/** A code to be read out: "1 2 3, 4 5 6", so it's spoken digit by digit with a pause. */
export const spokenCode = (code: string) =>
  `${code.slice(0, 3).split("").join(" ")}, ${code.slice(3).split("").join(" ")}`;

/** Wrong codes a claim takes before it stops taking them (the claimant starts again). */
export const CLAIM_CODE_ATTEMPTS = 5;

/**
 * Days a salon's owners have to answer a claim on it (D-62) before staff decide it instead.
 */
export const CLAIM_OWNER_DAYS = 7;

// ---------- Finding a salon that's already listed (D-22) ----------

/** Words too common in salon names to tell two apart. */
const COMMON_NAME_WORDS = new Set([
  "the",
  "and",
  "a",
  "of",
  "by",
  "on",
  "at",
  "co",
  "salon",
  "salons",
  "hair",
  "hairdressing",
  "hairdresser",
  "hairdressers",
  "beauty",
  "studio",
  "studios",
  "bar",
  "barber",
  "barbers",
  "barbershop",
  "spa",
  "lounge",
  "house",
  "room",
  "boutique",
  "nails",
  "nail",
  "lash",
  "lashes",
  "brow",
  "brows",
  "skin",
  "clinic",
  "design",
  "designs",
  "pty",
  "ltd",
]);

/** A salon name's words, lowercased, without accents, punctuation or "&". */
export function nameWords(name: string): string[] {
  return name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/['’]/g, "")
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

/** The words that tell a salon's name apart (the common ones dropped, unless that's all it has). */
export function distinctiveWords(name: string): string[] {
  const words = nameWords(name);
  const distinctive = words.filter((w) => !COMMON_NAME_WORDS.has(w) && w.length > 1);
  return distinctive.length > 0 ? distinctive : words;
}

/**
 * How alike a name someone typed is to a listing's, from 0 to 1: 1 for the same words, then the
 * share of distinctive words they have in common (a word that starts the other counts, so "Bella"
 * finds "Bellas"). Below `NAME_MATCH_MIN` it isn't offered as a match.
 */
export function nameMatchScore(typed: string, listed: string): number {
  const a = nameWords(typed).join(" ");
  const b = nameWords(listed).join(" ");
  if (!a || !b) return 0;
  if (a === b) return 1;
  const typedWords = distinctiveWords(typed);
  const listedWords = distinctiveWords(listed);
  const alike = (x: string, y: string) =>
    x === y || (Math.min(x.length, y.length) >= 4 && (x.startsWith(y) || y.startsWith(x)));
  const shared = typedWords.filter((w) => listedWords.some((l) => alike(w, l))).length;
  if (shared === 0) return 0;
  // Shared over the longer list: "Bella" vs "Bella Rosa Hair" is a partial match.
  return (0.9 * shared) / Math.max(typedWords.length, listedWords.length);
}

export const NAME_MATCH_MIN = 0.3;

// ---------- Near me (D-10) ----------

/** The radii a "near me" search offers, in kilometres. */
export const SEARCH_RADII_KM = [5, 10, 25, 50, 100] as const;
export type SearchRadiusKm = (typeof SEARCH_RADII_KM)[number];
export const DEFAULT_RADIUS_KM: SearchRadiusKm = 25;

export interface LatLng {
  latitude: number;
  longitude: number;
}

const EARTH_RADIUS_KM = 6371;
const toRadians = (degrees: number) => (degrees * Math.PI) / 180;

/** The great-circle distance between two points, in kilometres. */
export function distanceKm(a: LatLng, b: LatLng): number {
  const dLat = toRadians(b.latitude - a.latitude);
  const dLng = toRadians(b.longitude - a.longitude);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRadians(a.latitude)) * Math.cos(toRadians(b.latitude)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * The capital city a search names (`q=sydney`), with its centre and radius, so the search can
 * take in the jobs around it: their suburbs don't say "Sydney". Only the city's name on its own;
 * null for anything else.
 */
export function cityNamed(q: string | null | undefined): (LatLng & { km: number }) | null {
  const name = (q ?? "").trim().toLowerCase();
  const city = CAPITAL_CITIES.find((c) => c.name.toLowerCase() === name);
  return city ? { latitude: city.latitude, longitude: city.longitude, km: city.km } : null;
}

/** A box holding every point within `km` of `centre`: a cheap, indexable first cut before `distanceKm`. */
export function boundingBox(centre: LatLng, km: number) {
  const dLat = (km / EARTH_RADIUS_KM) * (180 / Math.PI);
  const dLng = dLat / Math.max(Math.cos(toRadians(centre.latitude)), 0.01);
  return {
    south: centre.latitude - dLat,
    north: centre.latitude + dLat,
    west: centre.longitude - dLng,
    east: centre.longitude + dLng,
  };
}

/**
 * A browser's position rounded to 2 decimal places (about 1km) before it goes in a search URL, so
 * links and logs never hold someone's exact location. Suburb centres are coarser than that anyway.
 */
export const roughCoordinate = (degrees: number) => Math.round(degrees * 100) / 100;

/** "800m", "3km", "12km": a distance as shown next to a result. */
export function formatDistance(km: number): string {
  if (km < 1) return `${Math.max(100, Math.round((km * 1000) / 100) * 100)}m`;
  return `${Math.round(km)}km`;
}

// ---------- Conversations (D-17, D-19) ----------

/**
 * Whether a status change tells the applicant (D-39, D-51): as the salon chose, or, left out (apps
 * from before), only for the statuses in `NOTIFIED_APPLICATION_STATUSES`. Never when nothing changed.
 */
export function statusChangeTold(input: {
  from: ApplicationStatus;
  to: SalonApplicationStatus;
  notify: boolean | undefined;
}): boolean {
  if (input.from === input.to) return false;
  return input.notify ?? NOTIFIED_APPLICATION_STATUSES.includes(input.to);
}

/**
 * The plain line a note in a conversation is saved with (D-51), for apps that don't know the note
 * and show it as a message. Apps that do word it for whoever is reading.
 */
export function noteBody(
  kind: "status_changed" | "withdrawn" | "closed" | "reopened",
  toStatus?: ApplicationStatus,
): string {
  if (kind === "status_changed") {
    const label = APPLICATION_STATUSES.find((s) => s.value === toStatus)?.label ?? toStatus;
    return `Application moved to ${label}`;
  }
  if (kind === "withdrawn") return "Application withdrawn";
  return kind === "closed" ? "Conversation closed" : "Conversation reopened";
}

export type MessageBlocker =
  | "salon_suspended"
  | "wait_for_salon"
  | "not_taking_messages"
  | "blocked_salon"
  | "blocked_job_seeker"
  | "salon_not_taking"
  | "conversation_closed";

/**
 * Why one side can't write in their conversation right now, or null if they can (D-19). The job
 * seeker replies once the salon has written; the salon writes to people who applied to it, or who
 * take messages (`salonAccessTo`). Cold messages have daily limits (`contactLimitReached`),
 * checked when sending.
 */
export function messageBlockerOf(input: {
  side: "salon" | "seeker";
  salonActive: boolean;
  salonHasWritten: boolean;
  /** For the salon: whether this person may be written to (`SalonAccess.message`). */
  takesMessages?: boolean;
  /** For the job seeker: they blocked this salon (D-28). The salon just sees `not_taking_messages`. */
  blockedSalon?: boolean;
  /**
   * The salon blocked this person (D-81): neither side writes until it unblocks them. The job
   * seeker is only told the salon isn't taking messages.
   */
  blockedSeeker?: boolean;
  /** The salon closed the conversation (D-51). The salon writing reopens it, so only the job seeker is stopped. */
  closed?: boolean;
}): MessageBlocker | null {
  if (input.side === "seeker" && input.blockedSalon) return "blocked_salon";
  if (!input.salonActive) return "salon_suspended";
  if (input.blockedSeeker)
    return input.side === "salon" ? "blocked_job_seeker" : "salon_not_taking";
  if (input.side === "seeker" && input.closed) return "conversation_closed";
  if (input.side === "salon" && input.takesMessages === false) return "not_taking_messages";
  if (input.side === "seeker" && !input.salonHasWritten) return "wait_for_salon";
  return null;
}

/** A quick reply with the applicant's first name, the job and the salon filled in. */
export function fillQuickReply(
  text: string,
  values: { firstName: string; job: string; salon: string },
): string {
  return text
    .replaceAll("{firstName}", values.firstName.trim() || "there")
    .replaceAll("{job}", values.job.trim())
    .replaceAll("{salon}", values.salon.trim());
}

// ---------- Text people typed, in emails we send ----------

const LINK =
  /\b(?:https?:\/\/|www\.)\S+|\b[\w-]+(?:\.[\w-]+)*\.(?:com|net|org|info|biz|io|co|au|nz|uk|me|ly|xyz|app|link|site|online|shop|top)\b(?:\/\S*)?/gi;

/**
 * A name someone typed (a salon, a person, a job title), made safe to put in the subject or
 * heading of an email to somebody else: one line, no control characters, and no web addresses,
 * so our emails can't be made to carry a link of the sender's choosing.
 */
export function plainLine(text: string): string {
  return text
    .replace(/[\p{Cc}\u2028\u2029]+/gu, " ")
    .replace(LINK, "")
    .replace(/\s+/g, " ")
    .trim();
}

// ---------- New-job pushes (D-48) ----------

/** How far a new job may be from someone and still be "near you": their travel distance, or the default. */
export const newJobRadiusKm = (travelKm: number | null) =>
  travelKm === null ? NEW_JOB_ALERTS.defaultKm : Math.max(travelKm, NEW_JOB_ALERTS.minKm);

/**
 * Whether a job that just went live is one to tell this job seeker about: they're open to work,
 * its role is one of theirs, and it's within their travel distance (between the job's suburb and
 * their postcode). Never when either place is unknown.
 */
export function matchesNewJob(
  job: { role: JobRole },
  person: {
    openToWork: boolean;
    roles: readonly JobRole[];
    travelKm: number | null;
    /** From their postcode's centre to the job's suburb's; null when either is unknown. */
    distanceKm: number | null;
  },
): boolean {
  return (
    person.openToWork &&
    person.roles.includes(job.role) &&
    person.distanceKm !== null &&
    person.distanceKm <= newJobRadiusKm(person.travelKm)
  );
}

// ---------- Deleting an account ----------

export type SalonOnAccountDeletion = "deleted" | "unclaimed" | "kept";

/**
 * What becomes of a salon when someone on its team deletes their account (D-11): nothing while
 * it has another owner (or they were only a manager); otherwise a salon its owner made is
 * deleted with its jobs, and a claimed directory listing goes back to being unclaimed.
 */
export function salonOnAccountDeletion(membership: {
  role: "owner" | "manager";
  /** `owner`: made by its owner. `directory`: a listing someone claimed. */
  source: "owner" | "directory";
  otherOwners: number;
}): SalonOnAccountDeletion {
  if (membership.role !== "owner" || membership.otherOwners > 0) return "kept";
  return membership.source === "owner" ? "deleted" : "unclaimed";
}

// ---------- Rejections ----------

/**
 * What a person is told when staff reject their check or claim: the chosen reason's sentence,
 * then anything staff added. `other` is staff's own words, at least 3 characters. Null when the
 * reason isn't in the list, or `other` has nothing to say.
 */
function reasonMessage(
  reasons: readonly { value: string; message: string }[],
  reason: string,
  note: string | null | undefined,
): string | null {
  const extra = (note ?? "").trim().replace(/\s+/g, " ");
  if (reason === "other") return extra.length >= 3 ? extra : null;
  const preset = reasons.find((r) => r.value === reason);
  if (!preset) return null;
  return extra ? `${preset.message} ${extra}` : preset.message;
}

/** A rejected right-to-work or qualification check: reasons differ by kind. */
export const rejectionMessage = (
  kind: ReviewedCheckKind,
  reason: CheckRejectReason,
  note?: string | null,
) => reasonMessage(CHECK_REJECT_REASONS[kind], reason, note);

/** A rejected claim on a directory listing. */
export const claimRejectionMessage = (reason: ClaimRejectReason, note?: string | null) =>
  reasonMessage(CLAIM_REJECT_REASONS, reason, note);

// ---------- Applicants ----------

/**
 * Whether an applicant is waiting on the salon: nobody has decided on them yet (new or viewed), or
 * they've written and the team hasn't read it. The API's `needsAction` filter is the same rule in SQL.
 */
export const needsAction = (applicant: {
  status: SalonApplicationStatus;
  unreadMessages: number;
}) => AWAITING_DECISION_STATUSES.includes(applicant.status) || applicant.unreadMessages > 0;

/** The next step along the hiring funnel, or null once hired or not progressing. */
export function nextApplicationStatus(
  status: SalonApplicationStatus,
): SalonApplicationStatus | null {
  switch (status) {
    case "submitted":
    case "viewed":
      return "shortlisted";
    case "shortlisted":
      return "interview";
    case "interview":
      return "hired";
    default:
      return null;
  }
}

// ---------- Catching up on a conversation with AI (D-30) ----------

/** Why a conversation isn't worth a catch-up yet, or null when it is. */
export type CatchUpBlocker = "too_short" | "one_sided" | "nothing_new";

/**
 * Whether a catch-up written with AI is worth having now. Only written messages count (not notes
 * or number looks). The first needs `catchUpFirstAfterMessages` of them with both sides writing:
 * a shorter conversation is quicker to read. Another needs `catchUpAgainAfterMessages` written
 * since the newest catch-up, which covered the first `lastCovered` messages.
 */
export function catchUpBlocker(input: {
  messages: readonly { kind: string; from: "salon" | "seeker" }[];
  /** How many messages (of every kind) the newest catch-up covers; 0 for none yet. */
  lastCovered: number;
}): CatchUpBlocker | null {
  const written = input.messages.filter((m) => m.kind === "text");
  if (input.lastCovered > 0) {
    const fresh = input.messages.slice(input.lastCovered).filter((m) => m.kind === "text");
    return fresh.length >= CONTACT_LIMITS.catchUpAgainAfterMessages ? null : "nothing_new";
  }
  if (written.length < CONTACT_LIMITS.catchUpFirstAfterMessages) return "too_short";
  const both = written.some((m) => m.from === "salon") && written.some((m) => m.from === "seeker");
  return both ? null : "one_sided";
}
