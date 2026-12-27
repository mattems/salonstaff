// Shared constants for Salon Staff — used by the web app, the API and the mobile app.

export const AU_STATES = [
  { value: "NSW", label: "New South Wales" },
  { value: "VIC", label: "Victoria" },
  { value: "QLD", label: "Queensland" },
  { value: "WA", label: "Western Australia" },
  { value: "SA", label: "South Australia" },
  { value: "TAS", label: "Tasmania" },
  { value: "ACT", label: "Australian Capital Territory" },
  { value: "NT", label: "Northern Territory" },
] as const;
export type AuState = (typeof AU_STATES)[number]["value"];
export const AU_STATE_VALUES = AU_STATES.map((s) => s.value) as [AuState, ...AuState[]];

/**
 * Job roles (Hairdresser, Barber…) are kept in the database and managed in the admin portal
 * (D-72): read them from `GET /v1/site/job-roles` (or `jobRoles` on `GET /v1/me`). A role's
 * `value` is what jobs and profiles store and never changes; its `slug` is its /jobs/{slug} URL.
 */
export type JobRole = string;

/** The fixed groups a role sits in: the headings in pickers, and HairSalon or BeautySalon to Google. */
export const JOB_ROLE_GROUPS = [
  { value: "hair", label: "Hair" },
  { value: "beauty", label: "Beauty" },
  { value: "salon", label: "Salon" },
] as const;
export type JobRoleGroup = (typeof JOB_ROLE_GROUPS)[number]["value"];
export const JOB_ROLE_GROUP_VALUES = JOB_ROLE_GROUPS.map((g) => g.value) as [
  JobRoleGroup,
  ...JobRoleGroup[],
];

/** A job role as the API gives it, in the order staff set. */
export interface JobRoleInfo {
  value: JobRole;
  label: string;
  slug: string;
  group: JobRoleGroup;
  /** Under the home page's search, and first in a listing's filters. */
  popular: boolean;
  /** No longer offered for new jobs or profiles; the jobs and profiles that have it keep it. */
  retired: boolean;
}

export const JOB_ROLE_LIMITS = { labelMax: 60, slugMax: 60 } as const;
/** What a role's `value` looks like (`apprentice_hair`). */
export const JOB_ROLE_VALUE_RE = /^[a-z][a-z0-9_]{0,59}$/;

/** A role's URL slug, or undefined for one that isn't in the list. */
export const roleSlugOf = (roles: readonly JobRoleInfo[], value: string | null | undefined) =>
  roles.find((r) => r.value === value)?.slug;

/**
 * The roles to offer in a picker: those not retired, and any retired one already chosen (a job or
 * profile keeps its role until it's changed).
 */
export const offeredRoles = (roles: readonly JobRoleInfo[], chosen: readonly string[] = []) =>
  roles.filter((r) => !r.retired || chosen.includes(r.value));

export const EMPLOYMENT_TYPES = [
  { value: "full_time", label: "Full time" },
  { value: "part_time", label: "Part time" },
  { value: "casual", label: "Casual" },
  { value: "contract", label: "Contract" },
  { value: "apprenticeship", label: "Apprenticeship" },
  { value: "chair_rental", label: "Chair / room rental" },
] as const;
export type EmploymentType = (typeof EMPLOYMENT_TYPES)[number]["value"];
export const EMPLOYMENT_TYPE_VALUES = EMPLOYMENT_TYPES.map((t) => t.value) as [
  EmploymentType,
  ...EmploymentType[],
];

/** How "Write with AI" writes a job seeker's headline and about (D-26). Neutral unless they choose. */
export const ABOUT_STYLES = [
  {
    value: "relaxed",
    label: "Relaxed",
    description: "Friendly and easy-going, like chatting with the owner",
  },
  {
    value: "professional",
    label: "Professional",
    description: "Polished and confident, for senior roles and upmarket salons",
  },
  { value: "concise", label: "Concise", description: "Short and to the point" },
  { value: "fun", label: "Fun", description: "Upbeat, with some personality" },
  { value: "neutral", label: "Neutral", description: "Clear and balanced, right for any salon" },
] as const;
export type AboutStyle = (typeof ABOUT_STYLES)[number]["value"];
export const ABOUT_STYLE_VALUES = ABOUT_STYLES.map((s) => s.value) as [AboutStyle, ...AboutStyle[]];

