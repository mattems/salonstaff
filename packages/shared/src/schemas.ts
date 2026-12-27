import { z } from "zod";
import {
  ABOUT_STYLE_VALUES,
  AU_STATE_VALUES,
  CONTACT_BY_VALUES,
  CONTACT_FORM_LIMITS,
  CONTACT_PREFERENCE_VALUES,
  CONTACT_SUBJECT_VALUES,
  EMPLOYMENT_TYPE_VALUES,
  ENDORSEMENT_RELATIONSHIP_VALUES,
  JOB_ROLE_VALUE_RE,
  PAY_PERIOD_VALUES,
  PROFILE_LIMITS,
  PROFILE_VISIBILITY_VALUES,
  RIGHT_TO_WORK_BASIS_VALUES,
  RIGHT_TO_WORK_VALUES,
  SALON_APPLICATION_STATUS_VALUES,
  SHARE_PAGE_STYLE_VALUES,
  WEEKDAY_VALUES,
} from "./constants";
import { CONTACT_DETAIL_MESSAGES, contactDetailIn } from "./contact-details";
import { isObjectionable, OBJECTIONABLE_MESSAGE } from "./objectionable";
import { richTextPlain } from "./rich-text";

// Friendlier messages for missing values than Zod's defaults ("expected string, received undefined").
z.config({
  customError: (issue) => {
    if (issue.input === undefined || issue.input === "" || Number.isNaN(issue.input))
      return "Required";
    if (issue.code === "invalid_value") return "Choose an option";
    return undefined;
  },
});

const trimmed = (max: number) => z.string().trim().max(max);
const optionalText = (max: number) =>
  trimmed(max)
    .optional()
    .transform((v) => (v ? v : undefined));

/** Text that passes the word filter (D-81): what everyone reads, and what one person is sent. */
const okInPublic = (text: string | null | undefined) =>
  !text || !isObjectionable(richTextPlain(text), "public");
const okInPrivate = (text: string | null | undefined) => !text || !isObjectionable(text, "private");

/** A portfolio photo's caption. */
export const captionSchema = z.string().trim().max(140).refine(okInPublic, OBJECTIONABLE_MESSAGE);

/** A blank form field ("", null, NaN) counts as left out. */
const blankToUndefined = (value: unknown) =>
  value === "" || value === null || (typeof value === "number" && Number.isNaN(value))
    ? undefined
    : value;

/**
 * An optional number that may arrive as a form string. A blank is left out; anything else must
 * be valid. (Not `.catch()`, which would hide mistakes and can't be described in OpenAPI.)
 */
const optionalNumber = <T extends z.ZodType>(schema: T) =>
  z.preprocess(blankToUndefined, schema.optional());

export const postcodeSchema = z
  .string()
  .trim()
  .regex(/^\d{4}$/, "Enter a 4-digit postcode");

// ---------- Auth ----------

/** Normalises an Australian mobile (04xx xxx xxx, +614…, 614…) to E.164 (+614xxxxxxxx), or null. */
export function normaliseAuMobile(input: string): string | null {
  const digits = input.replace(/[^\d+]/g, "");
  const m = digits.match(/^(?:\+?61|0)(4\d{8})$/);
  return m ? `+61${m[1]}` : null;
}

/**
 * Normalises a New Zealand mobile to E.164 (+642…), or null. Only in international form (+64 21…,
 * 64 21…): a leading 0 means an Australian number here, and 02… is also an Australian landline.
 */
export function normaliseNzMobile(input: string): string | null {
  const digits = input.replace(/[^\d+]/g, "");
  const m = digits.match(/^\+?64(2\d{7,9})$/);
  return m ? `+64${m[1]}` : null;
}

/**
 * Normalises the mobile on an account, Australian or New Zealand (both may work in Australia), to
 * E.164, or null. Listings' numbers stay Australian: see `normaliseAuMobile`.
 */
export function normaliseMobile(input: string): string | null {
  return normaliseAuMobile(input) ?? normaliseNzMobile(input);
}

