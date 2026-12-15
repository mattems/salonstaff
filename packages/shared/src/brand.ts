/** Everything user-visible that carries the name reads it from here. */
export const BRAND = {
  name: "Salon Staff",
  /** Lowercase, no spaces: cookie prefixes and the like. */
  slug: "salonstaff",
  domain: "salonstaff.com.au",
  supportEmail: "support@salonstaff.com.au",
  /** The company that runs it: Salon Staff is its registered business name. */
  company: "Studio 372 Pty Ltd",
  abn: "12 143 221 514",
  acn: "143 221 514",
} as const;

/** People who sign up by mobile get an address at this domain until they add a real one. */
export const PHONE_EMAIL_DOMAIN = `phone.${BRAND.slug}.invalid`;
/** Whether an account's email is only the stand-in from a mobile sign-up. */
export const isStandInEmail = (email: string) => email.endsWith(`@${PHONE_EMAIL_DOMAIN}`);
