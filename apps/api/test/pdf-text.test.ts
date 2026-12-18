import { vevoDetailsOf } from "@salonstaff/shared";
import { describe, expect, it } from "vitest";
import { pdfTextLines } from "../src/lib/pdf-text";
import { PDF, vevoPdf } from "./fixtures";

describe("pdfTextLines", () => {
  it("reads a VEVO PDF into lines, each label beside its value", async () => {
    const lines = await pdfTextLines(await vevoPdf());
    expect(lines).toContainEqual(["Given name(s)", "Alex Jordan"]);
    expect(lines).toContainEqual(["Visa status", "In Effect"]);
    expect(lines).toContainEqual(["Work entitlements"]);
    // Drawn in order: the title before the table, the table before page 2.
    const at = (first: string) => lines.findIndex((line) => line[0] === first);
    expect(at("Visa Entitlement Verification Online (VEVO)")).toBeLessThan(at("Family name"));
    expect(at("Family name")).toBeLessThan(at("Work entitlements"));
  });

  it("gives what vevoDetailsOf needs (D-08)", async () => {
    expect(vevoDetailsOf(await pdfTextLines(await vevoPdf()))).toEqual({
      name: "Alex Jordan TAYLOR",
      checkedOn: "2026-12-18",
      status: "In Effect",
      expiresOn: null,
      stay: "Indefinite",
      work: "unlimited",
      conditions: [],
    });
  });

  it("reads nothing from a PDF without text, or from something that isn't a PDF", async () => {
    expect(await pdfTextLines(PDF)).toEqual([]);
    expect(await pdfTextLines(new TextEncoder().encode("stream\nnot flate\nendstream"))).toEqual(
      [],
    );
    expect(
      await pdfTextLines(
        new TextEncoder().encode("1 0 obj << /Filter /FlateDecode >>\nstream\nxyz\nendstream"),
      ),
    ).toEqual([]);
  });
});
