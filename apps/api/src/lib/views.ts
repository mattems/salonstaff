/** Turns database rows into the API's JSON: prefixed IDs, ISO dates, public paths, picture URLs. */

import { isStandInEmail } from "@salonstaff/auth";
import type {
  Applicant,
  Business,
  Candidate,
  CatchUp,
  CheckSummary,
  Claim,
  ConversationApplication,
  ConversationMessage,
  DirectoryEntry,
  Endorsement,
  Experience,
  FullProfile,
  Invite,
  Job,
  JobMarks,
  JobWithSalon,
  MyApplication,
  PageOf,
  PaymentRequestRow,
  PortfolioItem,
  Salon,
  SalonApplicant,
  SalonConversationSummary,
  SalonJob,
  SalonRole,
  SalonThread,
  SeekerConversationSummary,
  SeekerProfile,
  SharedProfile,
  ShownEndorsement,
  TeamMember,
} from "@salonstaff/db";
import { isClaimed, siteSettings } from "@salonstaff/db";
import {
  encodeId,
  entitlementOf,
  formatPay,
  jobPath,
  type MessageBlocker,
  maskEmail,
  maskPhone,
  profilePath,
  publicName,
  type SalonAccess,
  salonPath,
  shareLinkWorks,
} from "@salonstaff/shared";
import type { Context } from "hono";
import type { AppEnv, Env } from "../env";
import { isLocal } from "./local";
import { roundedKm } from "./near";
import { mediaUrl } from "./storage";

const iso = (date: Date | null | undefined) => (date ? date.toISOString() : null);

export const isClosed = (job: Job, now = new Date()) =>
  !(job.status === "published" && job.expiresAt !== null && job.expiresAt > now);

export function pageJson<T, U>(page: PageOf<T>, map: (item: T) => U) {
  return {
    items: page.items.map(map),
    page: page.page,
    pageSize: page.pageSize,
    total: page.total,
    pageCount: Math.max(1, Math.ceil(page.total / page.pageSize)),
  };
}

export function verificationJson(checks: CheckSummary) {
  return {
    identity: checks.identity,
    rightToWork: checks.rightToWork,
    qualification: checks.qualification,
    level: checks.level,
    references: checks.references,
    nameMatched: checks.nameMatched,
    identityVerifiedAt: iso(checks.identityVerifiedAt),
    qualificationTitle: checks.qualificationTitle,
    rightToWorkBasis: checks.rightToWorkBasis,
    rightToWorkCheckedVia: checks.rightToWorkCheckedVia,
    mobile: checks.mobile,
    email: checks.email,
    score: checks.score,
  };
}

export function profileJson(env: Env, row: SeekerProfile) {
  return {
    firstName: row.firstName,
    lastName: row.lastName,
    headline: row.headline,
    about: row.about,
    suburb: row.suburb,
    state: row.state,
    postcode: row.postcode,
    roles: row.roles,
    yearsExperience: row.yearsExperience,
    instagram: row.instagram,
    tiktok: row.tiktok,
    rightToWork: row.rightToWork,
    openToWork: row.openToWork,
    photoUrl: mediaUrl(env, row.photoKey),
    specialties: row.specialties,
    brands: row.brands,
    availableDays: row.availableDays,
    employmentTypes: row.employmentTypes,
    availableFrom: row.availableFrom,
    travelKm: row.travelKm,
    payMin: row.payMin,
    payPeriod: row.payPeriod,
    updatedAt: row.updatedAt.toISOString(),
  };
}

/** Who sees the profile and how salons contact them: for the job seeker only. */
export const profileSettingsJson = (row: SeekerProfile) => ({
  visibility: row.visibility,
  contactBy: row.contactBy,
  shareStyle: row.shareStyle,
  shareCode: row.shareCode,
  sharePath: row.shareCode && shareLinkWorks(row.visibility) ? profilePath(row.shareCode) : null,
});

/**
 * A shown endorsement. The referee's contact details only with `withContact` (a salon the person
 * applied to) and only if the referee agreed.
 */
