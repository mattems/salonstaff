/** No contact details in a job ad (D-54). */
/** What kind of contact detail a job ad has in it. */
export type ContactDetailKind = "email" | "phone" | "link" | "social";

/** What the salon is told, by kind: people apply through Salon Staff, so the ad has none. */
export const CONTACT_DETAIL_MESSAGES: Record<ContactDetailKind, string> = {
  email: "Take out the email address: people apply through Salon Staff",
  phone: "Take out the phone number: people apply through Salon Staff",
  link: "Take out the link: people apply through Salon Staff",
  social: "Take out the social media handle: people apply through Salon Staff",
};

const EMAIL =
  /[a-z0-9._%+-]+\s*(?:@|\(at\)|\[at\])\s*[a-z0-9-]+(?:\s*(?:\.|\(dot\)|\[dot\])\s*[a-z]{2,})+/i;
const WEB = /\b(?:https?:\/\/|www\.)\S+/i;
const DOMAIN =
  /\b[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:com|net|org|biz|info|io|co|me|app|link|ly|au|nz|shop|salon|beauty|hair|store|site|online|xyz)\b/i;
const HANDLE = /(?:^|[^\w.@])@[a-z0-9._]{2,}/i;
const PLATFORM_HANDLE =
  /\b(?:instagram|insta|ig|tiktok|tik tok|facebook|fb|snapchat|snap|whatsapp|wechat|messenger|linkedin)\s*(?::|-|–|—)\s*@?[a-z0-9._]{2,}/i;
/** A run of digits with what people put between them in a number. */
const NUMBER_RUN = /\+?\(?\d[\d\s\-.()]{4,}\d/g;
const YEARS = /^(?:19|20)\d\d(?:19|20)\d\d$/;

/** Whether a run of digits reads as an Australian or NZ phone number. */
function looksLikePhone(run: string, before: string): boolean {
  if (before === "$") return false;
  const digits = run.replace(/\D/g, "");
  if (/^(?:61|64)/.test(digits) && run.trim().startsWith("+")) {
    return digits.length >= 10 && digits.length <= 12;
  }
  if (/^(?:1300|1800)/.test(digits)) return digits.length === 10;
  // The short forms count only written in groups ("13 12 34", "9123 4567"), not as one run of
  // digits, which is more often a reference number.
  const grouped = /\d[\s\-.]+\d/.test(run);
  if (/^13/.test(digits) && digits.length === 6) return grouped;
  if (digits.startsWith("0")) return digits.length >= 9 && digits.length <= 10;
  if (/^61[2-478]/.test(digits)) return digits.length === 11;
  // A landline without its area code, but not a range of years ("2019-2020").
  return grouped && digits.length === 8 && /^[2-9]/.test(digits) && !YEARS.test(digits);
}

/**
 * The first contact detail in a job ad's words, or null: an email address (also "name (at) …"),
 * a phone number, a link or web address, or a social media handle ("@salon", "Instagram: salon").
 * Job seekers apply and talk through Salon Staff (D-13), so an ad has none. Check the plain words
 * (`richTextPlain`), so formatting can't split a number.
 */
export function contactDetailIn(text: string): ContactDetailKind | null {
  if (EMAIL.test(text)) return "email";
  for (const match of text.matchAll(NUMBER_RUN)) {
    const before = text[(match.index ?? 0) - 1] ?? "";
    // The number can be any stretch of the run's groups ("0412 345 678 2024").
    const groups = match[0].split(/[\s\-.]+/).filter(Boolean);
    for (let from = 0; from < groups.length; from++) {
      for (let to = from + 1; to <= groups.length; to++) {
        const run = groups.slice(from, to).join(" ");
        if (looksLikePhone(run, from === 0 ? before : " ")) return "phone";
      }
    }
  }
  if (WEB.test(text) || DOMAIN.test(text)) return "link";
  if (HANDLE.test(text) || PLATFORM_HANDLE.test(text)) return "social";
  return null;
}
