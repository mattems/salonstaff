import { describe, expect, it } from "vitest";
import { formatYearsWanted } from "./constants";
import { applySchema, isAccountMobile, jobInputSchema, normaliseMobile } from "./schemas";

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
