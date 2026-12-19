import { describe, expect, it } from "vitest";
import { addressToken } from "./crypto";
import {
  homeAffairsDomainOf,
  homeAffairsEmail,
  myVevoAddress,
  myVevoTokenOf,
  parseAuthenticationResults,
  type VevoDetails,
  type VevoVerdict,
  vevoApprovesItself,
  vevoDetailsOf,
  vevoNameMatches,
  vevoNameOf,
  vevoVerdicts,
} from "./my-vevo";

describe("myVevoAddress / myVevoTokenOf (D-08)", () => {
  const domain = "salonstaff.com.au";

  it("gives out an address whose token reads back", () => {
    const token = addressToken();
    expect(token).toMatch(/^[2-9a-hjkmnp-z]{10}$/);
    const address = myVevoAddress(token, domain);
    expect(address).toBe(`vevo-${token}@salonstaff.com.au`);
    expect(myVevoTokenOf(address, domain)).toBe(token);
  });

  it.each([
    ["vevo-k7x2m9qd4h@salonstaff.com.au", "k7x2m9qd4h"],
    ["VEVO-K7X2M9QD4H@SalonStaff.com.au", "k7x2m9qd4h"],
    ["vevo+k7x2m9qd4h@salonstaff.com.au", "k7x2m9qd4h"],
    [" vevo-k7x2m9qd4h@salonstaff.com.au ", "k7x2m9qd4h"],
    // Another domain, or a subdomain of ours.
    ["vevo-k7x2m9qd4h@salonstaff.com", null],
    ["vevo-k7x2m9qd4h@checks.salonstaff.com.au", null],
    // Not a My VEVO address, or not a token.
    ["hello@salonstaff.com.au", null],
    ["vevo@salonstaff.com.au", null],
    ["vevo-k7x2m9qd4@salonstaff.com.au", null],
    ["vevo-k7x2m9qd4h9@salonstaff.com.au", null],
    ["vevo-k7x2m9qd0h@salonstaff.com.au", null],
    ["xvevo-k7x2m9qd4h@salonstaff.com.au", null],
  ])("%s → %s", (address, token) => {
    expect(myVevoTokenOf(address, domain)).toBe(token);
  });
});

describe("parseAuthenticationResults", () => {
  it("reads the server, each method's result and its properties", () => {
    expect(
      parseAuthenticationResults(
        "mx.cloudflare.net; dkim=pass header.d=homeaffairs.gov.au header.s=s1 header.b=AbC; " +
          "dmarc=pass header.from=homeaffairs.gov.au policy.dmarc=reject;\r\n " +
          "spf=pass (mx.cloudflare.net: domain of x@homeaffairs.gov.au; designates 1.2.3.4) smtp.mailfrom=homeaffairs.gov.au",
      ),
    ).toEqual({
      authservId: "mx.cloudflare.net",
      results: [
        {
          method: "dkim",
          result: "pass",
          props: { "header.d": "homeaffairs.gov.au", "header.s": "s1", "header.b": "AbC" },
        },
        {
          method: "dmarc",
          result: "pass",
          props: { "header.from": "homeaffairs.gov.au", "policy.dmarc": "reject" },
        },
        { method: "spf", result: "pass", props: { "smtp.mailfrom": "homeaffairs.gov.au" } },
      ],
    });
  });

  it("takes the version off the server and skips what it can't read", () => {
    expect(parseAuthenticationResults("MX.Cloudflare.net 1; none; dkim; spf=pass")).toEqual({
      authservId: "mx.cloudflare.net",
      results: [{ method: "spf", result: "pass", props: {} }],
    });
    expect(parseAuthenticationResults("  ")).toBeNull();
  });
});

describe("homeAffairsDomainOf", () => {
  it.each([
    ["homeaffairs.gov.au", "homeaffairs.gov.au"],
    ["vevo.homeaffairs.gov.au", "homeaffairs.gov.au"],
    ["HomeAffairs.gov.au.", "homeaffairs.gov.au"],
    // Home Affairs' older domains: VEVO doesn't send from them.
    ["immi.gov.au", null],
    ["notifications.border.gov.au", null],
    ["fakehomeaffairs.gov.au", null],
    ["homeaffairs.gov.au.example.com", null],
    ["gov.au", null],
    ["", null],
    [null, null],
  ])("%s → %s", (domain, root) => {
    expect(homeAffairsDomainOf(domain)).toBe(root);
  });
});