/** Whether an E.164 number can be an account's mobile (Australian or New Zealand). */
export function isAccountMobile(e164: string): boolean {
  return /^\+614\d{8}$/.test(e164) || /^\+642\d{7,9}$/.test(e164);
}

/** What to say when a mobile isn't one an account can have. */
export const MOBILE_HINT = "Enter an Australian mobile (04xx xxx xxx), or a NZ one starting +64";

/**
 * Normalises an Australian landline with an area code (02, 03, 07, 08, or +61 2…) to E.164, or
 * null. 13, 1300 and 1800 numbers aren't landlines: they're routed, often to a menu.
 */
export function normaliseAuLandline(input: string): string | null {
  const digits = input.replace(/[^\d+]/g, "");
  const m = digits.match(/^(?:\+?61|0)([2378]\d{8})$/);
  return m ? `+61${m[1]}` : null;
}

const emailField = z.email("Enter a valid email").trim().toLowerCase();
const phoneField = z
  .string()
  .trim()
  .transform((v, ctx) => {
    const n = normaliseMobile(v);
    if (!n) ctx.addIssue({ code: "custom", message: MOBILE_HINT });
    return n ?? v;
  });

/** Sign in or sign up with a one-time code sent to an email address OR a mobile number. */
export const requestCodeSchema = z
  .object({
    email: emailField.optional(),
    phone: phoneField.optional(),
  })
  .refine((v) => Boolean(v.email) !== Boolean(v.phone), {
    message: "Enter an email or a mobile number",
    path: ["email"],
  });
export type RequestCodeInput = z.infer<typeof requestCodeSchema>;

export const verifyCodeSchema = z
  .object({
    email: emailField.optional(),
    phone: phoneField.optional(),
    code: z
      .string()
      .trim()
      .regex(/^\d{6}$/, "Enter the 6-digit code"),
    /** Mobile clients receive a bearer token instead of a cookie. */
    client: z.enum(["web", "mobile"]).default("web"),
  })
  .refine((v) => Boolean(v.email) !== Boolean(v.phone), {
    message: "Enter an email or a mobile number",
    path: ["email"],
  });
export type VerifyCodeInput = z.infer<typeof verifyCodeSchema>;

/** Changing the account's email: step one sends a code to `email`, step two sends it back. */
export const emailChangeSchema = z.object({ email: emailField.pipe(z.string().max(254)) });
export const emailChangeConfirmSchema = emailChangeSchema.extend({
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, "Enter the 6-digit code"),
});

/** Changing (or adding) the account's mobile: a code by SMS to the new number, then sent back. */
export const mobileChangeSchema = z.object({ phoneNumber: phoneField });
export const mobileChangeConfirmSchema = mobileChangeSchema.extend({
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, "Enter the 6-digit code"),
});

/** Native Google / Apple sign-in from the mobile app: the app sends the provider's ID token. */
export const oauthTokenSchema = z.object({
  provider: z.enum(["google", "apple"]),
  idToken: z.string().min(10).max(8000),
  /** Apple only returns the name on the very first sign-in, so the app passes it along. */
  name: z.string().trim().max(120).optional(),
});
export type OAuthTokenInput = z.infer<typeof oauthTokenSchema>;

// ---------- Job seeker ----------
/** "Write with AI" for the headline and about (D-26). Apps from before the styles send no body. */
export const aboutDraftRequestSchema = z.object({
  style: z.enum(ABOUT_STYLE_VALUES).default("neutral"),
});
export type AboutDraftRequest = z.infer<typeof aboutDraftRequestSchema>;

/**
 * A job role's value (D-72). Roles are kept in the database, so whether it's one we offer is
 * checked by the API; pickers only offer the roles from `GET /v1/site/job-roles`.
 */
export const jobRoleValueSchema = z
  .string()
  .regex(JOB_ROLE_VALUE_RE, "Choose a role from the list");

