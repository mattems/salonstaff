import { describe, expect, it } from "vitest";
import { formatYearsWanted } from "./constants";
import {
  applySchema,
  contactMessageSchema,
  endorsementSchema,
  isAccountMobile,
  jobInputSchema,
  normaliseMobile,
} from "./schemas";

describe("normaliseMobile", () => {
  it.each([
    ["0412 345 678", "+61412345678"],
    ["+61 412 345 678", "+61412345678"],
    ["61412345678", "+61412345678"],
    ["+64 21 123 456", "+6421123456"],
    ["+64 27 123 4567", "+64271234567"],
    ["64 22 1234 5678", "+642212345678"],
    // A leading 0 is Australian: 02… is a Sydney landline, not a NZ mobile.
    ["021 123 456", null],
    ["02 9876 5432", null],
    ["+64 9 123 4567", null],
    ["+44 7700 900123", null],
  ])("%s → %s", (input, expected) => expect(normaliseMobile(input)).toBe(expected));

  it("only accepts what it makes as an account's mobile", () => {
    expect(isAccountMobile("+61412345678")).toBe(true);
    expect(isAccountMobile("+64271234567")).toBe(true);
    expect(isAccountMobile("+61298765432")).toBe(false);
    expect(isAccountMobile("+6491234567")).toBe(false);
  });
});

describe("applySchema", () => {
  it("needs the work-rights tick box", () => {
    expect(applySchema.safeParse({}).success).toBe(false);
    expect(applySchema.safeParse({ confirmsWorkRights: false }).success).toBe(false);
    expect(applySchema.safeParse({ confirmsWorkRights: true }).success).toBe(true);
  });
});

describe("contactMessageSchema (D-66)", () => {
  const base = {
    subject: "billing",
    name: "Sam Lee",
    preferredContact: "email",
    message: "How do I get an invoice for last month?",
  };
  const issue = (input: Record<string, unknown>) => {
    const result = contactMessageSchema.safeParse({ ...base, ...input });
    return result.success
      ? null
      : `${result.error.issues[0]?.path.join(".")}: ${result.error.issues[0]?.message}`;
  };

  it.each<[Record<string, unknown>, string | null]>([
    [{ email: "sam@example.test" }, null],
    [{ email: "", phone: "" }, "email: Enter an email or a phone number"],
    [{ phone: "0412 345 678" }, "email: Enter your email, or choose phone"],
    [{ phone: "0412 345 678", preferredContact: "phone" }, null],
    [
      { email: "sam@example.test", preferredContact: "phone" },
      "phone: Enter your phone number, or choose email",
    ],
    [{ phone: "12345", preferredContact: "phone" }, "phone: Enter an Australian phone number"],
    [{ email: "not an email" }, "email: Enter a valid email"],
    [{ email: "sam@example.test", subject: "anything" }, "subject: Choose an option"],
    [
      { email: "sam@example.test", message: "Hi" },
      "message: Tell us a little more (at least 10 characters)",
    ],
  ])("%j → %s", (input, expected) => {
    expect(issue(input)).toBe(expected);
  });

  it("says to give an email or phone alongside the other fields' messages", () => {
    const result = contactMessageSchema.safeParse({ preferredContact: "email" });
    const paths = result.success ? [] : result.error.issues.map((issue) => issue.path.join("."));
    expect(paths).toEqual(["subject", "name", "message", "email"]);
    expect(contactMessageSchema.safeParse(null).success).toBe(false);
  });

  it("makes a phone E.164, a mobile or a landline", () => {
    const parse = (phone: string) =>
      contactMessageSchema.parse({ ...base, phone, preferredContact: "phone" }).phone;
    expect(parse("0412 345 678")).toBe("+61412345678");
    expect(parse("(03) 9876 5432")).toBe("+61398765432");
    expect(parse("+64 21 123 456")).toBe("+6421123456");
  });
});

describe("a job's minimum experience (D-35)", () => {
  const job = {
    title: "Senior Colourist",
    role: "colourist",
    employmentType: "full_time",
    suburb: "Surry Hills",
    state: "NSW",
    postcode: "2010",
    description: "Colour and blonding in a busy Surry Hills salon with a great team.",
  };
  const years = (value: unknown) => jobInputSchema.safeParse({ ...job, minYearsExperience: value });

  it.each([
    ["blank is none", "", true, undefined],
    ["left out is none", undefined, true, undefined],
    ["a form's text", "3", true, 3],
    ["one year", 1, true, 1],
    ["forty years", 40, true, 40],
    ["zero", 0, false, undefined],
    ["part of a year", 2.5, false, undefined],
    ["over forty", 41, false, undefined],
  ])("%s", (_, value, ok, parsed) => {
    const result = years(value);
    expect(result.success).toBe(ok);
    if (result.success) expect(result.data.minYearsExperience).toBe(parsed);
  });

  it("is shown unless hidden by default", () => {
    const result = jobInputSchema.parse(job);
    expect(result.hideMinYearsExperience).toBe(false);
  });

  it.each([
    [null, null],
    [undefined, null],
    [1, "1+ year's experience"],
    [3, "3+ years' experience"],
  ])("words %s as %s", (value, words) => {
    expect(formatYearsWanted(value)).toBe(words);
  });
});

describe("endorsementSchema", () => {
  const written = {
    name: "Olive Owner",
    title: "Salon owner",
    salonName: "Inner West Hair",
    relationship: "managed",
    body: "Sam ran our colour bar for three years and trained every apprentice we had.",
  };
  // Happy to be contacted means a phone salons can call (a referee's feedback, 2026-12-20).
  it.each([
    ["contact, with a phone", { contactOk: true, phone: "0412 345 678" }, true],
    ["contact, no phone", { contactOk: true }, false],
    ["contact, an empty phone", { contactOk: true, phone: "  " }, false],
    ["contact, a phone that isn't one", { contactOk: true, phone: "12345" }, false],
    ["no contact, no phone", { contactOk: false }, true],
    ["no contact, with a phone", { contactOk: false, phone: "02 9000 1234" }, true],
  ])("%s", (_, fields, ok) => {
    const result = endorsementSchema.safeParse({ ...written, ...fields });
    expect(result.success).toBe(ok);
    if (!result.success) expect(result.error.issues[0]?.path).toEqual(["phone"]);
  });
});