describe("homeAffairsEmail (D-08)", () => {
  const cf = (results: string) => `mx.cloudflare.net; ${results}`;
  // What VEVO sends from (the first real VEVO email, 2026-12-18).
  const from = "VEVO-noreply@homeaffairs.gov.au";

  it.each([
    // DMARC passed for the From address's domain.
    [cf("spf=pass; dkim=pass; dmarc=pass"), from, { genuine: true, via: "dmarc" }],
    [cf("dmarc=pass header.from=homeaffairs.gov.au"), from, { genuine: true, via: "dmarc" }],
    // As the first real VEVO email came.
    [
      cf(
        "spf=pass smtp.mailfrom=homeaffairs.gov.au; dkim=pass header.d=homeaffairs.gov.au; dmarc=pass header.from=homeaffairs.gov.au",
      ),
      from,
      { genuine: true, via: "dmarc" },
    ],
    // Home Affairs' older domains aren't taken, even authenticated.
    [
      cf("dmarc=pass header.from=immi.gov.au"),
      "vevo@immi.gov.au",
      { genuine: false, reason: "not_home_affairs" },
    ],
    // No DMARC record, but signed by the same Home Affairs domain.
    [
      cf("spf=pass; dkim=pass header.d=mail.homeaffairs.gov.au; dmarc=none"),
      from,
      { genuine: true, via: "dkim" },
    ],
    // DMARC passed for some other domain than the From address's.
    [
      cf("dmarc=pass header.from=example.com"),
      from,
      { genuine: false, reason: "not_authenticated" },
    ],
    // Signed, but by someone else, or by another Home Affairs domain.
    [
      cf("dkim=pass header.d=example.com; dmarc=fail"),
      from,
      { genuine: false, reason: "not_authenticated" },
    ],
    [
      cf("dkim=pass header.d=immi.gov.au; dmarc=none"),
      from,
      { genuine: false, reason: "not_authenticated" },
    ],
    // SPF alone never counts.
    [
      cf("spf=pass smtp.mailfrom=homeaffairs.gov.au; dkim=fail; dmarc=none"),
      from,
      { genuine: false, reason: "not_authenticated" },
    ],
    [
      cf("dkim=pass header.d=homeaffairs.gov.au"),
      "vevo@example.com",
      {
        genuine: false,
        reason: "not_home_affairs",
      },
    ],
    [
      cf("dmarc=pass"),
      "noreply@fakehomeaffairs.gov.au",
      {
        genuine: false,
        reason: "not_home_affairs",
      },
    ],
    [cf("dmarc=pass"), null, { genuine: false, reason: "not_home_affairs" }],
    // Results from anyone but our receiving server prove nothing.
    ["mail.example.com; dmarc=pass", from, { genuine: false, reason: "no_results" }],
    [null, from, { genuine: false, reason: "no_results" }],
    ["", from, { genuine: false, reason: "no_results" }],
  ] as const)("%s from %s", (authenticationResults, sender, verdict) => {
    expect(homeAffairsEmail({ authenticationResults, from: sender })).toEqual(verdict);
  });
});

describe("vevoNameOf (D-08)", () => {
  it.each([
    // The first real VEVO email's subject (2026-12-18), with a made-up name.
    [
      "VEVO Visa Details Check for Alex Jordan TAYLOR as of Friday December 18, 2026 17:39:07 (AEDT) Canberra, Australia (GMT +1100) [SEC=OFFICIAL:Sensitive, ACCESS=Personal-Privacy]",
      "Alex Jordan TAYLOR",
    ],
    ["vevo visa details check for  Mai   NGUYEN  as of Monday", "Mai NGUYEN"],
    ["VEVO Visa Details Check for Ana O'BRIEN-SMITH as of Tuesday", "Ana O'BRIEN-SMITH"],
    ["Fwd: VEVO Visa Details Check for Alex TAYLOR as of Friday", null],
    ["Visa details from VEVO", null],
    ["VEVO Visa Details Check for  as of Friday", null],
    ["", null],
    [null, null],
  ])("%s → %s", (subject, name) => {
    expect(vevoNameOf(subject)).toBe(name);
  });
});

