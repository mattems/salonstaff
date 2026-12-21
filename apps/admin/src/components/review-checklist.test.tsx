import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { allTicked, checklistOf, needsTick, ReviewChecklist } from "./review-checklist";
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
const items = (c: Parameters<typeof ReviewChecklist>[0]["check"]) =>
  [...renderToStaticMarkup(<ReviewChecklist check={c} />).matchAll(/<li[^>]*>(.*?)<\/li>/g)].map(
    (match) =>
      (match[1] ?? "")
        .replace(/<[^>]+>/g, "")
        .replace(/&#x27;/g, "'")
        .trim(),
  );

/** A My VEVO check whose PDF was read, sent today, with `vevo` changed. */
const read = (change: Record<string, unknown> = {}) => ({
  ...check(vevo("Alex Jordan TAYLOR")),
  details: {
    basis: "visa",
    emailSubject: vevo("Alex Jordan TAYLOR"),
    receivedAt: new Date().toISOString(),
    vevo: {
      name: "Alex Jordan TAYLOR",
      checkedOn: new Date().toISOString().slice(0, 10),
      status: "In Effect",
      expiresOn: null,
      stay: "Indefinite",
      work: "unlimited",
      conditions: [],
      ...change,
    },
  },
});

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

  it("ticks or crosses the visa and work rights when the PDF was read", () => {
    const today = new Date().toISOString().slice(0, 10);
    expect(items(read()).map((item) => item.replace(/ \d.*$/, " <date>"))).toEqual([
      "Passed:Sent by Home Affairs",
      "Passed:Checked in VEVO <date>",
      "Passed:Name matches: Alex Jordan TAYLOR",
      "Passed:Visa in effect, no end date",
      "Passed:Unlimited work rights",
    ]);
    expect(items(read({ status: "Ceased" }))[3]).toBe("Failed:Visa status: Ceased");
    expect(items(read({ expiresOn: "2020-01-01" }))[3]).toBe("Failed:Visa expired 1 Jan 2020");
    expect(items(read({ work: "none", conditions: ["8101"] }))[4]).toBe(
      "Failed:No work rights: 8101",
    );
    expect(items(read({ work: "limited", conditions: ["8105"] }))[4]).toBe(
      "To check:Limited work rights: 8105: check they suit",
    );
    expect(items(read({ checkedOn: "2020-01-01" }))[1]).toBe(
      "Failed:Checked in VEVO 1 Jan 2020: too old, ask for a new one",
    );
    expect(items(read({ name: "Sam LEE" }))[2]).toBe("Failed:Name is Sam LEE, not Alex Taylor");
    expect(today).toMatch(/^\d{4}-/);
  });
});

describe("approving needs every item ticked", () => {
  const idCheck = { ...check(null, "manual", "identity"), details: {} };

  it("asks for a tick on everything that hasn't passed, crosses included", () => {
    const vevoItems = checklistOf(read({ name: "Sam LEE" }));
    expect(vevoItems.map(needsTick)).toEqual([false, false, true, false, false]);
    expect(allTicked(vevoItems, [])).toBe(false);
    expect(allTicked(vevoItems, [false, false, true])).toBe(true);
  });

  it("is ready straight away when everything passed already", () => {
    const citizen = { ...check(null, "staff"), details: { basis: "citizen" } };
    expect(allTicked(checklistOf(citizen), [])).toBe(true);
  });

  it("waits for all five on an ID check", () => {
    const items = checklistOf(idCheck);
    expect(items).toHaveLength(5);
    expect(allTicked(items, [true, true, true, true])).toBe(false);
    expect(allTicked(items, [true, true, true, true, true])).toBe(true);
  });

  it("shows a box for each one staff tick, and ticks what's ticked", () => {
    const html = renderToStaticMarkup(
      <ReviewChecklist check={idCheck} ticked={[true]} onTick={() => {}} />,
    );
    expect(html.match(/role="checkbox"/g)).toHaveLength(5);
    expect(html.match(/aria-checked="true"/g)).toHaveLength(1);
    expect(renderToStaticMarkup(<ReviewChecklist check={idCheck} />)).not.toContain("checkbox");
  });
});