export const PAY_PERIODS = [
  { value: "hour", label: "per hour" },
  { value: "week", label: "per week" },
  { value: "year", label: "per year" },
] as const;
export type PayPeriod = (typeof PAY_PERIODS)[number]["value"];
export const PAY_PERIOD_VALUES = PAY_PERIODS.map((p) => p.value) as [PayPeriod, ...PayPeriod[]];

/** How a passed right-to-work check found they may work (D-03): the basis staff checked. */
export const RIGHT_TO_WORK_BASES = [
  { value: "citizen", label: "Citizen" },
  { value: "permanent_resident", label: "Permanent resident" },
  { value: "visa", label: "Visa" },
] as const;
export type RightToWorkBasis = (typeof RIGHT_TO_WORK_BASES)[number]["value"];
export const RIGHT_TO_WORK_BASIS_VALUES = RIGHT_TO_WORK_BASES.map((b) => b.value) as [
  RightToWorkBasis,
  ...RightToWorkBasis[],
];

export const RIGHT_TO_WORK = [
  { value: "citizen", label: "Australian or NZ citizen" },
  { value: "permanent_resident", label: "Permanent resident" },
  { value: "visa_full", label: "Visa with full work rights" },
  { value: "visa_limited", label: "Visa with limited work rights" },
  { value: "needs_sponsorship", label: "Need sponsorship" },
] as const;
export type RightToWork = (typeof RIGHT_TO_WORK)[number]["value"];
export const RIGHT_TO_WORK_VALUES = RIGHT_TO_WORK.map((r) => r.value) as [
  RightToWork,
  ...RightToWork[],
];

export const APPLICATION_STATUSES = [
  { value: "submitted", label: "Submitted" },
  { value: "viewed", label: "Viewed" },
  { value: "shortlisted", label: "Shortlisted" },
  { value: "interview", label: "Interview" },
  { value: "hired", label: "Hired" },
  { value: "declined", label: "Not progressing" },
  /** The applicant took it back (D-27). Only they see it: salons no longer see the application. */
  { value: "withdrawn", label: "Withdrawn" },
] as const;
export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number]["value"];
export const APPLICATION_STATUS_VALUES = APPLICATION_STATUSES.map((s) => s.value) as [
  ApplicationStatus,
  ...ApplicationStatus[],
];

/** The statuses a salon's team sees and sets: all but `withdrawn` (D-27). */
export const SALON_APPLICATION_STATUSES = APPLICATION_STATUSES.filter(
  (s): s is Exclude<(typeof APPLICATION_STATUSES)[number], { value: "withdrawn" }> =>
    s.value !== "withdrawn",
);
export type SalonApplicationStatus = Exclude<ApplicationStatus, "withdrawn">;
export const SALON_APPLICATION_STATUS_VALUES = SALON_APPLICATION_STATUSES.map((s) => s.value) as [
  SalonApplicationStatus,
  ...SalonApplicationStatus[],
];

/**
 * What can be in a conversation (D-19, D-51): a message, or a note. A note says the salon looked at
 * the job seeker's number, an application moved along or was withdrawn, or the salon closed or
 * reopened the conversation.
 */
export const MESSAGE_KINDS = [
  "text",
  "number_viewed",
  "status_changed",
  "withdrawn",
  "closed",
  "reopened",
] as const;
export type MessageKind = (typeof MESSAGE_KINDS)[number];

/**
 * Statuses the applicant is told about by default when a salon moves their application there
 * (D-39). The salon can choose either way for any change (D-51); `notify` left out means this list.
 */
export const NOTIFIED_APPLICATION_STATUSES: readonly SalonApplicationStatus[] = [
  "shortlisted",
  "interview",
  "hired",
  "declined",
];

/** Applications still waiting on the salon's decision: they count towards "Needs action". */
export const AWAITING_DECISION_STATUSES: readonly SalonApplicationStatus[] = [
  "submitted",
  "viewed",
];

/**
 * Applications the salon has taken further: still active once the ad closes, as salons often close
 * it when interviews start (D-50).
 */
export const PROGRESSED_STATUSES: readonly SalonApplicationStatus[] = ["shortlisted", "interview"];

/** Where an applicant can still withdraw from: not once it's decided (D-27). */
export const WITHDRAWABLE_STATUSES: readonly ApplicationStatus[] = [
  "submitted",
  "viewed",
  "shortlisted",
  "interview",
];

export const VERIFICATION_STATUSES = [
  "not_started",
  "pending",
  "requires_input",
  "verified",
  "failed",
  /** Passed once, but no longer counts (e.g. the name changed since, D-16): verify again. */
  "expired",
] as const;
export type VerificationStatus = (typeof VERIFICATION_STATUSES)[number];