describe("vevoNameMatches (D-08)", () => {
  it.each([
    // Their profile leaves out a middle name, or the email does.
    ["Alex Jordan TAYLOR", "Alex Taylor", true],
    ["Alex TAYLOR", "Alex Jordan Taylor", true],
    // Capitals, accents, hyphens and apostrophes don't matter, nor the order.
    ["José GARCÍA", "jose garcia", true],
    ["Ana O'BRIEN-SMITH", "Ana OBrien Smith", true],
    ["NGUYEN Thi Mai", "Mai Nguyen", true],
    // Someone else's email, or a nickname: staff look.
    ["Alex Jordan TAYLOR", "Jess Demo", false],
    ["Alex TAYLOR", "Al Taylor", false],
    ["Alex TAYLOR", "Alex Turner", false],
    // One word isn't enough to say it's them.
    ["Alex TAYLOR", "Alex", false],
    ["TAYLOR", "Alex Taylor", false],
    ["Alex TAYLOR", "", false],
  ])("%s / %s → %s", (vevo, profile, matches) => {
    expect(vevoNameMatches(vevo, profile)).toBe(matches);
  });
});

/**
 * A VEVO PDF's text as `pdfTextLines` gives it: laid out as the first real one (2026-12-18), with
 * made-up details. `rows` replace or add to its table; `work` is the Work entitlements sentence.
 */
function vevoLines(
  options: { rows?: [string, string][]; work?: string[]; conditions?: string[][] } = {},
): string[][] {
  const rows = new Map<string, string>([
    ["Family name", "TAYLOR"],
    ["Given name(s)", "Alex Jordan"],
    ["Visa description", "PROVISIONAL RESIDENT"],
    ["Document number", "000000000"],
    ["Visa class / subclass", "UK / 820"],
    ["Visa grant date", "15 October 2024"],
    ["Visa status", "In Effect"],
    ["Period of stay", "Indefinite"],
  ]);
  for (const [label, value] of options.rows ?? []) rows.set(label, value);
  return [
    ["OFFICIAL: Sensitive"],
    ["Visa Entitlement Verification Online (VEVO)"],
    ["Visa Details Check"],
    [
      "This document contains the result of a Visa Entitlement Verification Online (VEVO) Visa Details Check and is valid as at Friday December 18,",
    ],
    ["2026 17:39:07 (AEDT) Canberra, Australia (GMT +1100)."],
    ["Visa Details Check"],
    ["Valid as at Friday December 18, 2026 17:39:07 (AEDT) Canberra, Australia (GMT +1100)"],
    ...[...rows].map(([label, value]) => [label, value]),
    ["Work entitlements"],
    ...(options.work ?? ["The Visa Holder has unlimited Work Entitlements"]).map((line) => [line]),
    ["Workplace rights"],
    ["All employees in Australia are protected by workplace laws, including visa holders."],
    ...(options.conditions ? [["Visa conditions"], ...options.conditions] : []),
    ["Study entitlements"],
    ["The Visa Holder has unlimited Study Entitlements"],
  ];
}

describe("vevoDetailsOf (D-08)", () => {
  it("reads a VEVO PDF as the first real one came", () => {
    expect(vevoDetailsOf(vevoLines())).toEqual({
      name: "Alex Jordan TAYLOR",
      checkedOn: "2026-12-18",
      status: "In Effect",
      expiresOn: null,
      stay: "Indefinite",
      work: "unlimited",
      conditions: [],
    } satisfies VevoDetails);
  });

  it("never keeps the document or grant number", () => {
    expect(JSON.stringify(vevoDetailsOf(vevoLines()))).not.toMatch(/000000000|2024-10-15/);
  });

  it.each([
    [["Visa expiry date", "1 March 2027"], { expiresOn: "2027-03-01" }],
    [["Visa expiry date", "01/03/2027"], { expiresOn: "2027-03-01" }],
    [["Visa status", "Ceased"], { status: "Ceased" }],
    [["Period of stay", "Until 1 March 2027"], { stay: "Until 1 March 2027" }],
  ] as [[string, string], Partial<VevoDetails>][])("reads %s", (row, details) => {
    expect(vevoDetailsOf(vevoLines({ rows: [row] }))).toMatchObject(details);
  });

  it.each([
    [["The Visa Holder has unlimited Work Entitlements"], undefined, "unlimited"],
    [["The Visa Holder has limited Work Entitlements"], undefined, "limited"],
    [
      ["Limited to 48 hours a fortnight while their course is in session"],
      [["8105", "Work limitation"]],
      "limited",
    ],
    [["The Visa Holder has no Work Entitlements"], undefined, "none"],
    [["See visa conditions"], [["8101", "No work"]], "none"],
    [[], undefined, null],
  ] as [string[], string[][] | undefined, VevoDetails["work"]][])(
    "work: %s → %s",
    (work, conditions, expected) => {
      const details = vevoDetailsOf(vevoLines({ work, ...(conditions ? { conditions } : {}) }));
      expect(details?.work).toBe(expected);
      if (conditions) expect(details?.conditions).toEqual(conditions.map((c) => c[0]));
    },
  );

  it("is null for anything that isn't a VEVO PDF", () => {
    expect(vevoDetailsOf([["Invoice"], ["Total", "$10"]])).toBeNull();
    expect(vevoDetailsOf([])).toBeNull();
  });
});

