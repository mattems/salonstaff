import { describe, expect, it } from "vitest";
import {
  parseLine,
  parseRichText,
  richTextFromTiptap,
  richTextPlain,
  richTextSource,
  richTextToTiptap,
} from "./rich-text";

describe("parseLine", () => {
  it.each([
    ["plain", [{ text: "plain" }]],
    ["a **bold** word", [{ text: "a " }, { text: "bold", bold: true }, { text: " word" }]],
    ["an *italic* word", [{ text: "an " }, { text: "italic", italic: true }, { text: " word" }]],
    ["***both***", [{ text: "both", bold: true, italic: true }]],
    [
      "**a***b*",
      [
        { text: "a", bold: true },
        { text: "b", italic: true },
      ],
    ],
    // A star without a partner stays as written.
    ["5* service", [{ text: "5* service" }]],
    [
      "5* service, **free** parking",
      [{ text: "5* service, " }, { text: "free", bold: true }, { text: " parking" }],
    ],
    ["**not closed", [{ text: "**not closed" }]],
    ["a \\*star\\*", [{ text: "a *star*" }]],
    ["back\\\\slash", [{ text: "back\\slash" }]],
  ] as const)("%j", (line, spans) => expect(parseLine(line)).toEqual(spans));
});

describe("parseRichText", () => {
  it("reads an ad written before formatting as it always read", () => {
    expect(parseRichText("We're hiring.\nFull time.\n\nApply now")).toEqual([
      { type: "paragraph", lines: [[{ text: "We're hiring." }], [{ text: "Full time." }]] },
      { type: "paragraph", lines: [[{ text: "Apply now" }]] },
    ]);
  });

  it("reads bullets and numbered items, and a paragraph after them", () => {
    expect(parseRichText("Perks:\n- Free cuts\n• Education\n1. One\n2) Two\nThanks")).toEqual([
      { type: "paragraph", lines: [[{ text: "Perks:" }]] },
      { type: "bullets", items: [[{ text: "Free cuts" }], [{ text: "Education" }]] },
      { type: "numbers", items: [[{ text: "One" }], [{ text: "Two" }]] },
      { type: "paragraph", lines: [[{ text: "Thanks" }]] },
    ]);
  });

  it("ignores blank lines, Windows line ends and spaces at the ends", () => {
    expect(parseRichText("\r\n  Hi  \r\n\r\n\r\n")).toEqual([
      { type: "paragraph", lines: [[{ text: "Hi" }]] },
    ]);
  });

  it("isn't fooled into a list by a dash without a space or a year", () => {
    expect(parseRichText("-5% off\n2024 was big").map((b) => b.type)).toEqual(["paragraph"]);
  });
});

describe("richTextSource", () => {
  it.each([
    "Plain",
    "A **bold** and *italic* and ***both***",
    "Line one\nLine two\n\nNext paragraph",
    "- One\n- **Two**\n\n1. First\n2. Second",
    "\\- not a list",
    "1\\. not a list",
    "a \\*star\\* and back\\\\slash",
  ])("reads back the same: %j", (source) => {
    expect(richTextSource(parseRichText(source))).toBe(source);
  });

  it("numbers items from 1, leaves out empty lines, and joins same-look spans", () => {
    expect(
      richTextSource([
        { type: "numbers", items: [[{ text: "a" }], [], [{ text: "b" }]] },
        {
          type: "paragraph",
          lines: [
            [
              { text: "x", bold: true },
              { text: "y", bold: true },
            ],
          ],
        },
        { type: "paragraph", lines: [[{ text: "  " }]] },
      ]),
    ).toBe("1. a\n2. b\n\n**xy**");
  });
});

describe("richTextPlain", () => {
  it("is the words alone, with lists as lines", () => {
    expect(richTextPlain("**Perks**\n- Free *cuts*\n\n1. One")).toBe(
      "Perks\n\n• Free cuts\n\n1. One",
    );
  });
});

describe("Tiptap", () => {
  const source = "Intro **bold** *it*\nSecond line\n\n- One\n- Two\n\n1. First";

  it("goes to the editor and back unchanged", () => {
    expect(richTextFromTiptap(richTextToTiptap(source))).toBe(source);
  });

  it("starts an empty editor with one empty paragraph", () => {
    expect(richTextToTiptap("")).toEqual({ type: "doc", content: [{ type: "paragraph" }] });
  });

  it("keeps the words of anything else pasted in, as paragraphs, and drops the rest", () => {
    const doc = {
      type: "doc",
      content: [
        { type: "heading", attrs: { level: 1 }, content: [{ type: "text", text: "Title" }] },
        {
          type: "blockquote",
          content: [
            {
              type: "paragraph",
              content: [
                { type: "text", text: "Quoted ", marks: [{ type: "link" }] },
                { type: "image" },
                { type: "text", text: "u", marks: [{ type: "underline" }, { type: "bold" }] },
              ],
            },
          ],
        },
        { type: "paragraph" },
      ],
    };
    expect(richTextFromTiptap(doc)).toBe("Title\n\nQuoted **u**");
  });

  it("flattens a list inside a list item onto the item's line", () => {
    const doc = {
      type: "doc",
      content: [
        {
          type: "bulletList",
          content: [
            {
              type: "listItem",
              content: [
                { type: "paragraph", content: [{ type: "text", text: "Outer" }] },
                {
                  type: "bulletList",
                  content: [
                    {
                      type: "listItem",
                      content: [{ type: "paragraph", content: [{ type: "text", text: "inner" }] }],
                    },
                  ],
                },
              ],
            },
          ],
        },
      ],
    };
    expect(richTextFromTiptap(doc)).toBe("- Outer inner");
  });

  it("escapes a paragraph that starts like a list", () => {
    const doc = {
      type: "doc",
      content: [{ type: "paragraph", content: [{ type: "text", text: "- 5% off *today*" }] }],
    };
    const saved = richTextFromTiptap(doc);
    expect(saved).toBe("\\- 5% off \\*today\\*");
    expect(parseRichText(saved)).toEqual([
      { type: "paragraph", lines: [[{ text: "- 5% off *today*" }]] },
    ]);
  });
});
