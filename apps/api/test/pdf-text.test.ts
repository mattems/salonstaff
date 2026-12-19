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
      checkedOn: new Date().toISOString().slice(0, 10),
      status: "In Effect",
      expiresOn: null,
      stay: "Indefinite",
      work: "unlimited",
      conditions: [],
    });
  });

  it("reads the day it was checked in VEVO", async () => {
    const checkedOn = new Date("2026-02-01T00:00:00Z");
    expect(vevoDetailsOf(await pdfTextLines(await vevoPdf({ checkedOn })))?.checkedOn).toBe(
      "2026-02-01",
    );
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
