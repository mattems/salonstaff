import { describe, expect, it } from "vitest";
import { CONTACT_LIMITS } from "./constants";
import { contactDetailIn } from "./contact-details";
import { SHARE_CODE_RE, shareCode } from "./crypto";
import {
  abnNameMatches,
  aboutDraftReadiness,
  applicationIsActive,
  awaitingReply,
  boundingBox,
  catchUpBlocker,
  cityNamed,
  claimMethods,
  claimRejectionMessage,
  contactLimitReached,
  dayIn,
  distanceKm,
  distinctiveWords,
  eligibilityOf,
  entitlementOf,
  fillQuickReply,
  formatDistance,
  hourIn,
  isValidAbn,
  kindOfSignIn,
  lineTypeAllowed,
  maskEmail,
  maskPhone,
  matchesNewJob,
  mayPay,
  messageBlockerOf,
  NAME_MATCH_MIN,
  nameChangeExpiresIdentity,
  nameMatches,
  nameMatchScore,
  needsAction,
  newJobRadiusKm,
  nextApplicationStatus,
  noteBody,
  PROFILE_PARTS,
  payPathOf,
  plainLine,
  profileIsStale,
  profileStrength,
  publicName,
  rejectionMessage,
  roughCoordinate,
  salonAbnStatus,
  salonAccessTo,
  salonOnAccountDeletion,
  sameEmail,
  samePhone,
  shareLinkVisitor,
  shareLinkWorks,
  signInAllowed,
  spokenCode,
  statusChangeTold,
  strengthLevel,
  VERIFICATION_SCORE_WEIGHTS,
  verificationLevel,
  verificationScore,
  verificationScoreParts,
  withinCallingHours,
} from "./rules";
import { webAddress } from "./schemas";

const now = new Date("2026-12-01T00:00:00Z");
const day = 86_400_000;
const salon = {
  status: "active" as const,
  freeUntil: null as Date | null,
  listingCredits: 0,
};

describe("mayPay", () => {
  it.each([
    [{ role: "owner", canPay: false }, true],
    [{ role: "owner", canPay: true }, true],
    [{ role: "manager", canPay: true }, true],
    [{ role: "manager", canPay: false }, false],
  ] as const)("%o → %s", (member, expected) => {
    expect(mayPay(member)).toBe(expected);
  });
});

describe("payPathOf", () => {
  const owner = { role: "owner", canPay: false } as const;
  const manager = { role: "manager", canPay: false } as const;
  const payer = { role: "manager", canPay: true } as const;
  it.each([
    [{ ok: true, via: "free" }, manager, "publish"],
    [{ ok: true, via: "credit" }, manager, "publish"],
    [{ ok: true, via: "free_period" }, owner, "publish"],
    [{ ok: false, reason: "suspended" }, owner, "blocked"],
    [{ ok: false, reason: "needs_listing" }, owner, "pay"],
    [{ ok: false, reason: "needs_listing" }, payer, "pay"],
    [{ ok: false, reason: "needs_listing" }, manager, "ask"],
  ] as const)("%o for %o → %s", (entitlement, member, expected) => {
    expect(payPathOf(entitlement, member)).toBe(expected);
  });
});

describe("entitlementOf", () => {
  it.each([
    [salon, true, { ok: true, via: "free" }],
    [{ ...salon, listingCredits: 1 }, true, { ok: true, via: "free" }],
    [
      { ...salon, freeUntil: new Date(now.getTime() + day) },
      false,
      { ok: true, via: "free_period" },
    ],
    [
      { ...salon, freeUntil: new Date(now.getTime() - day), listingCredits: 1 },
      false,
      { ok: true, via: "credit" },
    ],
    [
      { ...salon, freeUntil: new Date(now.getTime() - day) },
      false,
      { ok: false, reason: "needs_listing" },
    ],
    [salon, false, { ok: false, reason: "needs_listing" }],
    [{ ...salon, status: "suspended" as const }, true, { ok: false, reason: "suspended" }],
    [
      { ...salon, status: "suspended" as const, listingCredits: 5 },
      false,
      { ok: false, reason: "suspended" },
    ],
  ])("%#", (input, freeListings, expected) =>
    expect(entitlementOf(input, freeListings, now)).toEqual(expected),
  );
});

describe("kindOfSignIn", () => {
  it.each([
    ["mobile" as const, "seeker"],
    ["email" as const, "salon"],
    ["google" as const, "salon"],
    ["apple" as const, "salon"],
  ])("%s → %s", (method, kind) => expect(kindOfSignIn(method)).toBe(kind));
});

describe("signInAllowed", () => {
  it.each([
    // A job seeker: their mobile only.
    [{ kind: "seeker" as const, method: "mobile" as const }, true],
    [{ kind: "seeker" as const, method: "email" as const }, false],
    [{ kind: "seeker" as const, method: "google" as const }, false],
    [{ kind: "seeker" as const, method: "apple" as const }, false],
    // "Lost your number?": an email code, for a job seeker only.
    [{ kind: "seeker" as const, method: "email" as const, recovering: true }, true],
    [{ kind: "seeker" as const, method: "google" as const, recovering: true }, false],
    // A salon account: email, Google or Apple, never a mobile code.
    [{ kind: "salon" as const, method: "email" as const }, true],
    [{ kind: "salon" as const, method: "google" as const }, true],
    [{ kind: "salon" as const, method: "apple" as const }, true],
    [{ kind: "salon" as const, method: "mobile" as const }, false],
    [{ kind: "salon" as const, method: "mobile" as const, recovering: true }, false],
  ])("%o → %s", (input, allowed) => expect(signInAllowed(input)).toBe(allowed));
});