/** Kinds of checks a person or business can pass. */
export const VERIFICATION_KINDS = ["identity", "right_to_work", "qualification", "abn"] as const;
export type VerificationKind = (typeof VERIFICATION_KINDS)[number];

/**
 * Why staff reject a check they decide: an ID check's photos (D-80), right to work or a
 * qualification. A set list per kind, or `other` with their own words. `message` is what the
 * person is told; `rejectionMessage` in rules.ts builds it.
 */
export const CHECK_REJECT_REASONS = {
  identity: [
    {
      value: "unreadable",
      label: "ID can't be read",
      message:
        "We couldn't read your ID in the photo. Take it again in good light, with the whole card in the frame.",
    },
    {
      value: "name_mismatch",
      label: "Name doesn't match their profile",
      message: "The name on your ID doesn't match the name on your profile.",
    },
    {
      value: "face_mismatch",
      label: "Selfie doesn't match the ID's photo",
      message: "We couldn't match your selfie to the photo on your ID.",
    },
    {
      value: "no_id_in_selfie",
      label: "Selfie doesn't show the ID",
      message:
        "Your selfie needs to show you holding the same ID, with your face and the card both clear.",
    },
    {
      value: "id_expired",
      label: "ID has expired",
      message: "Your ID has expired. Send a current one.",
    },
    {
      value: "not_photo_id",
      label: "Not a photo ID we take",
      message: "We need a driver licence, passport or photo card with your photo on it.",
    },
    {
      value: "under_16",
      label: "Under 16",
      message: "You need to be 16 or older to have an account.",
    },
  ],
  right_to_work: [
    {
      value: "no_work_rights",
      label: "VEVO shows no work rights",
      message: "VEVO doesn't show that your visa lets you work in Australia.",
    },
    {
      value: "visa_not_found",
      label: "No visa details in the email",
      message:
        "The email we got didn't show your visa details. Look up your visa in VEVO or the myVEVO app and send it again with Send Email.",
    },
    {
      value: "visa_expired",
      label: "Visa has expired",
      message: "VEVO shows your visa has expired.",
    },
    {
      value: "name_mismatch",
      label: "Name doesn't match their profile",
      message: "The name on your visa doesn't match the name on your profile.",
    },
    {
      value: "unreadable",
      label: "Document can't be read",
      message: "We couldn't read the document you sent. Send a clear, complete copy.",
    },
  ],
  qualification: [
    {
      value: "name_mismatch",
      label: "Name doesn't match their ID",
      message: "The name on the certificate doesn't match the name on your ID check.",
    },
    {
      value: "wrong_qualification",
      label: "Not the qualification they listed",
      message: "The certificate doesn't show the qualification you listed.",
    },
    {
      value: "not_a_certificate",
      label: "Not a certificate",
      message:
        "The document isn't a certificate or statement of attainment from a training provider.",
    },
    {
      value: "unreadable",
      label: "Document can't be read",
      message: "We couldn't read the document you sent. Send a clear, complete copy.",
    },
  ],
} as const;
export type ReviewedCheckKind = keyof typeof CHECK_REJECT_REASONS;
export type CheckRejectReason =
  (typeof CHECK_REJECT_REASONS)[ReviewedCheckKind][number]["value"] | "other";
export const CHECK_REJECT_REASON_VALUES = [
  ...new Set([
    ...Object.values(CHECK_REJECT_REASONS).flatMap((list) => list.map((r) => r.value)),
    "other",
  ]),
] as [CheckRejectReason, ...CheckRejectReason[]];

/**
 * Why staff reject a claim on a directory listing: a set list, or `other` with their own words.
 * `message` is what the claimant is told; `claimRejectionMessage` in rules.ts builds it.
 */
export const CLAIM_REJECT_REASONS = [
  {
    value: "not_confirmed",
    label: "Salon couldn't confirm them",
    message: "We contacted the salon on its listed details and couldn't confirm you manage it.",
  },
  {
    value: "abn_mismatch",
    label: "ABN isn't this salon's",
    message: "The ABN you gave isn't registered to this salon.",
  },
  {
    value: "not_linked",
    label: "Can't link them to the business",
    message:
      "We couldn't link you to the business on the ABR, the salon's website or its social media.",
  },
  {
    value: "has_owner",
    label: "Someone already manages it",
    message:
      "This salon is already managed on Salon Staff. Ask its owner to add you from their team page.",
  },
  {
    value: "wrong_listing",
    label: "A different salon",
    message:
      "This looks like a different salon from yours. Search for your salon's listing, or add it as a new salon.",
  },
] as const;
export type ClaimRejectReason = (typeof CLAIM_REJECT_REASONS)[number]["value"] | "other";
export const CLAIM_REJECT_REASON_VALUES: [ClaimRejectReason, ...ClaimRejectReason[]] = [
  "other",
  ...CLAIM_REJECT_REASONS.map((r): ClaimRejectReason => r.value),
];

