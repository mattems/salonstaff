import { describe, expect, it } from "vitest";
import { applySchema, isAccountMobile, normaliseMobile } from "./schemas";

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