describe("eligibilityOf", () => {
  const ready = {
    signedIn: true,
    salonAccount: false,
    hasProfile: true,
    hasMobile: true,
    qualification: "not_started" as const,
    alreadyApplied: false,
    blockedBySalon: false,
    requireQualification: false,
  };
  it.each([
    [{ ...ready, signedIn: false }, "login"],
    [{ ...ready, salonAccount: true }, "salon_account"],
    [{ ...ready, alreadyApplied: true }, "applied"],
    [{ ...ready, alreadyApplied: true, blockedBySalon: true }, "applied"],
    [{ ...ready, blockedBySalon: true }, "salon_blocked"],
    [{ ...ready, hasProfile: false }, "profile"],
    [{ ...ready, hasMobile: false }, "mobile"],
    [{ ...ready, requireQualification: true }, "qualification"],
  ])("blocks with %s", (input, blocker) =>
    expect(eligibilityOf(input)).toMatchObject({ canApply: false, blocker }),
  );

  it("lets a seeker with a profile and a mobile apply, with no ID check", () => {
    expect(eligibilityOf(ready)).toEqual({ canApply: true });
    expect(
      eligibilityOf({ ...ready, requireQualification: true, qualification: "verified" }),
    ).toEqual({ canApply: true });
  });
});

describe("lineTypeAllowed", () => {
  it.each([
    ["mobile", true],
    ["personal", true],
    [null, true],
    [undefined, true],
    ["unknown", true],
    ["landline", false],
    ["nonFixedVoip", false],
    ["fixedVoip", false],
    ["tollFree", false],
    ["premium", false],
  ])("%s → %s", (type, allowed) => expect(lineTypeAllowed(type)).toBe(allowed));
});

describe("verification", () => {
  it("levels", () => {
    expect(verificationLevel("pending", "verified")).toBe(0);
    expect(verificationLevel("verified", "pending")).toBe(1);
    expect(verificationLevel("verified", "verified")).toBe(2);
  });

  const none = {
    mobile: false,
    email: false,
    identity: "not_started",
    rightToWork: "not_started",
    qualification: "not_started",
  } as const;
  it.each([
    [none, 0],
    [{ ...none, mobile: true }, 20],
    [{ ...none, mobile: true, email: true }, 35],
    [{ ...none, mobile: true, email: true, identity: "verified" }, 65],
    [{ ...none, mobile: true, identity: "verified", rightToWork: "verified" }, 75],
    [
      {
        mobile: true,
        email: true,
        identity: "verified",
        rightToWork: "verified",
        qualification: "verified",
      },
      100,
    ],
    // Only passed checks count.
    [{ ...none, mobile: true, identity: "pending", rightToWork: "failed" }, 20],
    [{ ...none, qualification: "verified" }, 10],
  ] as const)("verificationScore %j is %d", (input, score) =>
    expect(verificationScore(input)).toBe(score),
  );

  it("lists the score's parts in order, with points and what's passed", () => {
    const parts = verificationScoreParts({ ...none, mobile: true, rightToWork: "verified" });
    expect(parts.map((p) => [p.label, p.points, p.passed])).toEqual([
      ["Mobile", 20, true],
      ["Email", 15, false],
      ["ID", 30, false],
      ["Right to work", 25, true],
      ["Qualification", 10, false],
    ]);
  });

  it("weights add up to 100", () => {
    const total = Object.values(VERIFICATION_SCORE_WEIGHTS).reduce((a, b) => a + b, 0);
    expect(total).toBe(100);
  });

  it.each([
    [{ firstName: "Sam", lastName: "Lee" }, { firstName: "Samantha", lastName: "LEE" }, true],
    [{ firstName: "José", lastName: "O'Neil" }, { firstName: "Jose", lastName: "ONeil" }, true],
    [{ firstName: "Sam", lastName: "Lee" }, { firstName: "Sam", lastName: "Li" }, false],
    [{ firstName: "Sam", lastName: "Lee" }, { firstName: null, lastName: "Lee" }, false],
  ])("nameMatches %j %j", (profile, id, match) => expect(nameMatches(profile, id)).toBe(match));
});

describe("nameChangeExpiresIdentity", () => {
  const jess = { firstName: "Jess", lastName: "O'Brien" };
  it.each([
    [{ firstName: "Jess", lastName: "O'Brien" }, false],
    [{ firstName: "jess", lastName: "OBrien" }, false],
    [{ firstName: " Jéss ", lastName: "o'brien" }, false],
    [{ firstName: "Jessica", lastName: "O'Brien" }, true],
    [{ firstName: "Jess", lastName: "Smith" }, true],
    [{ firstName: "Sam", lastName: "Smith" }, true],
  ])("Jess O'Brien → %j: %s", (after, expires) =>
    expect(nameChangeExpiresIdentity(jess, after)).toBe(expires),
  );
});

it("ABN checksum", () => {
  expect(isValidAbn("51 824 753 556")).toBe(true);
  expect(isValidAbn("12 345 678 901")).toBe(false);
  expect(isValidAbn("5182475355")).toBe(false);
});