/**
 * Pay per job (D-32), nothing while `freeListings` is on. The prices are site settings staff set in
 * the admin portal (`listingPriceCents`, `featuredPriceCents`, D-65); how long a listing runs is
 * fixed. Volume pricing is by arrangement (staff give listing credits).
 */
export const PRICING = {
  listingDurationDays: 30,
  /** What staff may set a price to, in Australian cents (GST included): $1 to $1,000. */
  minCents: 100,
  maxCents: 100_000,
} as const;

/** Anti-bot / anti-spam limits for job seekers. */
export const LIMITS = {
  applicationsPerDay: 20,
  /** Identity checks one person can start or send a day: each costs a check at the provider, or staff's time. */
  identityChecksPerDay: 3,
  /** Salons one business may create itself (D-76). A bigger group asks support, who move more in. */
  salonsPerBusiness: 5,
  /**
   * Businesses one account may start (D-76), adding or claiming a salon. Joining others' teams
   * isn't limited.
   */
  businessesPerAccount: 3,
  /** Sign-in codes one caller (IP address) may have sent to one email or mobile. */
  otpRequestsPerHour: 5,
  otpRequestsPerDay: 15,
  /**
   * And to one email or mobile from everyone together. Higher, so a stranger asking for codes to
   * someone's address can't use up that person's own allowance and lock them out.
   */
  otpDestinationPerHour: 20,
  otpDestinationPerDay: 60,
  /**
   * A mobile gets fewer (D-41): every text costs money, and bots ask for texts to numbers they're
   * paid for (SMS pumping). A stranger can use up someone's allowance for a day, a price worth it.
   */
  otpMobilePerHour: 3,
  otpMobilePerDay: 5,
  /**
   * A mobile that's already on an account: its owner can only sign in by it (D-41), so a stranger
   * mustn't be able to use up its allowance from one address. Counted once per IP address an hour
   * rather than per code, so using it up takes this many addresses (`withinDestinationLimit`).
   */
  otpKnownMobilePerHour: 10,
  otpKnownMobilePerDay: 30,
  /**
   * Codes one IP address may have sent at all, and new accounts it may make (D-41). Generous:
   * mobile networks put many people behind one address.
   */
  otpSendsPerIpPerHour: 30,
  otpSendsPerIpPerDay: 100,
  newAccountsPerIpPerHour: 10,
  newAccountsPerIpPerDay: 30,
  /**
   * Codes one signed-in account may ask for to change its email or mobile (D-56), both together.
   * Turnstile isn't asked for there, so this is what stops one account sending code after code.
   */
  accountCodesPerHour: 5,
  accountCodesPerDay: 10,
  otpMaxAttempts: 5,
  otpTtlMinutes: 10,
  sessionDays: 60,
} as const;

export function labelFor<T extends { value: string; label: string }>(
  list: readonly T[],
  value: string | null | undefined,
): string {
  return list.find((i) => i.value === value)?.label ?? value ?? "";
}

export function formatPay(
  min: number | null | undefined,
  max: number | null | undefined,
  period: PayPeriod | null | undefined,
): string | null {
  if (!min && !max) return null;
  const fmt = (n: number) =>
    period === "year"
      ? `$${Math.round(n / 1000)}k`
      : `$${n.toLocaleString("en-AU", { maximumFractionDigits: 2 })}`;
  const per = labelFor(PAY_PERIODS, period ?? "hour");
  if (min && max && min !== max) return `${fmt(min)}–${fmt(max)} ${per}`;
  return `${fmt(min ?? max ?? 0)} ${per}`;
}

/** A job's minimum experience as the ad words it (D-35): "1+ year's experience", "3+ years' experience". */
export function formatYearsWanted(years: number | null | undefined): string | null {
  if (!years) return null;
  return years === 1 ? "1+ year's experience" : `${years}+ years' experience`;
}

