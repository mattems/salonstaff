import { describe, expect, it } from "vitest";
import { isObjectionable } from "./objectionable";
import { conversationMessageSchema, jobInputSchema, seekerProfileSchema } from "./schemas";

describe("isObjectionable (D-81)", () => {
  it.each([
    ["No faggots", "public"],
    ["no faggots", "private"],
    ["RETARDED", "private"],
    ["Kill  yourself", "private"],
    ["send me nudes", "private"],
    ["We don't take shit!", "public"],
    ["sh1t pay", "public"],
    ["fück off", "public"],
    ["F U C K no, fucking great team", "public"],
  ] as const)("stops %j (%s)", (text, audience) =>
    expect(isObjectionable(text, audience)).toBe(true),
  );

  it.each([
    // Swearing to one person isn't stopped: they can report it.
    ["That was a shit day", "private"],
    ["Fucking brilliant colour!", "private"],
    // Words that only look like one.
    ["Scunthorpe salon", "public"],
    ["Flame-retardant capes", "public"],
    ["Our Maine Coon greets clients", "public"],
    ["Shiitake and wankel", "public"],
    ["Blow-dries, blow jobs for formals", "public"],
    ["Nude nails and nude lips", "public"],
    ["Dick Smith, Cockburn WA", "public"],
    ["$35 to $45 an hour, 4 days", "public"],
    ["Assess, classic, bass, Essex", "public"],
    ["", "public"],
  ] as const)("lets %j through (%s)", (text, audience) =>
    expect(isObjectionable(text, audience)).toBe(false),
  );
});

describe("where it's checked", () => {
  it("in ads, profiles and messages, on the field it's in", () => {
    const paths = (result: { error?: { issues: { path: PropertyKey[] }[] } | undefined }) =>
      result.error?.issues.map((i) => i.path.join(".")) ?? [];
    expect(
      paths(
        jobInputSchema.safeParse({
          title: "Senior stylist",
          role: "hairdresser",
          employmentType: "full_time",
          suburb: "Fitzroy",
          state: "VIC",
          postcode: "3065",
          // Formatting doesn't split it.
          description: "A busy salon in Fitzroy that needs **fuck**ing good stylists to join us.",
        }),
      ),
    ).toEqual(["description"]);
    expect(
      paths(
        seekerProfileSchema.safeParse({
          firstName: "Jess",
          lastName: "Harper",
          headline: "Shit hot colourist",
          suburb: "Brunswick",
          state: "VIC",
          postcode: "3056",
          roles: ["hairdresser"],
          yearsExperience: 3,
          rightToWork: "citizen_or_pr",
        }),
      ),
    ).toContain("headline");
    expect(paths(conversationMessageSchema.safeParse({ body: "kill yourself" }))).toEqual(["body"]);
    expect(conversationMessageSchema.safeParse({ body: "See you Tuesday" }).success).toBe(true);
  });
});