it("claims", () => {
  // One letter of the name and of the domain, three dots each, the ending kept (D-36).
  expect(maskEmail("hello@salon.com")).toBe("h•••@s•••.com");
  expect(maskEmail("esther@toniandguy.com.au")).toBe("e•••@t•••.com.au");
  expect(maskEmail("kmwbeauty01@gmail.com")).toBe("k•••@g•••.com");
  expect(maskEmail("a@hair.co.nz")).toBe("a•••@h•••.co.nz");
  expect(maskEmail("bookings@mail.salon.com.au")).toBe("b•••@m•••.com.au");
  expect(maskEmail("Info@Salon.Studio")).toBe("I•••@s•••.studio");
  expect(maskEmail("x@localhost")).toBe("x•••@l•••");
  expect(maskPhone("+61412345678")).toBe("04•• ••• 678");
  expect(maskPhone("0412 345 678")).toBe("04•• ••• 678");
  // The email a claimant types must be the listing's own (D-36).
  expect(sameEmail(" Hello@Salon.com ", "hello@salon.com")).toBe(true);
  expect(sameEmail("hello@salon.com.au", "hello@salon.com")).toBe(false);
  expect(sameEmail("", "hello@salon.com")).toBe(false);
  expect(sameEmail(undefined, "hello@salon.com")).toBe(false);
  // And the number, as we'd dial it.
  expect(samePhone("0412 345 678", "+61412345678")).toBe(true);
  expect(samePhone("+61 412 345 678", "0412345678")).toBe(true);
  expect(samePhone("(02) 6553 7181", "+61265537181")).toBe(true);
  expect(samePhone("6553 7181", "+61265537181")).toBe(false);
  expect(samePhone("0412 345 679", "+61412345678")).toBe(false);
  expect(samePhone("", "+61412345678")).toBe(false);
  expect(samePhone(undefined, "+61412345678")).toBe(false);
  expect(claimMethods({ email: "a@b.co", phone: null })).toEqual(["email", "review"]);
  expect(claimMethods({ email: null, phone: null })).toEqual(["review"]);
  // A mobile takes an SMS; a landline doesn't.
  // A mobile can take a text or a call.
  expect(claimMethods({ email: "a@b.co", phone: "0412 345 678" })).toEqual([
    "email",
    "phone",
    "call",
    "review",
  ]);
  // A landline gets a call that reads out the code.
  expect(claimMethods({ email: null, phone: "(07) 3000 1111" })).toEqual(["call", "review"]);
  expect(claimMethods({ email: null, phone: "+61 2 9000 1234" })).toEqual(["call", "review"]);
  // A 1300 or 13 number is routed (often to a menu): neither.
  expect(claimMethods({ email: null, phone: "1300 123 456" })).toEqual(["review"]);
  expect(claimMethods({ email: null, phone: "13 12 34" })).toEqual(["review"]);

  expect(maskPhone("+61730001111")).toBe("07•• ••• 111");
  expect(spokenCode("123456")).toBe("1 2 3, 4 5 6");
});

describe("calling hours, the salon's own time", () => {
  // 2026-07-01 22:30 UTC: 8:30am in Sydney and Brisbane (no daylight saving in July), 8am in
  // Adelaide, 6:30am in Perth.
  const morning = new Date("2026-07-01T22:30:00Z");
  it.each([
    ["NSW", 8, true],
    ["QLD", 8, true],
    ["SA", 8, true],
    ["NT", 8, true],
    ["WA", 6, false],
  ] as const)("%s is at hour %i", (state, hour, ok) => {
    expect(hourIn(state, morning)).toBe(hour);
    expect(withinCallingHours(state, morning)).toBe(ok);
  });

  it("writes the day it is there", () => {
    // 2026-12-12 14:30 UTC: already the 13th in Sydney (1:30am), still the 12th in Perth (10:30pm).
    const lateUtc = new Date("2026-12-12T14:30:00Z");
    expect(dayIn("NSW", lateUtc)).toBe("13 Dec 2026");
    expect(dayIn("WA", lateUtc)).toBe("12 Dec 2026");
  });

  it("stops at 8pm, and follows daylight saving", () => {
    // 2026-12-01 09:00 UTC: 8pm in Sydney (daylight saving), 7pm in Brisbane (none).
    const evening = new Date("2026-12-01T09:00:00Z");
    expect(withinCallingHours("NSW", evening)).toBe(false);
    expect(withinCallingHours("QLD", evening)).toBe(true);
  });
});

describe("finding a listed salon by name", () => {
  it.each([
    ["Bella Rosa Hair", "Bella Rosa Hair", 1],
    ["bella rosa hair", "Bella Rosa Hair!", 1],
    ["Smith & Co", "Smith and Co", 1],
    ["Café Noir", "Cafe Noir", 1],
  ])("%s is %s", (typed, listed, score) => {
    expect(nameMatchScore(typed, listed)).toBe(score);
  });

  it("scores shared distinctive words, ignoring the common ones", () => {
    expect(nameMatchScore("Bella Rosa", "Bella Rosa Hair Studio")).toBeCloseTo(0.9);
    expect(nameMatchScore("Bella", "Bella Rosa Hair")).toBeCloseTo(0.45);
    expect(nameMatchScore("Bellas", "Bella Hair")).toBeCloseTo(0.9);
    // Only common words in common: no match.
    expect(nameMatchScore("The Hair Studio", "Hair Studio Fitzroy")).toBe(0);
    expect(nameMatchScore("Fade Room", "Bella Rosa")).toBe(0);
    expect(nameMatchScore("", "Bella")).toBe(0);
  });

  it("keeps the common words when a name is only those", () => {
    expect(distinctiveWords("The Hair Studio")).toEqual(["the", "hair", "studio"]);
    expect(distinctiveWords("Studio 54 Hair")).toEqual(["54"]);
    expect(nameMatchScore("Hair Studio", "The Hair Studio")).toBeGreaterThanOrEqual(NAME_MATCH_MIN);
  });
});

describe("near me", () => {
  const sydney = { latitude: -33.8688, longitude: 151.2093 };
  const melbourne = { latitude: -37.8136, longitude: 144.9631 };
  const parramatta = { latitude: -33.8151, longitude: 151.0011 };

  it.each([
    [sydney, sydney, 0],
    [sydney, parramatta, 20],
    [sydney, melbourne, 713],
  ])("distanceKm(%o, %o) is about %i km", (a, b, km) => {
    expect(Math.round(distanceKm(a, b))).toBe(km);
    expect(Math.round(distanceKm(b, a))).toBe(km);
  });

  it("boundingBox holds every point within the radius", () => {
    const box = boundingBox(sydney, 25);
    for (const bearing of [0, 45, 90, 135, 180, 225, 270, 315]) {
      // A point 24.9km away in each direction.
      const r = (bearing * Math.PI) / 180;
      const point = {
        latitude: sydney.latitude + (24.9 / 111.2) * Math.cos(r),
        longitude:
          sydney.longitude +
          (24.9 / (111.2 * Math.cos((sydney.latitude * Math.PI) / 180))) * Math.sin(r),
      };
      expect(distanceKm(sydney, point)).toBeLessThan(25);
      expect(point.latitude).toBeGreaterThanOrEqual(box.south);
      expect(point.latitude).toBeLessThanOrEqual(box.north);
      expect(point.longitude).toBeGreaterThanOrEqual(box.west);
      expect(point.longitude).toBeLessThanOrEqual(box.east);
    }
    expect(box.north - box.south).toBeCloseTo(0.45, 2);
  });

  it.each([
    [-33.868812, -33.87],
    [151.20931, 151.21],
    [0.004, 0],
  ])("roughCoordinate(%d) is %d", (input, expected) => {
    expect(roughCoordinate(input)).toBe(expected);
  });

  it.each([
    [0.02, "100m"],
    [0.84, "800m"],
    [1, "1km"],
    [12.4, "12km"],
  ])("formatDistance(%d) is %s", (km, text) => {
    expect(formatDistance(km)).toBe(text);
  });
});