/** Specialty tags job seekers pick from (they can also add their own). */
export const SPECIALTIES = [
  {
    group: "Colour",
    items: [
      "Balayage",
      "Foils",
      "Blonding",
      "Colour correction",
      "Vivids",
      "Grey blending",
      "Toning",
    ],
  },
  {
    group: "Cutting & styling",
    items: [
      "Precision cutting",
      "Layered cuts",
      "Curly cuts",
      "Men's cuts",
      "Bridal & updos",
      "Blow-dry styling",
    ],
  },
  {
    group: "Barbering",
    items: ["Skin fades", "Beard sculpting", "Hot towel shaves", "Scissor-over-comb"],
  },
  { group: "Treatments", items: ["Extensions", "Keratin smoothing", "Perms", "Scalp treatments"] },
  {
    group: "Brows & lashes",
    items: [
      "Brow lamination",
      "Brow shaping",
      "Henna brows",
      "Lash lift",
      "Classic lashes",
      "Volume lashes",
    ],
  },
  { group: "Nails", items: ["Gel", "BIAB", "Acrylics", "Nail art", "Pedicures"] },
  {
    group: "Skin & body",
    items: ["Facials", "Skin needling", "Chemical peels", "LED", "Waxing", "Spray tan", "Massage"],
  },
  { group: "Makeup", items: ["Bridal makeup", "Editorial makeup", "Special effects"] },
  {
    group: "Salon",
    items: ["Reception", "Retail", "Social media", "Team leadership", "Education"],
  },
] as const;

export const WEEKDAYS = [
  { value: "mon", label: "Mon" },
  { value: "tue", label: "Tue" },
  { value: "wed", label: "Wed" },
  { value: "thu", label: "Thu" },
  { value: "fri", label: "Fri" },
  { value: "sat", label: "Sat" },
  { value: "sun", label: "Sun" },
] as const;
export type Weekday = (typeof WEEKDAYS)[number]["value"];
export const WEEKDAY_VALUES = WEEKDAYS.map((d) => d.value) as [Weekday, ...Weekday[]];

export const PROFILE_LIMITS = {
  portfolio: 24,
  specialties: 20,
  brands: 15,
  experience: 15,
  education: 10,
  /** Endorsements shown on a profile at once. */
  endorsements: 5,
  /** Endorsements asked for and not yet written. */
  endorsementRequests: 10,
} as const;

/** Who can see a job seeker's profile (D-13). */
export const PROFILE_VISIBILITY = [
  {
    value: "public",
    label: "Public",
    // Salons can't search profiles yet (launch, 2026-12-03): say "will", not "can".
    description: "Salons will be able to find you, and anyone with your link can see your profile.",
  },
  {
    value: "salons",
    label: "Salons only",
    description: "Salons will be able to find you. Your share link is turned off.",
  },
  {
    value: "hidden",
    label: "Hidden",
    description: "No one can find you. A salon sees your profile only when you apply to it.",
  },
] as const;
export type ProfileVisibility = (typeof PROFILE_VISIBILITY)[number]["value"];
export const PROFILE_VISIBILITY_VALUES = PROFILE_VISIBILITY.map((v) => v.value) as [
  ProfileVisibility,
  ...ProfileVisibility[],
];

/** How salons may contact a job seeker (D-13). */
export const CONTACT_BY = [
  // `email` is "Messages" since D-19: salons write in the conversation, which is emailed and pushed.
  { value: "both", label: "Messages and phone" },
  { value: "email", label: "Messages only" },
  { value: "phone", label: "Phone only" },
] as const;
export type ContactBy = (typeof CONTACT_BY)[number]["value"];
export const CONTACT_BY_VALUES = CONTACT_BY.map((v) => v.value) as [ContactBy, ...ContactBy[]];

/** How a job seeker's share page looks (D-60). The first is the default. */
export const SHARE_PAGE_STYLES = [
  {
    value: "editorial",
    label: "Editorial",
    description:
      "Your photo and name centred at the top, then your work, story and references, like a magazine profile.",
  },
  {
    value: "card",
    label: "Profile card",
    description: "Your details in a card beside your work: quick for salons to scan.",
  },
  {
    value: "lookbook",
    label: "Lookbook",
    description: "Your best work up front on a dark background, then a classic résumé.",
  },
] as const;
export type SharePageStyle = (typeof SHARE_PAGE_STYLES)[number]["value"];
export const SHARE_PAGE_STYLE_VALUES = SHARE_PAGE_STYLES.map((s) => s.value) as [
  SharePageStyle,
  ...SharePageStyle[],
];

