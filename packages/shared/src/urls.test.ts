import { describe, expect, it } from "vitest";
import {
  jobBaseSlug,
  jobPath,
  jobsLandingPath,
  nextFreeSlug,
  openWhileHolding,
  parseJobsPath,
  parseSalonsPath,
  roleSlugProblem,
  salonPath,
  slugify,
} from "./urls";

describe("slugify", () => {
  it.each([
    ["Willow & Ash Hair", "willow-and-ash-hair"],
    ["Senior Colourist — balayage!", "senior-colourist-balayage"],
    ["  Café Lumière  ", "cafe-lumiere"],
    ["Brow Theory's Studio", "brow-theorys-studio"],
  ])("%s → %s", (input, slug) => expect(slugify(input)).toBe(slug));
});

describe("paths", () => {
  it("builds job and salon paths", () => {
    const placed = {
      state: "NSW" as const,
      suburbSlug: "surry-hills",
      slug: jobBaseSlug("Senior Colourist", "Willow & Ash Hair"),
    };
    expect(jobPath(placed)).toBe("/jobs/nsw/surry-hills/senior-colourist-willow-and-ash-hair");
    expect(salonPath({ state: "VIC", suburbSlug: "fitzroy", slug: "the-fade-room" })).toBe(
      "/salons/vic/fitzroy/the-fade-room",
    );
  });

  it.each([
    [{}, "/jobs"],
    [{ state: "NSW" as const }, "/jobs/nsw"],
    [{ state: "NSW" as const, suburbSlug: "bondi" }, "/jobs/nsw/bondi"],
    [{ roleSlug: "hairdresser" }, "/jobs/hairdresser"],
    [
      { roleSlug: "barber", state: "VIC" as const, suburbSlug: "fitzroy" },
      "/jobs/barber/vic/fitzroy",
    ],
  ])("landing %j → %s", (landing, path) => expect(jobsLandingPath(landing)).toBe(path));
});

describe("roleSlugProblem", () => {
  it.each([["hairdresser"], ["lash-and-brow-technician"], ["barber-2"]])("allows %s", (slug) =>
    expect(roleSlugProblem(slug)).toBeNull(),
  );

  it.each([
    ["", "Give the role a URL"],
    ["vic", "That's a state's URL"],
    ["nt", "That's a state's URL"],
    ["Hairdresser", "Lowercase letters, numbers and single hyphens only (colour-specialist)"],
    ["hair--dresser", "Lowercase letters, numbers and single hyphens only (colour-specialist)"],
    ["-barber", "Lowercase letters, numbers and single hyphens only (colour-specialist)"],
    ["hair dresser", "Lowercase letters, numbers and single hyphens only (colour-specialist)"],
    ["a".repeat(61), "At most 60 characters"],
  ])("%j: %s", (slug, problem) => expect(roleSlugProblem(slug)).toBe(problem));
});

describe("parseJobsPath", () => {
  it.each([
    [[], { kind: "landing" }],
    [["nsw"], { kind: "landing", state: "NSW" }],
    [["nsw", "surry-hills"], { kind: "landing", state: "NSW", suburbSlug: "surry-hills" }],
    [
      ["nsw", "surry-hills", "senior-colourist-willow"],
      { kind: "job", state: "NSW", suburbSlug: "surry-hills", slug: "senior-colourist-willow" },
    ],
    [["hairdresser"], { kind: "landing", roleSlug: "hairdresser" }],
    [["nowhere"], { kind: "landing", roleSlug: "nowhere" }],
    [["barber", "vic"], { kind: "landing", roleSlug: "barber", state: "VIC" }],
    [
      ["barber", "vic", "fitzroy"],
      { kind: "landing", roleSlug: "barber", state: "VIC", suburbSlug: "fitzroy" },
    ],
  ])("%j", (segments, route) => expect(parseJobsPath(segments)).toEqual(route));

  it.each([
    [["barber", "fitzroy"]],
    [["nsw", "a", "b", "c"]],
    [["barber", "vic", "fitzroy", "x"]],
    [["NSW"]],
    [["nsw", "bad slug"]],
  ])("rejects %j", (segments) => expect(parseJobsPath(segments)).toBeNull());
});

describe("parseSalonsPath", () => {
  it("reads directory and salon pages", () => {
    expect(parseSalonsPath(["vic", "fitzroy", "the-fade-room"])).toEqual({
      kind: "salon",
      state: "VIC",
      suburbSlug: "fitzroy",
      slug: "the-fade-room",
    });
    expect(parseSalonsPath(["qld"])).toEqual({ kind: "landing", state: "QLD" });
    expect(parseSalonsPath(["barber"])).toBeNull();
  });
});

it("nextFreeSlug adds -2, -3 on a clash", () => {
  expect(nextFreeSlug("barber", new Set())).toBe("barber");
  expect(nextFreeSlug("barber", new Set(["barber", "barber-2"]))).toBe("barber-3");
});

describe("openWhileHolding", () => {
  it.each([
    "/privacy",
    "/privacy/",
    "/terms",
    "/how-we-verify",
    "/help",
    "/api",
    "/api/v1/auth/session",
    "/p/abcdefghjk",
    "/endorse/some-token",
    "/assets/index-abc123.js",
    "/.well-known/apple-app-site-association",
  ])("%s stays open", (path) => expect(openWhileHolding(path)).toBe(true));

  it.each([
    "/",
    "/jobs",
    "/jobs/nsw/surry-hills/stylist-willow",
    "/salons/vic/fitzroy/willow",
    "/sign-in",
    "/employer/jobs/new",
    "/account/verify",
    "/inbox",
    "/p",
    "/p/",
    "/endorse/",
    "/privacy-old",
    "/apiary",
    "/sitemap.xml",
  ])("%s goes to the holding page", (path) => expect(openWhileHolding(path)).toBe(false));
});