describe("salonAccessTo", () => {
  const base = {
    visibility: "salons" as const,
    applied: false,
    hiddenFromSalon: false,
    blockedSalon: false,
    blockedBySalon: false,
    contactBy: "both" as const,
    hasMobile: true,
    salonChecked: true,
  };
  const all = {
    view: true,
    message: true,
    phone: true,
    phoneAfterCheck: false,
    needsCheck: false,
    blocked: false,
  };
  const none = {
    view: false,
    message: false,
    phone: false,
    phoneAfterCheck: false,
    needsCheck: false,
    blocked: false,
  };
  const unchecked = { ...none, needsCheck: true };
  it.each([
    ["salons only", base, all],
    ["public", { ...base, visibility: "public" as const }, all],
    ["hidden", { ...base, visibility: "hidden" as const }, none],
    ["hidden, but applied here", { ...base, visibility: "hidden" as const, applied: true }, all],
    ["hidden from this salon", { ...base, hiddenFromSalon: true }, none],
    ["hidden from this salon, but applied", { ...base, hiddenFromSalon: true, applied: true }, all],
    ["email only", { ...base, contactBy: "email" as const }, { ...all, phone: false }],
    ["phone only", { ...base, contactBy: "phone" as const }, { ...all, message: false }],
    ["phone only, but applied here", { ...base, contactBy: "phone" as const, applied: true }, all],
    ["no mobile to show", { ...base, hasMobile: false }, { ...all, phone: false }],
    ["blocked this salon", { ...base, blockedSalon: true }, none],
    [
      "blocked this salon, after applying",
      { ...base, blockedSalon: true, applied: true },
      { ...none, view: true },
    ],
    [
      "blocked by this salon",
      { ...base, blockedBySalon: true },
      { ...none, view: true, blocked: true },
    ],
    [
      "blocked by this salon, after applying",
      { ...base, blockedBySalon: true, applied: true },
      { ...none, view: true, blocked: true },
    ],
    ["salon not checked", { ...base, salonChecked: false }, unchecked],
    [
      "salon not checked, public profile",
      { ...base, salonChecked: false, visibility: "public" as const },
      unchecked,
    ],
    [
      "salon not checked, hidden profile",
      { ...base, salonChecked: false, visibility: "hidden" as const },
      unchecked,
    ],
    [
      "salon not checked, but applied here: messages, and the number after the check",
      { ...base, salonChecked: false, applied: true },
      { ...all, phone: false, phoneAfterCheck: true },
    ],
    [
      "salon not checked, applied by email only: nothing to wait for",
      { ...base, salonChecked: false, applied: true, contactBy: "email" as const },
      { ...all, phone: false },
    ],
    [
      "salon not checked, applied with no mobile to show",
      { ...base, salonChecked: false, applied: true, hasMobile: false },
      { ...all, phone: false },
    ],
    [
      "salon not checked, applied then blocked it",
      { ...base, salonChecked: false, applied: true, blockedSalon: true },
      { ...none, view: true },
    ],
  ])("%s", (_label, input, expected) => {
    expect(salonAccessTo(input)).toEqual(expected);
  });
});

describe("active applications (D-50)", () => {
  it.each([
    ["submitted", true, true],
    ["submitted", false, false],
    ["viewed", true, true],
    ["viewed", false, false],
    ["shortlisted", true, true],
    ["shortlisted", false, true],
    ["interview", false, true],
    ["hired", true, false],
    ["declined", true, false],
    ["withdrawn", true, false],
  ] as const)("%s, job live %s: %s", (status, jobLive, active) => {
    expect(applicationIsActive({ status, jobLive })).toBe(active);
  });
});

describe("awaiting their reply (D-50)", () => {
  const open = { lastTextFrom: "salon", salonActive: true, blocked: false } as const;
  it.each([
    ["the salon wrote last", open, true],
    ["they wrote last", { ...open, lastTextFrom: "seeker" }, false],
    ["no messages, only a number look", { ...open, lastTextFrom: null }, false],
    ["the salon is suspended", { ...open, salonActive: false }, false],
    ["they blocked the salon", { ...open, blocked: true }, false],
    ["the salon closed the conversation", { ...open, closed: true }, false],
  ] as const)("%s: %s", (_label, input, expected) => {
    expect(awaitingReply(input)).toBe(expected);
  });
});