/**
 * What a person can choose to hear about, by push and by email (D-15). Sign-in and security
 * notices, and salons' notices about their salon, always go.
 */
/**
 * What people can switch push and email on or off for (D-15), by `side`: a job seeker's, or a salon
 * team's (D-20), each shown on its side of the app. Notices about a salon itself (team, claims) and
 * sign-in and security always go.
 */
export const NOTIFICATION_TOPICS = [
  {
    value: "messages",
    side: "seeker",
    label: "Messages from salons",
    description: "A salon writes to you.",
  },
  {
    value: "applications",
    side: "seeker",
    label: "Your applications",
    description: "A salon moves one of your applications along.",
  },
  {
    value: "account",
    side: "seeker",
    label: "Verification and endorsements",
    description: "A check is decided, or someone endorses you.",
  },
  {
    // Push only: there is no email for it, so the app shows no email switch (D-48).
    value: "new_jobs",
    side: "seeker",
    label: "New jobs near you",
    description: "A salon within your travel distance posts a job in one of your roles.",
  },
  {
    value: "applicants",
    side: "salon",
    label: "New applicants",
    description: "Someone applies for one of your jobs.",
  },
  {
    value: "replies",
    side: "salon",
    label: "Replies from job seekers",
    description: "Someone writes back to one of your salons.",
  },
] as const;
export type NotificationSide = (typeof NOTIFICATION_TOPICS)[number]["side"];
export type NotificationTopic = (typeof NOTIFICATION_TOPICS)[number]["value"];
export const NOTIFICATION_TOPIC_VALUES = NOTIFICATION_TOPICS.map((t) => t.value) as [
  NotificationTopic,
  ...NotificationTopic[],
];

/** Topics that only ever go by push: there's no email to switch on or off (D-48). */
export const PUSH_ONLY_TOPICS: readonly NotificationTopic[] = ["new_jobs"];

/**
 * New-job pushes (D-48): how far a job may be from someone who gave no travel distance, the least
 * any distance counts as (suburb centres are a couple of kilometres out), and the most people one
 * job is pushed to.
 */
export const NEW_JOB_ALERTS = { defaultKm: 25, minKm: 5, maxPeople: 500 } as const;

/**
 * The capital cities, for a job search by city name: `q=sydney` also finds jobs within `km` of
 * the city's centre, whatever their suburb is called. The radius is roughly the built-up area.
 */
export const CAPITAL_CITIES = [
  { name: "Sydney", state: "NSW", latitude: -33.8688, longitude: 151.2093, km: 50 },
  { name: "Melbourne", state: "VIC", latitude: -37.8136, longitude: 144.9631, km: 50 },
  { name: "Brisbane", state: "QLD", latitude: -27.4698, longitude: 153.0251, km: 40 },
  { name: "Perth", state: "WA", latitude: -31.9523, longitude: 115.8613, km: 45 },
  { name: "Adelaide", state: "SA", latitude: -34.9285, longitude: 138.6007, km: 35 },
  { name: "Canberra", state: "ACT", latitude: -35.2809, longitude: 149.13, km: 25 },
  { name: "Hobart", state: "TAS", latitude: -42.8821, longitude: 147.3272, km: 25 },
  { name: "Darwin", state: "NT", latitude: -12.4634, longitude: 130.8456, km: 25 },
] as const;

/** How a referee knows the job seeker. */
export const ENDORSEMENT_RELATIONSHIPS = [
  { value: "managed", label: "Managed them" },
  { value: "worked_with", label: "Worked with them" },
  { value: "trained", label: "Trained or taught them" },
  { value: "client", label: "Was their client" },
] as const;
export type EndorsementRelationship = (typeof ENDORSEMENT_RELATIONSHIPS)[number]["value"];
export const ENDORSEMENT_RELATIONSHIP_VALUES = ENDORSEMENT_RELATIONSHIPS.map((r) => r.value) as [
  EndorsementRelationship,
  ...EndorsementRelationship[],
];

/**
 * A salon's quick replies to an applicant (D-17), to edit before sending. `{firstName}`, `{job}`
 * and `{salon}` are filled in.
 */