export const endorsementJson = (
  { endorsement: e, refereeSalon }: ShownEndorsement,
  withContact = false,
) => ({
  id: encodeId("endorsement", e.id),
  refereeName: e.refereeName,
  refereeTitle: e.refereeTitle,
  salonName: e.salonName,
  relationship: e.relationship,
  body: e.body ?? "",
  writtenAt: iso(e.writtenAt) ?? e.createdAt.toISOString(),
  onSalonStaff: refereeSalon
    ? { name: refereeSalon.name, path: refereeSalon.listed ? salonPath(refereeSalon) : null }
    : null,
  contact: withContact && e.contactOk ? { email: e.refereeEmail, phone: e.refereePhone } : null,
});

/** One of the job seeker's own endorsements or requests, with everything about it. */
export const myEndorsementJson = (e: Endorsement) => ({
  id: encodeId("endorsement", e.id),
  status: e.status,
  refereeName: e.refereeName,
  refereeEmail: e.refereeEmail,
  note: e.note,
  linkExpiresAt: iso(e.tokenExpiresAt),
  refereeTitle: e.refereeTitle,
  salonName: e.salonName,
  relationship: e.relationship,
  body: e.body,
  contactOk: e.contactOk,
  refereePhone: e.refereePhone,
  onSalonStaff: e.refereeSalonId !== null,
  writtenAt: iso(e.writtenAt),
  createdAt: e.createdAt.toISOString(),
});

export const contactOptionsJson = (access: SalonAccess) => ({
  message: access.message,
  phone: access.phone,
  phoneAfterCheck: access.phoneAfterCheck,
  blocked: access.blocked,
});

export const experienceJson = (row: Experience) => ({
  id: encodeId("experience", row.id),
  salonName: row.salonName,
  title: row.title,
  location: row.location,
  startMonth: row.startMonth,
  endMonth: row.endMonth,
  description: row.description,
});

export const educationJson = (row: FullProfile["education"][number]) => ({
  id: encodeId("education", row.id),
  qualification: row.qualification,
  institution: row.institution,
  year: row.year,
  verification: row.check ? { status: row.check.status, reference: row.check.reference } : null,
});

export const portfolioJson = (env: Env, row: PortfolioItem) => ({
  id: encodeId("portfolioItem", row.id),
  imageUrl: mediaUrl(env, row.imageKey) as string,
  caption: row.caption,
});

export function fullProfileJson(
  env: Env,
  full: FullProfile,
  options: { refereeContacts?: boolean } = {},
) {
  return {
    profile: profileJson(env, full.profile),
    experience: full.experience.map(experienceJson),
    education: full.education.map(educationJson),
    portfolio: full.portfolio.map((item) => portfolioJson(env, item)),
    endorsements: full.endorsements.map((e) => endorsementJson(e, options.refereeContacts)),
    verification: verificationJson(full.checks),
  };
}

/** The job seeker's own profile, with its settings. */
export const myProfileJson = (env: Env, full: FullProfile) => ({
  ...fullProfileJson(env, full),
  settings: profileSettingsJson(full.profile),
});

/** A profile through its share link: no surname, postcode, work rights, pay or contact details. */
export function sharedProfileJson(env: Env, { full }: SharedProfile) {
  const {
    lastName: _l,
    postcode: _p,
    rightToWork: _r,
    payMin: _m,
    payPeriod: _pp,
    ...profile
  } = profileJson(env, full.profile);
  const { profile: _, verification, education, ...rest } = fullProfileJson(env, full);
  return {
    name: publicName(full.profile.firstName, full.profile.lastName),
    style: full.profile.shareStyle,
    profile,
    ...rest,
    // Passed or not, but not the verification ID: that's for salons.
    education: education.map((e) => ({
      ...e,
      verification: e.verification && { ...e.verification, reference: null },
    })),
    // Which checks passed and how work rights were checked, never the verification IDs.
    verification: {
      identity: verification.identity,
      rightToWork: verification.rightToWork,
      qualification: verification.qualification,
      level: verification.level,
      rightToWorkBasis: verification.rightToWorkBasis,
      rightToWorkCheckedVia: verification.rightToWorkCheckedVia,
    },
  };
}