export const seekerProfileSchema = z.object({
  firstName: trimmed(60).min(1, "Required"),
  lastName: trimmed(60).min(1, "Required"),
  headline: optionalText(120).refine(okInPublic, OBJECTIONABLE_MESSAGE),
  about: optionalText(2000).refine(okInPublic, OBJECTIONABLE_MESSAGE),
  suburb: trimmed(80).min(1, "Required"),
  state: z.enum(AU_STATE_VALUES),
  postcode: postcodeSchema,
  roles: z.array(jobRoleValueSchema).min(1, "Pick at least one role").max(6),
  yearsExperience: z.coerce.number().int().min(0).max(60),
  instagram: optionalText(60),
  tiktok: optionalText(60),
  rightToWork: z.enum(RIGHT_TO_WORK_VALUES),
  openToWork: z.boolean().default(true),
});
export type SeekerProfileInput = z.infer<typeof seekerProfileSchema>;

/**
 * A citizen's or permanent resident's right to work, for staff to check. A visa is checked with
 * My VEVO instead (D-08): `POST /v1/me/checks/right-to-work/my-vevo`.
 */
export const rightToWorkSchema = z.object({
  basis: z.enum(RIGHT_TO_WORK_BASIS_VALUES),
});
export type RightToWorkInput = z.infer<typeof rightToWorkSchema>;

const tag = z.string().trim().min(1).max(40);
const month = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Use YYYY-MM");

/** Skills & availability section of the profile. */
export const profileDetailsSchema = z.object({
  specialties: z.array(tag).max(PROFILE_LIMITS.specialties).default([]),
  brands: z.array(tag).max(PROFILE_LIMITS.brands).default([]),
  availableDays: z.array(z.enum(WEEKDAY_VALUES)).default([]),
  employmentTypes: z.array(z.enum(EMPLOYMENT_TYPE_VALUES)).default([]),
  availableFrom: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional()
    .or(z.literal("").transform(() => undefined)),
  travelKm: optionalNumber(z.coerce.number().int().min(0).max(500)),
  /** The least they'd take, per `payPeriod`. Left out: not saying. */
  payMin: optionalNumber(z.coerce.number().min(1, "Enter an amount").max(500000)),
  payPeriod: z.enum(PAY_PERIOD_VALUES).default("hour"),
});
export type ProfileDetailsInput = z.infer<typeof profileDetailsSchema>;

export const experienceSchema = z
  .object({
    salonName: z.string().trim().min(1, "Required").max(120),
    title: z.string().trim().min(1, "Required").max(120).refine(okInPublic, OBJECTIONABLE_MESSAGE),
    location: z
      .string()
      .trim()
      .max(120)
      .optional()
      .transform((v) => v || undefined),
    startMonth: month,
    endMonth: month.optional().or(z.literal("").transform(() => undefined)),
    description: z
      .string()
      .trim()
      .max(1000)
      .refine(okInPublic, OBJECTIONABLE_MESSAGE)
      .optional()
      .transform((v) => v || undefined),
  })
  .refine((v) => !v.endMonth || v.endMonth >= v.startMonth, {
    message: "End must be after start",
    path: ["endMonth"],
  });
export type ExperienceInput = z.infer<typeof experienceSchema>;

export const educationSchema = z.object({
  qualification: z.string().trim().min(1, "Required").max(120),
  /** Where they studied; optional (a short course, or not remembered). */
  institution: optionalText(120),
  year: optionalNumber(z.coerce.number().int().min(1960).max(2100)),
});
export type EducationInput = z.infer<typeof educationSchema>;

/**
 * The contact form (D-66), from the website or the app, to our support inbox. An email or a phone
 * (or both), and how they'd like us to reply, which must be one they gave. A phone is an
 * Australian or NZ mobile or an Australian landline, made E.164.
 */
