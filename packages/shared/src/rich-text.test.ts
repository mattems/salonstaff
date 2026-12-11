import { describe, expect, it } from "vitest";
import {
  continueList,
  parseLine,
  parseRichText,
  richTextFromTiptap,
  richTextPlain,
  richTextSource,
  richTextToTiptap,
  toggleList,
  toggleMarker,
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

/** A text with its selection marked: `[` and `]` around it, or `|` for a caret. */
function marked(source: string) {
  const caret = source.indexOf("|");
  if (caret !== -1) {
    return { text: source.replace("|", ""), selection: { start: caret, end: caret } };
  }
  const start = source.indexOf("[");
  const end = source.indexOf("]") - 1;
  return { text: source.replace("[", "").replace("]", ""), selection: { start, end } };
}

/** The other way: the edit's text with its selection marked. */
function mark(edit: { text: string; selection: { start: number; end: number } }) {
  const { text, selection } = edit;
  if (selection.start === selection.end) {
    return `${text.slice(0, selection.start)}|${text.slice(selection.start)}`;
  }
  return `${text.slice(0, selection.start)}[${text.slice(selection.start, selection.end)}]${text.slice(selection.end)}`;
}

describe("toggleMarker", () => {
  it.each([
    ["a [word] here", "**", "a [**word**] here"],
    ["a [word] here", "*", "a [*word*] here"],
    // Spaces at the ends stay outside.
    ["a[ word ]here", "**", "a[ **word** ]here"],
    // Line by line, never across a line break; a list item's marker stays first.
    ["[one\n- two]", "**", "[**one**\n- **two**]"],
    // A caret: an empty pair to type into, and again to take it away.
    ["a |b", "**", "a **|**b"],
    ["a **|**b", "**", "a |b"],
    // Already wrapped: unwrapped, whether or not the selection took the markers in.
    ["a **[word]** here", "**", "a [word] here"],
    ["a [**word**] here", "**", "a [word] here"],
    ["a *[word]* here", "*", "a [word] here"],
    // Italic inside bold is not bold.
    ["a **[word]** here", "*", "a **[*word*]** here"],
  ] as const)("%j with %s", (before, marker, after) => {
    const { text, selection } = marked(before);
    expect(mark(toggleMarker(text, selection, marker))).toBe(after);
  });

  it("writes what parseLine reads as bold", () => {
    const { text, selection } = marked("Great [team] and pay");
    expect(parseLine(toggleMarker(text, selection, "**").text)).toEqual([
      { text: "Great " },
      { text: "team", bold: true },
      { text: " and pay" },
    ]);
  });
});

describe("toggleList", () => {
  it.each([
    // A caret makes its line an item, and moves with its words.
    ["Cuts|", "bullets", "- Cuts|"],
    ["|", "bullets", "- |"],
    ["Cuts|", "numbers", "1. Cuts|"],
    // Every line the selection touches, numbered in order; blank lines left alone.
    ["[Cuts\nColour]", "numbers", "[1. Cuts\n2. Colour]"],
    ["Cu[ts\nCol]our", "bullets", "[- Cuts\n- Colour]"],
    ["[Cuts\n\nColour]", "bullets", "[- Cuts\n\n- Colour]"],
    // All items already: plain lines again.
    ["[- Cuts\n- Colour]", "bullets", "[Cuts\nColour]"],
    ["- Cuts|", "bullets", "Cuts|"],
    // The other kind of list: switched over.
    ["[- Cuts\n- Colour]", "numbers", "[1. Cuts\n2. Colour]"],
    // Only the lines touched.
    ["Intro\nCu|ts\nEnd", "bullets", "Intro\n- Cu|ts\nEnd"],
  ] as const)("%j as %s", (before, kind, after) => {
    const { text, selection } = marked(before);
    expect(mark(toggleList(text, selection, kind))).toBe(after);
  });
});

describe("continueList", () => {
  const typed = (before: string) => {
    const at = before.indexOf("|");
    const text = before.replace("|", "");
    return [text, `${text.slice(0, at)}\n${text.slice(at)}`] as const;
  };
  it.each([
    ["- Cuts|", "- Cuts\n- |"],
    ["• Cuts|", "• Cuts\n• |"],
    ["1. Cuts|", "1. Cuts\n2. |"],
    ["9) Cuts|", "9) Cuts\n10) |"],
    ["- Cuts|\n- Colour", "- Cuts\n- |\n- Colour"],
    // An empty item ends the list.
    ["- Cuts\n- |", "- Cuts\n|"],
    ["1. Cuts\n2. |", "1. Cuts\n|"],
  ] as const)("Enter after %j", (before, after) => {
    const [from, to] = typed(before);
    const edit = continueList(from, to);
    expect(edit && mark(edit)).toBe(after);
  });

  it.each([
    // Not a list, a break mid-item, or not a single line break.
    ["Cuts|"],
    ["- Cu|ts"],
  ])("leaves %j alone", (before) => {
    const [from, to] = typed(before);
    expect(continueList(from, to)).toBeNull();
  });

  it("goes by the caret among several line breaks", () => {
    // Enter on the blank line after a list: no new item.
    expect(continueList("- Cuts\n\nNext", "- Cuts\n\n\nNext", 7)).toBeNull();
    // Enter at the end of the item: the next one.
    expect(continueList("- Cuts\n\nNext", "- Cuts\n\n\nNext", 6)?.text).toBe("- Cuts\n- \n\nNext");
  });

  it("leaves anything but one typed line break alone", () => {
    expect(continueList("- Cuts", "- Cutsx")).toBeNull();
    expect(continueList("- Cuts", "- Cuts\n\n")).toBeNull();
  });
});