/** A real address to write to, or null for a mobile-only account's stand-in. */
export const realEmail = (email: string | null | undefined) =>
  email && !isStandInEmail(email) ? email : null;

// ---------- Salons and jobs ----------

export const salonSummaryJson = (env: Env, salon: Salon) => ({
  id: encodeId("salon", salon.id),
  name: salon.name,
  path: salonPath(salon),
  suburb: salon.suburb,
  state: salon.state,
  logoUrl: mediaUrl(env, salon.logoKey),
  heroUrl: mediaUrl(env, salon.heroKey),
  // Checked by us (D-62): claimed by a code to its own details, or checked by staff.
  verified: salon.checkedAt !== null,
  claimed: isClaimed(salon),
  // Has a page: its owners left it in the directory (D-38), and it's on Salon Staff (D-62).
  listed: salon.listed && isClaimed(salon),
});

/** A job's pay as its salon set it, whether or not it's hidden. */
const payJson = (job: Job) => ({
  payMin: job.payMin,
  payMax: job.payMax,
  payPeriod: job.payPeriod,
  pay: formatPay(job.payMin, job.payMax, job.payPeriod),
});

/**
 * A job as job seekers and the public see it: hidden pay is left out (D-33). `marks` says which
 * jobs the signed-in person applied for and saved (`jobMarksFor`); without them, neither.
 */
export const jobSummaryJson = (env: Env, { job, salon }: JobWithSalon, marks?: JobMarks) => ({
  id: encodeId("job", job.id),
  slug: job.slug,
  path: jobPath(job),
  title: job.title,
  role: job.role,
  employmentType: job.employmentType,
  ...(job.hidePay ? { ...payJson(job), payMin: null, payMax: null, pay: null } : payJson(job)),
  suburb: job.suburb,
  suburbSlug: job.suburbSlug,
  state: job.state,
  postcode: job.postcode,
  featured: job.featured,
  closed: isClosed(job),
  publishedAt: iso(job.publishedAt),
  expiresAt: iso(job.expiresAt),
  salon: salonSummaryJson(env, salon),
  applied: marks?.applied.has(job.id) ?? false,
  saved: marks?.saved.has(job.id) ?? false,
});

export const jobDetailJson = (env: Env, row: JobWithSalon, marks?: JobMarks) => ({
  ...jobSummaryJson(env, row, marks),
  description: row.job.description,
  requirements: row.job.requirements,
  requireQualification: row.job.requireQualification,
  // A hidden minimum is left out, as hidden pay is (D-35).
  minYearsExperience: row.job.hideMinYearsExperience ? null : row.job.minYearsExperience,
  // An unlisted salon has no page to link to (D-38).
  showSalonLink: row.job.showSalonLink && row.salon.listed,
});

export function effectiveStatus(job: Job): "draft" | "published" | "expired" | "closed" {
  if (job.status === "published" && isClosed(job)) return "expired";
  return job.status;
}

export const salonJobJson = (
  env: Env,
  salon: Salon,
  job: SalonJob,
  /** Requests to pay waiting for it (D-76); the caller picks them out for its jobs. */
  requests: PaymentRequestRow[] = [],
) => ({
  ...jobDetailJson(env, { job, salon }),
  ...payJson(job),
  hidePay: job.hidePay,
  minYearsExperience: job.minYearsExperience,
  hideMinYearsExperience: job.hideMinYearsExperience,
  // The job's own choice, for its form: the ad also needs the salon listed (D-38).
  showSalonLink: job.showSalonLink,
  showOtherJobs: job.showOtherJobs,
  status: effectiveStatus(job),
  paidVia: job.paidVia,
  // (Security audit T-02) Taken down by staff: no public page, can't be published again.
  removedReason: job.removedAt ? (job.removedReason ?? "") : null,
  applicants: job.applicants,
  newApplicants: job.newApplicants,
  notifyUserIds: job.notifyUserIds?.map((id) => encodeId("user", id)) ?? null,
  paymentRequests: requests.filter((r) => r.job.id === job.id).map(paymentRequestJson),
  createdAt: job.createdAt.toISOString(),
  updatedAt: job.updatedAt.toISOString(),
});