export const contactMessageSchema = z
  .object({
    subject: z.enum(CONTACT_SUBJECT_VALUES),
    name: trimmed(100).min(1, "Required"),
    email: z.preprocess(blankToUndefined, emailField.pipe(z.string().max(254)).optional()),
    phone: z.preprocess(
      blankToUndefined,
      z
        .string()
        .trim()
        .max(30)
        .transform((v, ctx) => {
          const n = normaliseMobile(v) ?? normaliseAuLandline(v);
          if (!n) ctx.addIssue({ code: "custom", message: "Enter an Australian phone number" });
          return n ?? v;
        })
        .optional(),
    ),
    preferredContact: z.enum(CONTACT_PREFERENCE_VALUES),
    message: trimmed(CONTACT_FORM_LIMITS.messageMax).min(
      10,
      "Tell us a little more (at least 10 characters)",
    ),
    /** Where they wrote from: a page's path on the website, a screen in the app. */
    page: optionalText(200),
  })
  .superRefine(
    (v, ctx) => {
      if (!v.email && !v.phone) {
        ctx.addIssue({
          code: "custom",
          message: "Enter an email or a phone number",
          path: ["email"],
        });
      } else if (v.preferredContact === "email" && !v.email) {
        ctx.addIssue({
          code: "custom",
          message: "Enter your email, or choose phone",
          path: ["email"],
        });
      } else if (v.preferredContact === "phone" && !v.phone) {
        ctx.addIssue({
          code: "custom",
          message: "Enter your phone number, or choose email",
          path: ["phone"],
        });
      }
    },
    // Alongside the other fields' messages, as soon as these three are good themselves.
    {
      when: (payload) =>
        typeof payload.value === "object" &&
        payload.value !== null &&
        !payload.issues.some((issue) =>
          ["email", "phone", "preferredContact"].includes(String(issue.path?.[0])),
        ),
    },
  );
export type ContactMessageInput = z.infer<typeof contactMessageSchema>;

/**
 * Who sees the profile, how salons may contact them (D-13) and how their share page looks (D-60).
 * Send only what changes.
 */
export const profileSettingsSchema = z.object({
  visibility: z.enum(PROFILE_VISIBILITY_VALUES).optional(),
  contactBy: z.enum(CONTACT_BY_VALUES).optional(),
  shareStyle: z.enum(SHARE_PAGE_STYLE_VALUES).optional(),
});
export type ProfileSettingsInput = z.infer<typeof profileSettingsSchema>;

/** Push and email, on or off, for each notification topic. Every topic is on until switched off. */
const channels = z.object({ push: z.boolean(), email: z.boolean() });
/**
 * Every topic's channels. The salon team's (D-20) may be left out, by an app from before they
 * existed: those are then left as they were.
 */
export const notificationPreferencesSchema = z.object({
  messages: channels,
  applications: channels,
  account: channels,
  /** New jobs near you (D-48): push only. Left out by an app from before it. */
  new_jobs: channels.optional(),
  applicants: channels.optional(),
  replies: channels.optional(),
});
export type NotificationPreferences = z.infer<typeof notificationPreferencesSchema>;

/** Asking someone for an endorsement: they get an email with a one-time link. */
export const endorsementRequestSchema = z.object({
  refereeName: trimmed(80).min(1, "Required"),
  refereeEmail: emailField.pipe(z.string().max(254)),
  /** A line from the job seeker, included in the email. */
  note: optionalText(300).refine(okInPrivate, OBJECTIONABLE_MESSAGE),
});
export type EndorsementRequestInput = z.infer<typeof endorsementRequestSchema>;