describe("vevoVerdicts (D-08)", () => {
  const details = vevoDetailsOf(vevoLines()) as VevoDetails;
  const base = {
    details,
    subjectName: null,
    profileName: "Alex Taylor",
    receivedAt: "2026-12-18T06:39:07Z",
    today: "2026-12-19",
  };
  const verdicts = (change: Partial<typeof base> = {}, detailsChange: Partial<VevoDetails> = {}) =>
    vevoVerdicts({
      ...base,
      ...change,
      details: change.details ?? { ...details, ...detailsChange },
    });

  it("passes a current visa with unlimited work, checked the day it was sent, in their name", () => {
    const v = verdicts();
    expect([v.name.verdict, v.checked?.verdict, v.visa.verdict, v.work.verdict]).toEqual([
      "passed",
      "passed",
      "passed",
      "passed",
    ]);
  });

  it.each([
    ["someone else's name", {}, { name: "Sam LEE" }, "name", "failed"],
    ["a check a month before it was sent", {}, { checkedOn: "2026-11-18" }, "checked", "failed"],
    ["a check 7 days before", {}, { checkedOn: "2026-12-11" }, "checked", "passed"],
    ["Canberra's date a day ahead", {}, { checkedOn: "2026-12-19" }, "checked", "passed"],
    ["a ceased visa", {}, { status: "Ceased" }, "visa", "failed"],
    ["an expired visa", {}, { expiresOn: "2026-12-01" }, "visa", "failed"],
    ["a visa until next year", {}, { expiresOn: "2027-03-01" }, "visa", "passed"],
    ["no work", {}, { work: "none" }, "work", "failed"],
    ["limited work", {}, { work: "limited", conditions: ["8105"] }, "work", "look"],
  ] as [
    string,
    Partial<typeof base>,
    Partial<VevoDetails>,
    "name" | "checked" | "visa" | "work",
    VevoVerdict,
  ][])("%s", (_, change, detailsChange, key, verdict) => {
    expect(verdicts(change, detailsChange)[key]?.verdict).toBe(verdict);
  });

  it("leaves all but the subject's name to staff without the PDF's details", () => {
    const v = vevoVerdicts({ ...base, details: null, subjectName: "Alex TAYLOR" });
    expect(v.name).toEqual({ verdict: "passed", name: "Alex TAYLOR" });
    expect(v.checked).toBeNull();
    expect([v.visa.verdict, v.work.verdict]).toEqual(["look", "look"]);
  });
});

describe("vevoApprovesItself (D-78)", () => {
  const details = vevoDetailsOf(vevoLines()) as VevoDetails;
  const approves = (change: Partial<VevoDetails> | null, profileName = "Alex Taylor") =>
    vevoApprovesItself(
      vevoVerdicts({
        details: change === null ? null : { ...details, ...change },
        subjectName: "Alex Jordan TAYLOR",
        profileName,
        receivedAt: "2026-12-18T06:39:07Z",
        today: "2026-12-18",
      }),
    );

  it("approves a VEVO email only when everything in its PDF passes", () => {
    expect(approves({})).toBe(true);
  });

  it.each<[string, Partial<VevoDetails> | null, string?]>([
    ["a PDF that couldn't be read, even with the name in the subject", null],
    ["someone else's name", {}, "Sam Lee"],
    ["a check a month old", { checkedOn: "2026-11-18" }],
    ["no date for the check", { checkedOn: null }],
    ["a visa no longer in effect", { status: "Ceased" }],
    ["an expired visa", { expiresOn: "2026-12-01" }],
    ["limited work, for staff to judge", { work: "limited", conditions: ["8105"] }],
    ["no work", { work: "none", conditions: ["8101"] }],
    ["work entitlements it couldn't read", { work: null }],
  ])("leaves it to staff for %s", (_, change, profileName) => {
    expect(approves(change, profileName)).toBe(false);
  });
});
