import { describe, expect, it } from "vitest";
import { addressToken } from "./crypto";
import {
  homeAffairsDomainOf,
  homeAffairsEmail,
  myVevoAddress,
  myVevoTokenOf,
  parseAuthenticationResults,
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
    ["IMMI.gov.au.", "immi.gov.au"],
    ["notifications.border.gov.au", "border.gov.au"],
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
  const from = "noreply@homeaffairs.gov.au";

  it.each([
    // DMARC passed for the From address's domain.
    [cf("spf=pass; dkim=pass; dmarc=pass"), from, { genuine: true, via: "dmarc" }],
    [cf("dmarc=pass header.from=homeaffairs.gov.au"), from, { genuine: true, via: "dmarc" }],
    [
      cf("dmarc=pass header.from=vevo.immi.gov.au"),
      "vevo@vevo.immi.gov.au",
      { genuine: true, via: "dmarc" },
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