/** What a referee writes through their link. */
export const endorsementSchema = z
  .object({
    name: trimmed(80).min(1, "Required"),
    /** Their own role, e.g. "Salon owner". */
    title: trimmed(80).min(1, "Required"),
    /** Where they worked together (or where the referee works). */
    salonName: trimmed(120).min(1, "Required"),
    relationship: z.enum(ENDORSEMENT_RELATIONSHIP_VALUES),
    body: trimmed(1000)
      .min(40, "Write at least a couple of sentences (40 characters)")
      .refine(okInPublic, OBJECTIONABLE_MESSAGE),
    /** Salons the job seeker applies to may contact them, by `phone` (required then) or email. */
    contactOk: z.boolean().default(false),
    /**
     * When they're on a salon's team on Salon Staff: show that salon (linked) with the
     * endorsement. Off unless they choose it, so writing one doesn't say where they work.
     */
    showSalon: z.boolean().default(false),
    phone: z
      .string()
      .trim()
      .optional()
      .transform((v, ctx) => {
        if (!v) return undefined;
        const digits = v.replace(/[^\d+]/g, "");
        if (!/^(\+?61|0)\d{9}$/.test(digits)) {
          ctx.addIssue({ code: "custom", message: "Enter an Australian phone number" });
        }
        return digits;
      }),
  })
  // Salons reach a referee who's happy to be contacted by phone: a box ticked with no number left
  // them nothing to call (a referee's feedback, 2026-12-20).
  .refine((v) => !v.contactOk || Boolean(v.phone), {
    path: ["phone"],
    message: "Add your phone so salons can contact you",
  });
export type EndorsementInput = z.infer<typeof endorsementSchema>;

/** A salon's message to a job seeker, emailed with reply-to the sender (D-13). */
/** A message in the conversation between a salon and a job seeker (D-19). */
export const conversationMessageSchema = z.object({
  body: trimmed(2000).min(1, "Write a message").refine(okInPrivate, OBJECTIONABLE_MESSAGE),
  /** The application it's about (`app_…`), if any: one between the two of you. */
  applicationId: z.string().trim().max(40).optional(),
});
export type ConversationMessageInput = z.infer<typeof conversationMessageSchema>;

export const applySchema = z.object({
  coverNote: optionalText(1500).refine(okInPrivate, OBJECTIONABLE_MESSAGE),
  /** They confirm they live in Australia and have the right to work here (D-08): the apply form's tick box. */
  confirmsWorkRights: z.literal(true, {
    error: "Confirm you live in Australia and have the right to work here",
  }),
});
export type ApplyInput = z.infer<typeof applySchema>;

// ---------- Job feed ----------
export const jobFiltersSchema = z.object({
  q: optionalText(100),
  role: jobRoleValueSchema.optional().catch(undefined),
  state: z.enum(AU_STATE_VALUES).optional().catch(undefined),
  type: z.enum(EMPLOYMENT_TYPE_VALUES).optional().catch(undefined),
  page: z.coerce.number().int().min(1).max(500).default(1).catch(1),
});
export type JobFilters = z.infer<typeof jobFiltersSchema>;

// ---------- Employer ----------
/**
 * A website as someone typed it ("fade.com.au", "https://fade.com.au/book"), as a full http(s)
 * address, or null when it isn't one. It's shown as a link, so nothing else (`javascript:`,
 * `data:`) may ever be stored.
 */
export function webAddress(value: string): string | null {
  const text = value.trim();
  if (!text) return null;
  try {
    const url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(text) ? text : `https://${text}`);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    if (!url.hostname.includes(".") || url.username || url.password) return null;
    // No trailing slash on a bare site: "https://fade.com.au", as people write it.
    return url.pathname === "/" && !url.search && !url.hash ? url.origin : url.toString();
  } catch {
    return null;
  }
}

const NOT_A_WEBSITE = "Enter a web address, like https://yoursalon.com.au";

export const salonSchema = z.object({
  name: trimmed(120).min(2, "Required").refine(okInPublic, OBJECTIONABLE_MESSAGE),
  abn: z
    .string()
    .transform((v) => v.replace(/\s+/g, ""))
    .pipe(z.string().regex(/^\d{11}$/, "ABN must be 11 digits")),
  contactName: trimmed(120).min(1, "Required"),
  phone: trimmed(20).min(8, "Required"),
  website: optionalText(200)
    .refine((v) => !v || webAddress(v) !== null, NOT_A_WEBSITE)
    .transform((v) => (v ? (webAddress(v) ?? undefined) : v)),
  instagram: optionalText(60),
  tiktok: optionalText(60),
  suburb: trimmed(80).min(1, "Required"),
  state: z.enum(AU_STATE_VALUES),
  postcode: postcodeSchema,
  about: optionalText(2000).refine(okInPublic, OBJECTIONABLE_MESSAGE),
});
export type SalonInput = z.infer<typeof salonSchema>;