export const QUICK_REPLIES = [
  {
    value: "interview",
    label: "Invite to an interview",
    text: "Hi {firstName}, thanks for applying for {job}. We'd love to meet you for an interview. When suits you this week?",
  },
  {
    value: "trial",
    label: "Invite to a trial",
    text: "Hi {firstName}, thanks for applying for {job}. We'd like to invite you in for a paid trial. Which days could you do?",
  },
  {
    value: "more",
    label: "Ask for more",
    text: "Hi {firstName}, thanks for applying for {job}. Could you tell us a bit more about your experience, and send a few photos of your recent work?",
  },
  {
    value: "decline",
    label: "Not this time",
    text: "Hi {firstName}, thank you for applying for {job}. We've decided not to go ahead this time, but we wish you all the best. {salon}",
  },
] as const;
export type QuickReply = (typeof QUICK_REPLIES)[number]["value"];

/** How a salon can order its applicants (D-17). */
export const APPLICANT_SORTS = [
  { value: "newest", label: "Newest first" },
  { value: "oldest", label: "Oldest first" },
  { value: "experience", label: "Most experienced" },
  { value: "message", label: "Latest message" },
] as const;
export type ApplicantSort = (typeof APPLICANT_SORTS)[number]["value"];
export const APPLICANT_SORT_VALUES = APPLICANT_SORTS.map((s) => s.value) as [
  ApplicantSort,
  ...ApplicantSort[],
];

/** Keeping salons' contact with job seekers useful and spam-free (D-13). Per salon, per day. */
export const CONTACT_LIMITS = {
  /** People a salon writes to cold (not applied, not replied) a day (D-19). */
  messagesPerDay: 25,
  phoneRevealsPerDay: 50,
  /** Messages from one salon to the same person a day, while it's cold. */
  messagesPerPersonPerDay: 1,
  /** Messages one person can send an hour, across their conversations: each one notifies someone. */
  messagesPerHour: 60,
  /** Team invites a salon can email a day. */
  invitesPerDay: 20,
  /** Listings one account can start a claim on a day: each emails a business. */
  claimsPerDay: 5,
  /**
   * Wrong guesses at a listing's email or number (D-36) a day, on one listing from anyone and
   * from one IP address on any listing: past either, claiming by code stops for the day, so the
   * masked hint can't be guessed out from many accounts.
   */
  wrongClaimGuessesPerListing: 5,
  wrongClaimGuessesPerIp: 10,
  /** Notices by text to one mobile (accounts with no email), an hour and a day. */
  smsNoticesPerHour: 5,
  smsNoticesPerDay: 15,
  /** Endorsement requests a job seeker can send. */
  endorsementRequestsPerDay: 5,
  endorsementLinkDays: 30,
  /** Times a day a waiting endorsement request can be sent to its referee again. */
  endorsementResendsPerDay: 1,
  /** Hours between headlines and abouts written with AI for one job seeker: each one costs (D-26). */
  aboutDraftEveryHours: 24,
  /** Catch-ups of a conversation someone on a salon's team can have written with AI a day: each one costs. */
  conversationSummariesPerDay: 20,
  /** And for a whole salon's team together, so a big team can't run up the bill (B-5). */
  conversationSummariesPerSalonPerDay: 60,
  /** Written messages before a conversation is worth a catch-up: fewer, it's quicker to read. */
  catchUpFirstAfterMessages: 8,
  /** Written messages since the last catch-up before another: it'd say the same again. */
  catchUpAgainAfterMessages: 6,
} as const;

/**
 * What a report is about (D-28, D-81): a salon's messages, one of its job ads or its page, or a
 * job seeker reported by a salon.
 */
export const REPORT_ABOUT = ["messages", "job", "salon", "job_seeker"] as const;
export type ReportAbout = (typeof REPORT_ABOUT)[number];

/**
 * Why someone reports something to staff (D-28). Staff see the label; the person reporting picks
 * from those for what it's `about` (`reportReasonsFor`), with their own words for `other`.
 */
export const REPORT_REASONS = [
  { value: "spam", label: "Spam or advertising", about: REPORT_ABOUT },
  { value: "scam", label: "A scam, or asking for money or personal details", about: REPORT_ABOUT },
  {
    value: "harassment",
    label: "Harassment or inappropriate messages",
    about: ["messages", "job_seeker"],
  },
  {
    value: "offensive",
    label: "Offensive or sexual words or photos",
    about: ["job", "salon", "job_seeker"],
  },
  { value: "discrimination", label: "Discrimination", about: ["messages", "job", "salon"] },
  { value: "not_a_job", label: "Not a real job or salon", about: ["messages", "job", "salon"] },
  { value: "fake_person", label: "Not who they say they are", about: ["job_seeker"] },
  { value: "other", label: "Something else", about: REPORT_ABOUT },
] as const satisfies readonly { value: string; label: string; about: readonly ReportAbout[] }[];
export type ReportReason = (typeof REPORT_REASONS)[number]["value"];
export const REPORT_REASON_VALUES = REPORT_REASONS.map((r) => r.value) as [
  ReportReason,
  ...ReportReason[],
];