/**
 * Whether every salon publishes free right now (`SiteSettings.freeListings`, D-32). Locally,
 * `FREE_LISTINGS` overrides it (for tests).
 */
export async function freeListingsOf(c: Context<AppEnv>): Promise<boolean> {
  const override = isLocal(c.env) ? c.env.FREE_LISTINGS : undefined;
  if (override === "on" || override === "off") return override === "on";
  return (await siteSettings(await c.get("db")()).get()).freeListings;
}

/** What a listing and featuring a job cost now (D-65), as staff set them in the admin portal. */
export async function pricesOf(c: Context<AppEnv>) {
  const { listingPriceCents, featuredPriceCents } = await siteSettings(await c.get("db")()).get();
  return { listingPriceCents, featuredPriceCents };
}

/** A salon's business's listings and free period (D-76); none for a salon not in one yet. */
export type BusinessBilling = Pick<Business, "id" | "name" | "freeUntil" | "listingCredits"> | null;

/** How the salon can publish now: its own status, its business's listings and free period. */
export const entitlementFor = (salon: Salon, business: BusinessBilling, freeListings: boolean) =>
  entitlementOf(
    {
      status: salon.status,
      freeUntil: business?.freeUntil ?? null,
      listingCredits: business?.listingCredits ?? 0,
    },
    freeListings,
  );

export function entitlementJson(salon: Salon, business: BusinessBilling, freeListings: boolean) {
  const entitlement = entitlementFor(salon, business, freeListings);
  return entitlement.ok
    ? { ok: true, via: entitlement.via, reason: null }
    : { ok: false, via: null, reason: entitlement.reason };
}

/** A salon as the people who reach it see it, with their place in its business (D-76). */
export const mySalonJson = (
  env: Env,
  freeListings: boolean,
  {
    salon,
    role,
    canPay,
    business,
  }: { salon: Salon; role: SalonRole; canPay: boolean; business: BusinessBilling },
) => ({
  id: encodeId("salon", salon.id),
  name: salon.name,
  slug: salon.slug,
  path: salonPath(salon),
  abn: salon.abn,
  abnStatus: salon.abnStatus,
  abnEntityName: salon.abnEntityName,
  contactName: salon.contactName,
  phone: salon.phone,
  email: salon.email,
  website: salon.website,
  instagram: salon.instagram,
  tiktok: salon.tiktok,
  address: salon.address,
  suburb: salon.suburb,
  state: salon.state,
  postcode: salon.postcode,
  about: salon.about,
  logoUrl: mediaUrl(env, salon.logoKey),
  heroUrl: mediaUrl(env, salon.heroKey),
  status: salon.status,
  statusReason: salon.statusReason,
  listed: salon.listed,
  checked: salon.checkedAt !== null,
  source: salon.source,
  freeUntil: iso(business?.freeUntil ?? null),
  listingCredits: business?.listingCredits ?? 0,
  claimedAt: iso(salon.claimedAt),
  createdAt: salon.createdAt.toISOString(),
  entitlement: entitlementJson(salon, business, freeListings),
  business: business ? { id: encodeId("business", business.id), name: business.name } : null,
  role,
  canPay: role === "owner" || canPay,
});

const salonIdsJson = (ids: string[] | null) => ids?.map((id) => encodeId("salon", id)) ?? null;

export const teamMemberJson = (env: Env, member: TeamMember, you: string) => ({
  userId: encodeId("user", member.userId),
  name: member.name,
  email: realEmail(member.email),
  photoUrl: mediaUrl(env, member.photoKey),
  role: member.role,
  salonIds: member.role === "owner" ? null : salonIdsJson(member.salonIds),
  canPay: member.role === "owner" || member.canPay,
  joinedAt: member.joinedAt.toISOString(),
  you: member.userId === you,
});

export const teamInviteJson = (invite: Invite) => ({
  id: encodeId("invite", invite.id),
  email: invite.email,
  role: invite.role,
  salonIds: invite.role === "owner" ? null : salonIdsJson(invite.salonIds),
  canPay: invite.role === "owner" || invite.canPay,
  expiresAt: invite.expiresAt.toISOString(),
  createdAt: invite.createdAt.toISOString(),
});