/** Optional text that a change can clear: blank or null means "remove it", left out means "keep it". */
const clearableText = (max: number) =>
  trimmed(max)
    .nullable()
    .optional()
    .transform((v) => (v === undefined ? undefined : v || null));

/** Changing a salon: send only what changes. A blank website, Instagram, TikTok or about clears it. */
export const salonUpdateSchema = salonSchema.partial().extend({
  website: clearableText(200)
    .refine((v) => !v || webAddress(v) !== null, NOT_A_WEBSITE)
    .transform((v) => (v ? webAddress(v) : v)),
  instagram: clearableText(60),
  tiktok: clearableText(60),
  about: clearableText(2000).refine(okInPublic, OBJECTIONABLE_MESSAGE),
  /** Off: no page of its own, in the directory or anywhere; its jobs still show (D-38). */
  listed: z.boolean().optional(),
});
export type SalonUpdate = z.infer<typeof salonUpdateSchema>;

export const jobInputSchema = z
  .object({
    title: trimmed(120).min(4, "Add a job title"),
    role: jobRoleValueSchema,
    employmentType: z.enum(EMPLOYMENT_TYPE_VALUES),
    payMin: optionalNumber(z.coerce.number().min(0).max(500000)),
    payMax: optionalNumber(z.coerce.number().min(0).max(500000)),
    payPeriod: z.enum(PAY_PERIOD_VALUES).default("hour"),
    /** Keep the pay from job seekers (D-33): the salon still sees it. */
    hidePay: z.boolean().default(false),
    /** The least experience wanted, in whole years (D-35). Left out: none asked for. */
    minYearsExperience: optionalNumber(
      z.coerce
        .number()
        .int("Whole years")
        .min(1, "At least 1 year, or leave it blank")
        .max(40, "At most 40 years"),
    ),
    /** Keep the minimum from job seekers (D-35): the salon still sees it. */
    hideMinYearsExperience: z.boolean().default(false),
    /** The ad links to the salon's page, and lists its other live jobs (D-34). */
    showSalonLink: z.boolean().default(true),
    showOtherJobs: z.boolean().default(true),
    suburb: trimmed(80).min(1, "Required"),
    state: z.enum(AU_STATE_VALUES),
    postcode: postcodeSchema,
    description: trimmed(8000).min(40, "Describe the role (at least 40 characters)"),
    requirements: optionalText(3000),
    requireQualification: z.boolean().default(false),
  })
  .refine((v) => !v.payMin || !v.payMax || v.payMax >= v.payMin, {
    message: "Pay to can't be less than pay from",
    path: ["payMax"],
  })
  // No phone numbers, emails, links or handles (D-54): people apply through Salon Staff.
  .superRefine((v, ctx) => {
    for (const field of ["title", "description", "requirements"] as const) {
      const text = v[field];
      const kind = text ? contactDetailIn(richTextPlain(text)) : null;
      if (kind)
        ctx.addIssue({ code: "custom", message: CONTACT_DETAIL_MESSAGES[kind], path: [field] });
      // And no offensive language (D-81).
      else if (!okInPublic(text))
        ctx.addIssue({ code: "custom", message: OBJECTIONABLE_MESSAGE, path: [field] });
    }
  });
export type JobInput = z.infer<typeof jobInputSchema>;

export const applicationStatusSchema = z.object({
  status: z.enum(SALON_APPLICATION_STATUS_VALUES),
  /** Tell the applicant (D-51). Left out: yes for a status in `NOTIFIED_APPLICATION_STATUSES`. */
  notify: z.boolean().optional(),
  /** A message sent with the change, in the conversation; only when they're told. */
  message: trimmed(2000).refine(okInPrivate, OBJECTIONABLE_MESSAGE).optional(),
  /** Close the conversation with them, so they can't write back (D-51). */
  closeConversation: z.boolean().optional(),
});