describe("share links", () => {
  it.each([
    ["public", true],
    ["salons", false],
    ["hidden", false],
  ] as const)("work when %s: %s", (visibility, works) => {
    expect(shareLinkWorks(visibility)).toBe(works);
  });

  const safari =
    "Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Mobile/15E148 Safari/604.1";
  const visit = { seekerId: "seeker", viewerId: null, ip: "203.0.113.7", userAgent: safari };
  it.each([
    ["someone signed out", visit, `ip:203.0.113.7|${safari}`],
    ["someone signed in, by their account", { ...visit, viewerId: "jo" }, "user:jo"],
    [
      "signed in on another device, the same",
      { ...visit, viewerId: "jo", ip: "198.51.100.2" },
      "user:jo",
    ],
    ["the job seeker themselves", { ...visit, viewerId: "seeker" }, null],
    ["no IP address, signed out", { ...visit, ip: null }, null],
    ["no IP address, signed in", { ...visit, ip: null, viewerId: "jo" }, "user:jo"],
    ["no browser", { ...visit, userAgent: null }, null],
    ["a blank browser", { ...visit, userAgent: "  " }, null],
    [
      "Facebook's link preview",
      {
        ...visit,
        userAgent: "facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)",
      },
      null,
    ],
    ["WhatsApp's link preview", { ...visit, userAgent: "WhatsApp/2.23.20.0 A" }, null],
    [
      "Slack's link preview",
      { ...visit, userAgent: "Slackbot-LinkExpanding 1.0 (+https://api.slack.com/robots)" },
      null,
    ],
    [
      "iMessage's link preview",
      {
        ...visit,
        userAgent:
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_11_1) AppleWebKit/601.2.4 (KHTML, like Gecko) Version/9.0.1 Safari/601.2.4 facebookexternalhit/1.1 Facebot Twitterbot/1.0",
      },
      null,
    ],
    [
      "Googlebot",
      {
        ...visit,
        userAgent: "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
      },
      null,
    ],
    [
      "a headless browser",
      { ...visit, userAgent: "Mozilla/5.0 HeadlessChrome/120.0.0.0 Safari/537.36" },
      null,
    ],
    ["curl", { ...visit, userAgent: "curl/8.7.1" }, null],
    ["a signed-in bot", { ...visit, viewerId: "jo", userAgent: "python-requests/2.32" }, null],
  ] as const)("visitor: %s", (_label, input, expected) => {
    expect(shareLinkVisitor(input)).toBe(expected);
  });

  it("makes unguessable codes from unmistakable characters", () => {
    const codes = new Set(Array.from({ length: 200 }, shareCode));
    expect(codes.size).toBe(200);
    for (const code of codes) expect(code).toMatch(SHARE_CODE_RE);
  });

  it.each([
    ["Jess", "Taylor", "Jess T."],
    [" Jess ", "taylor", "Jess T."],
    ["Jess", "", "Jess"],
  ])("names %s %s as %s", (first, last, expected) => {
    expect(publicName(first, last)).toBe(expected);
  });
});

describe("contactLimitReached", () => {
  const { messagesPerDay, phoneRevealsPerDay } = CONTACT_LIMITS;
  it.each([
    [{ kind: "message", cold: true, salonColdToday: 0, personToday: 0 }, null],
    [{ kind: "message", cold: true, salonColdToday: 3, personToday: 1 }, "same_person"],
    [
      { kind: "message", cold: true, salonColdToday: messagesPerDay, personToday: 0 },
      "salon_messages",
    ],
    [{ kind: "message", cold: false, salonColdToday: messagesPerDay, personToday: 9 }, null],
    [{ kind: "phone", salonToday: phoneRevealsPerDay - 1 }, null],
    [{ kind: "phone", salonToday: phoneRevealsPerDay }, "salon_reveals"],
    // The person's own count, across every salon they're on, runs out too.
    [{ kind: "phone", salonToday: 0, senderToday: phoneRevealsPerDay }, "salon_reveals"],
    [
      {
        kind: "message",
        cold: true,
        salonColdToday: 0,
        personToday: 0,
        senderColdToday: messagesPerDay,
      },
      "salon_messages",
    ],
  ] as const)("%o → %s", (input, expected) => {
    expect(contactLimitReached(input)).toBe(expected);
  });
});

describe("messageBlockerOf", () => {
  const ok = { salonActive: true, salonHasWritten: true };
  it.each([
    ["salon", ok, null],
    ["salon", { ...ok, salonHasWritten: false }, null],
    ["seeker", ok, null],
    ["seeker", { ...ok, salonHasWritten: false }, "wait_for_salon"],
    ["salon", { ...ok, salonActive: false }, "salon_suspended"],
    ["seeker", { ...ok, salonActive: false }, "salon_suspended"],
    ["salon", { ...ok, takesMessages: false }, "not_taking_messages"],
    ["seeker", { ...ok, takesMessages: false }, null],
    ["seeker", { ...ok, blockedSalon: true }, "blocked_salon"],
    ["seeker", { ...ok, salonActive: false, blockedSalon: true }, "blocked_salon"],
    ["salon", { ...ok, blockedSalon: true }, null],
    ["seeker", { ...ok, closed: true }, "conversation_closed"],
    ["seeker", { ...ok, closed: true, blockedSalon: true }, "blocked_salon"],
    ["salon", { ...ok, closed: true }, null],
    ["salon", { ...ok, blockedSeeker: true }, "blocked_job_seeker"],
    ["salon", { ...ok, blockedSeeker: true, takesMessages: false }, "blocked_job_seeker"],
    ["seeker", { ...ok, blockedSeeker: true }, "salon_not_taking"],
    ["seeker", { ...ok, blockedSeeker: true, closed: true }, "salon_not_taking"],
    ["seeker", { ...ok, blockedSeeker: true, blockedSalon: true }, "blocked_salon"],
  ] as const)("%s %j → %s", (side, input, blocker) =>
    expect(messageBlockerOf({ side, ...input })).toBe(blocker),
  );
});

describe("statusChangeTold (D-39, D-51)", () => {
  it.each([
    ["viewed", "shortlisted", undefined, true],
    ["viewed", "declined", undefined, true],
    ["submitted", "viewed", undefined, false],
    ["declined", "viewed", undefined, false],
    ["declined", "viewed", true, true],
    ["viewed", "shortlisted", false, false],
    ["shortlisted", "shortlisted", true, false],
  ] as const)("%s → %s, notify %s: %s", (from, to, notify, told) =>
    expect(statusChangeTold({ from, to, notify })).toBe(told),
  );
});

