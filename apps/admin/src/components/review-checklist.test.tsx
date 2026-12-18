import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ReviewChecklist } from "./review-checklist";
import { NameDiffers } from "./vevo-name";

/** A My VEVO check as the queue has it, the person's profile saying Alex Taylor. */
const check = (subject: string | null, provider = "my_vevo", kind = "right_to_work") => ({
  kind,
  provider,
  details: subject === null ? { basis: "visa" } : { basis: "visa", emailSubject: subject },
  person: { name: "Alex Taylor" },
});
const vevo = (name: string) =>
  `VEVO Visa Details Check for ${name} as of Friday December 18, 2026 17:39:07 (AEDT) Canberra, Australia (GMT +1100) [SEC=OFFICIAL:Sensitive, ACCESS=Personal-Privacy]`;
/** The checklist as a screen reader says it, one item a line. */
const items = (c: ReturnType<typeof check>) =>
  [...renderToStaticMarkup(<ReviewChecklist check={c} />).matchAll(/<li[^>]*>(.*?)<\/li>/g)].map(
    (match) =>
      (match[1] ?? "")
        .replace(/<[^>]+>/g, "")
        .replace(/&#x27;/g, "'")
        .trim(),
  );

describe("what to check, as ticks, crosses and circles", () => {
  it("ticks the name when the VEVO email's is theirs", () => {
    expect(items(check(vevo("Alex Jordan TAYLOR")))).toEqual([
      "Passed:Sent by Home Affairs",
      "Passed:Name matches: Alex Jordan TAYLOR",
      "To check:Visa is current",
      "To check:Lets them work (full, or limited)",
    ]);
    expect(renderToStaticMarkup(<NameDiffers check={check(vevo("Alex TAYLOR"))} />)).toBe("");
  });

  it("crosses it when it's someone else's, and the queue says so", () => {
    const c = check(vevo("Someone ELSE"));
    expect(items(c)[1]).toBe("Failed:Name is Someone ELSE, not Alex Taylor");
    expect(renderToStaticMarkup(<ReviewChecklist check={c} />)).toContain("text-destructive");
    expect(renderToStaticMarkup(<NameDiffers check={c} />)).toContain("Name differs");
  });

  it("leaves the name to staff when the subject doesn't say", () => {
    expect(items(check("Visa details from VEVO"))[1]).toBe("To check:Name is Alex Taylor");
    expect(renderToStaticMarkup(<NameDiffers check={check("Visa details from VEVO")} />)).toBe("");
  });

  it("has a short list for every other check", () => {
    expect(items({ ...check(null, "staff"), details: { basis: "citizen" } })).toEqual([
      "Passed:Declared, with their Australian or NZ mobile",
    ]);
    expect(items(check(null, "staff"))[0]).toBe(
      "To check:Grant number found in VEVO (not found: reject, Other)",
    );
    expect(items(check(null, "staff", "qualification"))).toEqual([
      "To check:Name on the certificate is Alex Taylor",
      "To check:It's the qualification they named",
    ]);
  });
});
