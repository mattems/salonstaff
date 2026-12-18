import { describe, expect, it } from "vitest";
import { addressToken } from "./crypto";
import {
  homeAffairsDomainOf,
  homeAffairsEmail,
  myVevoAddress,
  myVevoTokenOf,
  parseAuthenticationResults,
  vevoNameMatches,
  vevoNameOf,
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