describe("noteBody (D-51)", () => {
  it.each([
    ["status_changed", "shortlisted", "Application moved to Shortlisted"],
    ["status_changed", "declined", "Application moved to Not progressing"],
    ["withdrawn", undefined, "Application withdrawn"],
    ["closed", undefined, "Conversation closed"],
    ["reopened", undefined, "Conversation reopened"],
  ] as const)("%s %s: %s", (kind, to, body) => expect(noteBody(kind, to)).toBe(body));
});

it("fillQuickReply", () => {
  expect(
    fillQuickReply("Hi {firstName}, about {job}. {salon}", {
      firstName: "Jess",
      job: "Senior Colourist",
      salon: "Willow & Ash",
    }),
  ).toBe("Hi Jess, about Senior Colourist. Willow & Ash");
  expect(fillQuickReply("Hi {firstName}", { firstName: " ", job: "", salon: "" })).toBe("Hi there");
});

describe("abnNameMatches", () => {
  it.each([
    ["The Fade Room", ["FADE ROOM PTY LTD"], true],
    ["Fade Room", ["SMITH, JANE", "The Fade Room Fitzroy"], true],
    // Words added to the registered name aren't vouched for by it.
    ["Fade Room Fitzroy", ["SMITH, JANE", "The Fade Room"], false],
    ["Toni & Guy Hair Studio Bondi", ["HAIR STUDIO"], false],
    ["Jane Smith", ["SMITH, JANE"], true],
    ["Jane Smith Hair", ["SMITH, JANE"], false],
    ["Toni & Guy Bondi", ["FADE ROOM PTY LTD", "The Fade Room"], false],
    ["Toni and Guy", ["TONI & GUY"], true],
    // Too little to go on.
    ["Co", ["CO PTY LTD"], false],
    ["Fade Room", [], false],
  ] as const)("%s against %o → %s", (name, registered, expected) => {
    expect(abnNameMatches(name, registered)).toBe(expected);
  });
});

describe("salonAbnStatus", () => {
  const base = { salonName: "Fade Room", registeredNames: ["Fade Room Pty Ltd"] };
  it.each([
    [{ ...base, register: "verified", ownsVerifiedSalonWithAbn: false }, "verified"],
    // An active ABN under another name waits for staff: ABNs are public.
    [
      { ...base, salonName: "Toni & Guy", register: "verified", ownsVerifiedSalonWithAbn: false },
      "pending",
    ],
    // Another location of a salon they already own, verified.
    [
      { ...base, salonName: "Other Name", register: "verified", ownsVerifiedSalonWithAbn: true },
      "verified",
    ],
    [{ ...base, register: "failed", ownsVerifiedSalonWithAbn: true }, "failed"],
    [{ ...base, register: "pending", ownsVerifiedSalonWithAbn: false }, "pending"],
  ] as const)("%o → %s", (input, expected) => {
    expect(salonAbnStatus(input)).toBe(expected);
  });
});

describe("plainLine", () => {
  it.each([
    ["The Fade Room", "The Fade Room"],
    ["Security alert\r\nBcc: x@y.z", "Security alert Bcc: x@y.z"],
    ["Confirm at https://evil.example/login now", "Confirm at now"],
    ["Verify: www.evil.example", "Verify:"],
    ["Go to evil-site.com/reset today", "Go to today"],
    ["Hair & Co.", "Hair & Co."],
  ])("%j → %j", (input, expected) => {
    expect(plainLine(input)).toBe(expected);
  });
});

describe("webAddress", () => {
  it.each([
    ["fade.com.au", "https://fade.com.au"],
    ["https://fade.com.au/book?x=1", "https://fade.com.au/book?x=1"],
    ["http://fade.com.au", "http://fade.com.au"],
    ["javascript:alert(1)", null],
    ["data:text/html,<script>", null],
    ["https://user:pass@fade.com.au", null],
    ["localhost", null],
    ["", null],
  ])("%j → %j", (input, expected) => {
    expect(webAddress(input)).toBe(expected);
  });
});

describe("profileStrength", () => {
  const empty = {
    photoUrl: null,
    headline: null,
    about: null,
    specialties: [],
    availableDays: [],
    employmentTypes: [],
    payMin: null,
    portfolio: 0,
    experience: 0,
    qualifications: 0,
    endorsements: 0,
  };
  const full = {
    photoUrl: "https://media/x.jpg",
    headline: "Colourist",
    about: "Ten years of blondes",
    specialties: ["Balayage"],
    availableDays: ["mon"],
    employmentTypes: [],
    payMin: 35,
    portfolio: 3,
    experience: 1,
    qualifications: 1,
    endorsements: 1,
  };

  it("parts add up to 100, most valuable first", () => {
    expect(PROFILE_PARTS.reduce((sum, x) => sum + x.points, 0)).toBe(100);
    const after = PROFILE_PARTS.slice(1).map((x) => x.points);
    expect(after).toEqual([...after].sort((x, y) => y - x));
  });

  it("counts only the basics for a new profile, and suggests experience first", () => {
    const { score, missing } = profileStrength(empty);
    expect(score).toBe(10);
    expect(missing[0]?.part).toBe("experience");
    expect(missing).toHaveLength(9);
  });

  it("is 100 with everything, with nothing missing", () => {
    expect(profileStrength(full)).toEqual({ score: 100, missing: [] });
  });

  it("photos alone don't make a profile good (D-53)", () => {
    const looks = { ...empty, photoUrl: "https://media/x.jpg", portfolio: 6 };
    const { score } = profileStrength(looks);
    expect(score).toBe(25);
    expect(strengthLevel(score).word).toBe("Just started");
  });

  it("a profile with nothing about the work can't get past Getting there", () => {
    const noWork = {
      ...full,
      experience: 0,
      specialties: [],
      availableDays: [],
      payMin: null,
      qualifications: 0,
      endorsements: 0,
    };
    expect(strengthLevel(profileStrength(noWork).score).word).toBe("Getting there");
  });

  it.each([
    ["two portfolio photos aren't enough", { portfolio: 2 }, "portfolio", 90],
    ["a headline without an about isn't enough", { about: "  " }, "about", 90],
    [
      "either days or kinds of work count as availability",
      { availableDays: [], employmentTypes: ["casual"] },
      null,
      100,
    ],
    ["pay of 0 isn't possible, null is not saying", { payMin: null }, "pay", 90],
    ["no qualification", { qualifications: 0 }, "qualifications", 90],
    ["no experience", { experience: 0 }, "experience", 85],
  ] as const)("%s", (_, change, missingPart, score) => {
    const result = profileStrength({ ...full, ...change });
    expect(result.score).toBe(score);
    expect(result.missing.map((m) => m.part)).toEqual(missingPart ? [missingPart] : []);
  });
});

