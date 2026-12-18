import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { NameDiffers, VevoName } from "./vevo-name";

/** A My VEVO check as the queue has it, its email for `name`, the person's profile saying Alex Taylor. */
const check = (subject: string | null, provider = "my_vevo") => ({
  provider,
  details: subject === null ? { basis: "visa" } : { basis: "visa", emailSubject: subject },
  person: { name: "Alex Taylor" },
});
const vevo = (name: string) =>
  `VEVO Visa Details Check for ${name} as of Friday December 18, 2026 17:39:07 (AEDT) Canberra, Australia (GMT +1100) [SEC=OFFICIAL:Sensitive, ACCESS=Personal-Privacy]`;
const text = (html: string) =>
  html
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/\s+/g, " ")
    .trim();

describe("the VEVO email's name, beside the person's (D-08)", () => {
  it("says it matches when it's theirs", () => {
    const html = renderToStaticMarkup(<VevoName check={check(vevo("Alex Jordan TAYLOR"))} />);
    expect(text(html)).toBe("Name in the email Alex Jordan TAYLOR Matches their profile");
    expect(renderToStaticMarkup(<NameDiffers check={check(vevo("Alex TAYLOR"))} />)).toBe("");
  });

  it("warns when it's someone else's", () => {
    const html = renderToStaticMarkup(<VevoName check={check(vevo("Someone ELSE"))} />);
    expect(html).toContain('role="alert"');
    expect(text(html)).toContain(
      "This VEVO email is for Someone ELSE, but their profile says Alex Taylor.",
    );
    expect(text(renderToStaticMarkup(<NameDiffers check={check(vevo("Someone ELSE"))} />))).toBe(
      "Name differs",
    );
  });

  it("asks staff to look when the subject doesn't say", () => {
    const html = renderToStaticMarkup(<VevoName check={check("Visa details from VEVO")} />);
    expect(text(html)).toContain("The subject doesn't say whose visa it is");
    expect(renderToStaticMarkup(<NameDiffers check={check("Visa details from VEVO")} />)).toBe("");
  });

  it("shows nothing once decided, or for any other check", () => {
    expect(renderToStaticMarkup(<VevoName check={check(null)} />)).toBe("");
    expect(renderToStaticMarkup(<VevoName check={check(vevo("Someone ELSE"), "staff")} />)).toBe(
      "",
    );
    expect(renderToStaticMarkup(<VevoName check={{ ...check(null), details: null }} />)).toBe("");
  });
});