/** A request to pay (D-76), as the job, Billing and the Overview show it. */
export const paymentRequestJson = ({ request, job, salon, requestedBy }: PaymentRequestRow) => ({
  id: encodeId("paymentRequest", request.id),
  kind: request.kind,
  status: request.status,
  note: request.note,
  job: { id: encodeId("job", job.id), title: job.title },
  salon: { id: encodeId("salon", salon.id), name: salon.name },
  requestedBy: requestedBy
    ? { userId: encodeId("user", requestedBy.userId), name: requestedBy.name }
    : null,
  createdAt: request.createdAt.toISOString(),
  decidedAt: iso(request.decidedAt),
});

export const directorySalonJson = (env: Env, { salon, liveJobs, distanceKm }: DirectoryEntry) => ({
  ...salonSummaryJson(env, salon),
  suburbSlug: salon.suburbSlug,
  about: salon.about,
  liveJobs,
  distanceKm: roundedKm(distanceKm),
});

/** Who someone is, in short, as a salon's lists show them (`CandidateSummary`). */
const candidateSummaryJson = (env: Env, userId: string, p: SeekerProfile | null) =>
  p
    ? {
        id: encodeId("user", userId),
        firstName: p.firstName,
        lastName: p.lastName,
        headline: p.headline,
        photoUrl: mediaUrl(env, p.photoKey),
        suburb: p.suburb,
        state: p.state,
        roles: p.roles,
        yearsExperience: p.yearsExperience,
        rightToWork: p.rightToWork,
      }
    : null;

export function applicantJson(env: Env, row: Applicant) {
  return {
    id: encodeId("application", row.application.id),
    status: row.application.status,
    isNew: row.isNew,
    coverNote: row.application.coverNote,
    createdAt: row.application.createdAt.toISOString(),
    candidateId: encodeId("user", row.user.id),
    candidate: candidateSummaryJson(env, row.user.id, row.profile),
    verification: verificationJson(row.checks),
  };
}

export function candidateJson(env: Env, userId: string, candidate: Candidate) {
  const full = fullProfileJson(env, candidate, {
    refereeContacts: candidate.applications.length > 0,
  });
  // The least they'd take is for matching, never shown to salons (D-24).
  const { payMin: _m, payPeriod: _p, ...profile } = full.profile;
  return {
    id: encodeId("user", userId),
    ...full,
    profile,
    contact: contactOptionsJson(candidate.access),
    applications: candidate.applications.map((a) => ({
      id: encodeId("application", a.id),
      jobId: encodeId("job", a.jobId),
      jobTitle: a.jobTitle,
      status: a.status,
      createdAt: a.createdAt.toISOString(),
    })),
  };
}

export function claimJson(claim: Claim, salon: Pick<Salon, "email" | "phone">) {
  const waiting = claim.status === "pending_email";
  const via = waiting ? (claim.verifyVia ?? "email") : null;
  const sentTo =
    via === "email" && salon.email
      ? maskEmail(salon.email)
      : (via === "phone" || via === "call") && salon.phone
        ? maskPhone(salon.phone)
        : null;
  return {
    id: encodeId("claim", claim.id),
    salonId: encodeId("salon", claim.salonId),
    status: claim.status,
    via,
    sentTo,
    codeExpiresAt: waiting ? iso(claim.tokenExpiresAt) : null,
    decisionNote: claim.decisionNote,
    createdAt: claim.createdAt.toISOString(),
    decidedAt: iso(claim.decidedAt),
  };
}

// ---------- Conversations (D-17, D-19) ----------

export const messageJson = (env: Env, m: ConversationMessage) => ({
  id: encodeId("message", m.id),
  from: m.from,
  kind: m.kind,
  senderName: m.senderName,
  senderPhotoUrl: mediaUrl(env, m.senderPhotoKey),
  body: m.body,
  fromStatus: m.fromStatus,
  toStatus: m.toStatus,
  teamOnly: !m.seekerSees,
  about:
    m.applicationId && m.aboutJob
      ? { applicationId: encodeId("application", m.applicationId), jobTitle: m.aboutJob }
      : null,
  createdAt: m.createdAt.toISOString(),
});