describe("aboutDraftReadiness", () => {
  // Everything the person fills in themselves, and no headline, about, qualification or endorsement.
  const complete = {
    photoUrl: "https://media/x.jpg",
    headline: null,
    about: null,
    specialties: ["Balayage"],
    availableDays: [],
    employmentTypes: ["casual"],
    payMin: 35,
    portfolio: 3,
    experience: 1,
    qualifications: 0,
    endorsements: 0,
  };

  it("is ready once a profile is complete, without the parts others give", () => {
    expect(aboutDraftReadiness(complete)).toEqual({ ready: true, missing: [] });
  });

  it("is ready without a photo or portfolio (it writes from words)", () => {
    const words = { ...complete, photoUrl: null, portfolio: 0 };
    expect(aboutDraftReadiness(words)).toEqual({ ready: true, missing: [] });
  });

  it("is still ready with a headline and about already written (to rewrite them)", () => {
    const written = { ...complete, headline: "Colourist", about: "Blondes", endorsements: 2 };
    expect(aboutDraftReadiness({ ...written, qualifications: 1 }).ready).toBe(true);
  });

  it.each([
    ["no specialties", { specialties: [] }, ["skills"]],
    ["no experience", { experience: 0 }, ["experience"]],
    ["no availability", { employmentTypes: [] }, ["availability"]],
    ["no pay", { payMin: null }, ["pay"]],
    ["no specialties or pay", { specialties: [], payMin: null }, ["skills", "pay"]],
  ] as const)("isn't ready with %s, and says what's missing", (_, change, parts) => {
    const result = aboutDraftReadiness({ ...complete, ...change });
    expect(result.ready).toBe(false);
    expect(result.missing.map((m) => m.part)).toEqual(parts);
  });
});

describe("strengthLevel", () => {
  it.each([
    [0, "Just started", "low"],
    [29, "Just started", "low"],
    [30, "Getting there", "low"],
    [49, "Getting there", "low"],
    [50, "Good", "fair"],
    [69, "Good", "fair"],
    [70, "Strong", "good"],
    [99, "Strong", "good"],
    [100, "All-star", "great"],
  ] as const)("calls %i%% %s", (score, word, tone) => {
    expect(strengthLevel(score)).toMatchObject({ word, tone });
  });
});

describe("profileIsStale", () => {
  const now = new Date("2026-11-28T00:00:00Z");
  it.each([
    ["2026-11-27T00:00:00Z", false],
    ["2026-08-30T00:00:00Z", false],
    ["2026-08-29T23:00:00Z", true],
    ["2025-01-01T00:00:00Z", true],
  ])("updated %s → %s", (updatedAt, stale) => {
    expect(profileIsStale(updatedAt, now)).toBe(stale);
  });
});

describe("rejectionMessage", () => {
  it.each([
    [
      "a preset reason",
      "qualification",
      "wrong_qualification",
      undefined,
      "The certificate doesn't show the qualification you listed.",
    ],
    [
      "a preset reason with a note",
      "right_to_work",
      "visa_expired",
      "  It ended  3 March. ",
      "VEVO shows your visa has expired. It ended 3 March.",
    ],
    [
      "other uses staff's words",
      "qualification",
      "other",
      " Send the back page too. ",
      "Send the back page too.",
    ],
    ["other needs words", "qualification", "other", "ok", null],
    ["other with nothing", "right_to_work", "other", undefined, null],
    ["a reason from the other kind", "qualification", "visa_expired", undefined, null],
  ] as const)("%s", (_, kind, reason, note, expected) => {
    expect(rejectionMessage(kind, reason, note)).toBe(expected);
  });
});

describe("claimRejectionMessage", () => {
  it.each([
    [
      "a preset reason",
      "abn_mismatch",
      undefined,
      "The ABN you gave isn't registered to this salon.",
    ],
    [
      "other uses staff's words",
      "other",
      "Call us on the listed number.",
      "Call us on the listed number.",
    ],
    ["other needs words", "other", " ", null],
  ] as const)("%s", (_, reason, note, expected) => {
    expect(claimRejectionMessage(reason, note)).toBe(expected);
  });
});

describe("needsAction", () => {
  it.each([
    ["new", "submitted", 0, true],
    ["viewed but undecided", "viewed", 0, true],
    ["shortlisted", "shortlisted", 0, false],
    ["shortlisted with a reply", "shortlisted", 2, true],
    ["hired", "hired", 0, false],
    ["not progressing, but wrote", "declined", 1, true],
  ] as const)("%s", (_, status, unreadMessages, expected) => {
    expect(needsAction({ status, unreadMessages })).toBe(expected);
  });
});

describe("nextApplicationStatus", () => {
  it.each([
    ["submitted", "shortlisted"],
    ["viewed", "shortlisted"],
    ["shortlisted", "interview"],
    ["interview", "hired"],
    ["hired", null],
    ["declined", null],
  ] as const)("%s → %s", (status, expected) => {
    expect(nextApplicationStatus(status)).toBe(expected);
  });
});