/** The reasons to choose from for a report about this. */
export const reportReasonsFor = (about: ReportAbout) =>
  REPORT_REASONS.filter((r) => (r.about as readonly ReportAbout[]).includes(about));

/** What staff decided about a report: they acted on it (warned, suspended…) or it needed nothing. */
export const REPORT_OUTCOMES = ["actioned", "dismissed"] as const;
export type ReportOutcome = (typeof REPORT_OUTCOMES)[number];

/** Reports one person may send in a day (D-28), so the queue can't be flooded. */
export const REPORTS_PER_DAY = 10;

/**
 * What someone writes to us about on the contact form (D-66), on the website and in the app. The
 * website opens the form with one chosen from `?contact=<value>`.
 */
export const CONTACT_SUBJECTS = [
  { value: "job_seeker", label: "Looking for work" },
  { value: "salon", label: "Hiring for a salon" },
  { value: "billing", label: "Billing and payments" },
  { value: "volume_pricing", label: "Volume pricing" },
  { value: "claiming", label: "Claiming a salon" },
  { value: "problem", label: "Reporting a problem" },
  { value: "other", label: "Other" },
] as const;
export type ContactSubject = (typeof CONTACT_SUBJECTS)[number]["value"];
export const CONTACT_SUBJECT_VALUES = CONTACT_SUBJECTS.map((s) => s.value) as [
  ContactSubject,
  ...ContactSubject[],
];

/** How someone on the contact form would like us to get back to them (D-66). */
export const CONTACT_PREFERENCES = [
  { value: "email", label: "Email" },
  { value: "phone", label: "Phone" },
] as const;
export type ContactPreference = (typeof CONTACT_PREFERENCES)[number]["value"];
export const CONTACT_PREFERENCE_VALUES = CONTACT_PREFERENCES.map((p) => p.value) as [
  ContactPreference,
  ...ContactPreference[],
];

/**
 * The contact form (D-66): messages from one IP address, and from one sender (a signed-in
 * account, else the email or phone they give), an hour and a day. Each one emails our inbox.
 */
export const CONTACT_FORM_LIMITS = {
  perIpPerHour: 10,
  perIpPerDay: 30,
  perSenderPerHour: 3,
  perSenderPerDay: 10,
  /** The longest message, in characters. */
  messageMax: 3000,
} as const;

/**
 * Site-wide switches staff turn on and off in the admin portal (D-29), with what each is when
 * nobody has set it. Stored in `site_settings`; the API reports them as `features` on `GET /v1/me`
 * and at `GET /v1/site/features`.
 */
export interface SiteSettings {
  /**
   * The optional ID check, done as `idCheckMethod` says. Off: the website and app don't offer it,
   * it leaves profile strength, the privacy policy leaves it out, and deployed the API won't start
   * one. Off at launch (Matt, 2026-12-03).
   */
  idCheck: boolean;
  /**
   * How the ID check is done while it's offered (D-80): `manual`, a photo of their ID and a selfie
   * holding it that staff look at, or `vericheck` (D-25). Manual until Vericheck is ready (Matt,
   * 2026-12-21).
   */
  idCheckMethod: IdCheckMethod;
  /**
   * Every salon publishes jobs free (D-32). On until Matt starts charging; off, a job needs a
   * listing credit (or a free period staff gave the salon).
   */
  freeListings: boolean;
  /**
   * A job listing (a credit that publishes a job for `PRICING.listingDurationDays`), in Australian
   * cents, GST included (D-65). A change applies to checkouts started after it.
   */
  listingPriceCents: number;
  /** Featuring a live job for the rest of its listing, in Australian cents, GST included (D-65). */
  featuredPriceCents: number;
}

/** How the ID check is done (D-80): photos staff look at, or Vericheck (D-25). */
export const ID_CHECK_METHODS = ["manual", "vericheck"] as const;
export type IdCheckMethod = (typeof ID_CHECK_METHODS)[number];

export const SITE_SETTING_DEFAULTS: SiteSettings = {
  idCheck: false,
  idCheckMethod: "manual",
  freeListings: true,
  listingPriceCents: 4900,
  featuredPriceCents: 2900,
};
export const SITE_SETTING_KEYS = Object.keys(SITE_SETTING_DEFAULTS) as (keyof SiteSettings)[];