const SEND_HINTS: Record<MessageBlocker, string> = {
  salon_suspended: "This salon can't send or receive messages right now.",
  wait_for_salon:
    "You can reply once the salon writes to you. If you applied, your cover note is with them already.",
  not_taking_messages:
    "They don't take messages from salons they haven't applied to. Call them instead, if their profile shows a number.",
  blocked_salon: "You blocked this salon. Unblock it to write to them again.",
  blocked_job_seeker: "Your salon blocked them. Unblock them to write to them again.",
  salon_not_taking: "This salon isn't taking messages from you.",
  conversation_closed:
    "The salon closed this conversation. Apply for another of their jobs to write again.",
};

export const sendStateJson = (blocker: MessageBlocker | null) => ({
  canSend: blocker === null,
  sendHint: blocker ? SEND_HINTS[blocker] : null,
});

export const conversationApplicationJson = (a: ConversationApplication) => ({
  id: encodeId("application", a.id),
  jobId: encodeId("job", a.jobId),
  jobTitle: a.jobTitle,
  status: a.status,
  coverNote: a.coverNote,
  createdAt: a.createdAt.toISOString(),
});

export const myConversationJson = (env: Env, row: SeekerConversationSummary) => ({
  id: encodeId("conversation", row.conversationId),
  salon: salonSummaryJson(env, row.salon),
  lastMessage: row.lastMessage ? messageJson(env, row.lastMessage) : null,
  lastMessageAt: row.lastMessageAt.toISOString(),
  unreadMessages: row.unread,
  hidden: row.hidden,
  blocked: row.blocked,
  awaitingReply: row.awaitingReply,
  closed: row.closed,
});

const salonRefJson = (salon: { id: string; name: string }) => ({
  id: encodeId("salon", salon.id),
  name: salon.name,
});

export const salonConversationSummaryJson = (env: Env, row: SalonConversationSummary) => ({
  salon: salonRefJson(row.salon),
  candidateId: encodeId("user", row.seekerId),
  name: row.name,
  jobTitle: row.jobTitle,
  photoUrl: mediaUrl(env, row.photoKey),
  lastMessage: row.lastMessage ? messageJson(env, row.lastMessage) : null,
  lastMessageAt: row.lastMessageAt.toISOString(),
  unreadMessages: row.unread,
  closed: row.closed,
});

export const catchUpJson = (c: CatchUp) => ({
  id: encodeId("catchUp", c.id),
  summary: c.summary,
  points: c.points,
  messagesSummarised: c.messagesSummarised,
  askedBy: c.askedByName,
  hidden: c.hidden,
  createdAt: c.createdAt.toISOString(),
});

export const candidateConversationJson = (env: Env, thread: SalonThread) => ({
  candidateId: encodeId("user", thread.seekerId),
  name: thread.name,
  photoUrl: mediaUrl(env, thread.photoKey),
  candidate: candidateSummaryJson(env, thread.seekerId, thread.profile),
  verification: verificationJson(thread.checks),
  applications: thread.applications.map(conversationApplicationJson),
  messages: thread.messages.map((m) => messageJson(env, m)),
  catchUps: thread.catchUps.map(catchUpJson),
  contact: contactOptionsJson(thread.access),
  closed: thread.closed,
  ...sendStateJson(thread.blocker),
});

export const salonApplicantJson = (env: Env, row: SalonApplicant) => ({
  ...applicantJson(env, row),
  salon: salonRefJson(row.salon),
  job: {
    id: encodeId("job", row.job.id),
    title: row.job.title,
    path: jobPath(row.job),
    status: row.job.status,
  },
  unreadMessages: row.unread,
  lastMessageAt: row.lastMessageAt?.toISOString() ?? null,
});

export const myApplicationJson = (env: Env, row: MyApplication, marks?: JobMarks) => ({
  id: encodeId("application", row.application.id),
  status: row.application.status,
  statusChangedAt: row.application.statusChangedAt?.toISOString() ?? null,
  coverNote: row.application.coverNote,
  createdAt: row.application.createdAt.toISOString(),
  job: jobSummaryJson(env, row, marks),
  unreadMessages: row.unread,
});