describe("cityNamed", () => {
  it.each([
    ["sydney", 50],
    ["  Sydney ", 50],
    ["MELBOURNE", 50],
    ["canberra", 25],
    ["sydney hairdresser", null],
    ["parramatta", null],
    ["", null],
    [undefined, null],
  ] as const)("%s → %s km", (q, km) => {
    expect(cityNamed(q)?.km ?? null).toBe(km);
  });

  it("gives the city's centre", () => {
    expect(cityNamed("sydney")).toMatchObject({ latitude: -33.8688, longitude: 151.2093 });
  });
});

describe("matchesNewJob", () => {
  const person = { openToWork: true, roles: ["colourist", "stylist"], travelKm: 20, distanceKm: 8 };
  it.each([
    ["their role, within their distance", {}, true],
    ["at the edge of their distance", { distanceKm: 20 }, true],
    ["past their distance", { distanceKm: 20.1 }, false],
    ["not open to work", { openToWork: false }, false],
    ["not one of their roles", { roles: ["barber"] }, false],
    ["no roles", { roles: [] }, false],
    ["nowhere on the map", { distanceKm: null }, false],
    ["no travel distance: 25km", { travelKm: null, distanceKm: 25 }, true],
    ["no travel distance, further than 25km", { travelKm: null, distanceKm: 26 }, false],
    ["won't travel: still their own suburb", { travelKm: 0, distanceKm: 4 }, true],
    ["won't travel, the next suburb over", { travelKm: 0, distanceKm: 6 }, false],
  ] as const)("%s", (_, changes, expected) => {
    expect(
      matchesNewJob({ role: "colourist" }, { ...person, ...changes } as Parameters<
        typeof matchesNewJob
      >[1]),
    ).toBe(expected);
  });

  it.each([
    [null, 25],
    [0, 5],
    [3, 5],
    [5, 5],
    [40, 40],
    [500, 500],
  ])("travel %s → %skm", (travelKm, km) => {
    expect(newJobRadiusKm(travelKm)).toBe(km);
  });
});

describe("salonOnAccountDeletion", () => {
  it.each([
    ["the only owner of a salon they made", "owner", "owner", 0, "deleted"],
    ["the only owner of a listing they claimed", "owner", "directory", 0, "unclaimed"],
    ["an owner of a salon with another owner", "owner", "owner", 1, "kept"],
    ["an owner of a claimed listing with other owners", "owner", "directory", 2, "kept"],
    ["a manager", "manager", "owner", 1, "kept"],
    ["a manager of a claimed listing", "manager", "directory", 1, "kept"],
  ] as const)("%s → %s", (_, role, source, otherOwners, expected) => {
    expect(salonOnAccountDeletion({ role, source, otherOwners })).toBe(expected);
  });
});

describe("catchUpBlocker (D-30)", () => {
  const text = (from: "salon" | "seeker") => ({ kind: "text", from });
  const note = { kind: "status_changed", from: "salon" as const };
  const talk = (n: number) => Array.from({ length: n }, (_, i) => text(i % 2 ? "seeker" : "salon"));
  const first = CONTACT_LIMITS.catchUpFirstAfterMessages;
  const again = CONTACT_LIMITS.catchUpAgainAfterMessages;
  it.each([
    ["nothing yet", [], 0, "too_short"],
    ["a short back and forth", talk(2), 0, "too_short"],
    ["notes don't count", [...talk(first - 1), note, note], 0, "too_short"],
    ["enough, both writing", talk(first), 0, null],
    ["enough, only the salon", Array.from({ length: first }, () => text("salon")), 0, "one_sided"],
    ["just caught up", talk(first), first, "nothing_new"],
    ["a few new since", talk(first + again - 1), first, "nothing_new"],
    ["enough new since", talk(first + again), first, null],
    [
      "new notes alone",
      [...talk(first), ...Array.from({ length: again }, () => note)],
      first,
      "nothing_new",
    ],
  ] as const)("%s", (_, messages, lastCovered, expected) => {
    expect(catchUpBlocker({ messages, lastCovered })).toBe(expected);
  });
});

describe("contactDetailIn (D-54)", () => {
  it.each([
    ["Email jobs@willowash.com.au", "email"],
    ["send to jess (at) gmail (dot) com", "email"],
    ["jess[at]hotmail[dot]com", "email"],
    ["Call 0412 345 678", "phone"],
    ["Call 0412345678", "phone"],
    ["Call 0412-345-678 today", "phone"],
    ["Ring (02) 9123 4567", "phone"],
    ["Ring 9123 4567", "phone"],
    ["+61 412 345 678", "phone"],
    ["1300 123 456", "phone"],
    ["13 12 34", "phone"],
    ["NZ: 021 123 4567", "phone"],
    ["Call 0412 345 678 2024", "phone"],
    ["Visit www.willowash.com.au", "link"],
    ["https://bit.ly/xyz", "link"],
    ["Book at willowandash.com", "link"],
    ["see our site salon.co.nz", "link"],
    ["Follow @willowandash", "social"],
    ["Instagram: willowandash", "social"],
    ["IG - willow.ash", "social"],
  ] as const)("%j has a %s", (text, kind) => expect(contactDetailIn(text)).toBe(kind));

  it.each([
    "Senior colourist, full time, Tuesday to Saturday",
    "$38–$45 per hour, plus 10% retail commission",
    "Pay $4000-5000 a month",
    "$45,000 - $55,000 a year",
    "Worked here 2019-2020 and 2021 2022",
    "Certificate III in Hairdressing (SHB30416)",
    "Surry Hills NSW 2010",
    "At least 4 years' experience, 5* reviews",
    "We're on Instagram, come say hi",
    "Cert. III or e.g. equivalent",
    "Level 2, 123 Crown St",
    "ABN 12 345 678 901",
    // One run of digits is a reference, not a short phone number.
    "Colourist 91234567",
    "Stylist a131234b",
  ])("%j has none", (text) => expect(contactDetailIn(text)).toBeNull());
});
