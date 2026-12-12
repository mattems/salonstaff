import { describe, expect, it } from "vitest";
import {
  isPlayTestAddress,
  type PlayTestAccountInput,
  playTestAccountOf,
} from "./play-test-accounts";

describe("isPlayTestAddress", () => {
  it.each([
    // Test Lab's physical devices, and the edges of a block.
    ["108.177.6.20", true],
    ["108.177.7.255", true],
    ["108.177.8.0", false],
    ["70.32.159.1", true],
    ["209.85.131.31", true],
    ["209.85.131.32", false],
    // Virtual devices.
    ["34.68.194.70", true],
    ["34.68.194.72", false],
    // Google's fetchers: where the robots that made accounts on 9-12 Dec 2026 connected from.
    ["74.125.209.1", true],
    ["74.125.209.2", true],
    ["74.125.209.6", true],
    ["74.125.209.8", true],
    ["74.125.210.39", true],
    ["74.125.214.100", true],
    ["192.178.15.166", true],
    // The fetchers' edges: only the published blocks, not the rest of Google's addresses.
    ["74.125.209.223", true],
    ["74.125.209.224", false],
    ["74.125.211.128", false],
    ["192.178.14.32", false],
    ["2001:4860:4801:4004::1", true],
    ["2001:4860:4801:4005::1", false],
    // Google's crawlers.
    ["66.249.66.1", true],
    ["66.249.96.1", false],
    // IPv6, short and as the database keeps it, and an IPv4-mapped address.
    ["2001:4860:1008::5", true],
    ["2001:4860:1008:0000:0000:0000:0000:0005", true],
    ["2001:4860:1009::5", false],
    ["::ffff:108.177.6.20", true],
    ["0000:0000:0000:0000:0000:ffff:6cb1:0614", true],
    // Everyone else: an Australian phone company, home, local development, nothing.
    ["1.128.0.1", false],
    ["203.2.218.214", false],
    ["2001:8003:1c20::1", false],
    ["127.0.0.1", false],
    ["::1", false],
    ["0000:0000:0000:0000:0000:0000:0000:0001", false],
    ["", false],
    [null, false],
    ["not an address", false],
    ["108.177.6", false],
    ["108.177.6.256", false],
    ["2001:4860:1008::5::1", false],
  ])("%s → %s", (ip, expected) => {
    expect(isPlayTestAddress(ip)).toBe(expected);
  });
});

describe("playTestAccountOf", () => {
  const robot: PlayTestAccountInput = {
    email: "bessiepratt.48213@gmail.com",
    providers: ["google"],
    kind: "salon",
    salons: 0,
    applications: 0,
    checks: 0,
    sessions: [{ ip: "108.177.6.20", userAgent: "okhttp/4.12.0" }],
    auditIps: ["108.177.6.20", "66.249.66.1", null],
  };

  it("knows the robot by every sign together", () => {
    expect(playTestAccountOf(robot)).toEqual({ robot: true });
    // Its sessions gone (60 days after they end): the audit log still says where it was.
    expect(playTestAccountOf({ ...robot, sessions: [] })).toEqual({ robot: true });
  });

  it.each<[string, Partial<PlayTestAccountInput>, string]>([
    ["another email", { email: "bessie@outlook.com" }, "Gmail"],
    ["an email code", { providers: [] }, "Google alone"],
    ["Apple too", { providers: ["google", "apple"] }, "Google alone"],
    ["a job seeker's account", { kind: "seeker" }, "job seeker"],
    ["a salon's team", { salons: 1 }, "salon"],
    ["an application", { applications: 1 }, "applied"],
    ["a check", { checks: 1 }, "check"],
    [
      "the website",
      { sessions: [{ ip: "108.177.6.20", userAgent: "Mozilla/5.0 (Linux; Android 15)" }] },
      "Android app",
    ],
    [
      "the iPhone app",
      { sessions: [{ ip: "108.177.6.20", userAgent: "SalonStaff/1 CFNetwork" }] },
      "Android app",
    ],
    ["no user agent", { sessions: [{ ip: "108.177.6.20", userAgent: null }] }, "Android app"],
    // A real Android user: the same app, from an Australian phone company.
    [
      "an Australian address",
      { sessions: [{ ip: "1.128.0.1", userAgent: "okhttp/4.12.0" }], auditIps: ["1.128.0.1"] },
      "address",
    ],
    // Once from somewhere real is enough, even in the audit log alone.
    ["one real address", { auditIps: ["108.177.6.20", "203.2.218.214"] }, "address"],
    ["no addresses at all", { sessions: [], auditIps: [null, ""] }, "no record"],
  ])("rules out %s", (_, change, reason) => {
    const verdict = playTestAccountOf({ ...robot, ...change });
    expect(verdict.robot).toBe(false);
    expect(verdict.robot ? "" : verdict.because).toContain(reason);
  });
});
