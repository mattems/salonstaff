/**
 * A job ad's text (D-54): bold, italic, bulleted and numbered lists, and nothing else. Stored as a
 * small part of Markdown in the text it always was, so ads written before still read the same and
 * an app that shows the text as it is sees only a few stars and dashes:
 *
 * - `**bold**`, `*italic*`; `\` before a character keeps it as written (`\*`).
 * - A line starting `- ` (or `• `) is a bullet; `1. ` (or `1) `) a numbered item.
 * - Lines next to each other are one paragraph, broken where the lines break; a blank line starts
 *   the next.
 *
 * Read only by `parseRichText`, which knows nothing else, so what's written can never become HTML
 * or a link. The website's editor (Tiptap) goes through `richTextToTiptap` and `richTextFromTiptap`.
 */

export interface RichSpan {
  text: string;
  bold?: boolean;
  italic?: boolean;
}

/** One line: spans side by side. */
export type RichLine = RichSpan[];

export type RichBlock =
  | { type: "paragraph"; lines: RichLine[] }
  | { type: "bullets" | "numbers"; items: RichLine[] };

const BULLET = /^\s*[-•]\s+(.*)$/;
const NUMBER = /^\s*\d{1,3}[.)]\s+(.*)$/;
/** Characters a backslash keeps as written. */
const ESCAPABLE = new Set(["\\", "*", "-", "•", ".", ")"]);

type Token = { marker: "**" | "*" } | { text: string };

function tokens(line: string): Token[] {
  const out: Token[] = [];
  let text = "";
  for (let i = 0; i < line.length; i++) {
    const c = line[i] as string;
    const next = line[i + 1];
    if (c === "\\" && next !== undefined && ESCAPABLE.has(next)) {
      text += next;
      i++;
    } else if (c === "*") {
      if (text) out.push({ text });
      text = "";
      if (next === "*") {
        out.push({ marker: "**" });
        i++;
      } else out.push({ marker: "*" });
    } else text += c;
  }
  if (text) out.push({ text });
  return out;
}

/** A line's spans. A marker without a partner on the line stays as written ("5* service"). */
export function parseLine(line: string): RichLine {
  const toks = tokens(line);
  // The last of an odd number of a marker has no partner.
  const lone = new Set<number>();
  for (const marker of ["**", "*"] as const) {
    const at = toks.flatMap((t, i) => ("marker" in t && t.marker === marker ? [i] : []));
    if (at.length % 2) lone.add(at[at.length - 1] as number);
  }
  const spans: RichLine = [];
  let bold = false;
  let italic = false;
  toks.forEach((t, i) => {
    let text: string;
    if ("marker" in t) {
      if (!lone.has(i)) {
        if (t.marker === "**") bold = !bold;
        else italic = !italic;
        return;
      }
      text = t.marker;
    } else text = t.text;
    const last = spans[spans.length - 1];
    if (last && !!last.bold === bold && !!last.italic === italic) last.text += text;
    else spans.push({ text, ...(bold ? { bold } : {}), ...(italic ? { italic } : {}) });
  });
  return spans;
}

/** The text's blocks: paragraphs and lists, in order. */
export function parseRichText(source: string): RichBlock[] {
  const blocks: RichBlock[] = [];
  // A blank line closes the block before it.
  let closed = true;
  for (const raw of source.replace(/\r\n?/g, "\n").split("\n")) {
    if (!raw.trim()) {
      closed = true;
      continue;
    }
    const open = closed ? undefined : blocks[blocks.length - 1];
    closed = false;
    const bullet = BULLET.exec(raw);
    const number = bullet ? null : NUMBER.exec(raw);
    const item = bullet ?? number;
    if (item) {
      const type = bullet ? "bullets" : "numbers";
      const list: RichBlock & { items: RichLine[] } =
        open && open.type === type ? open : { type, items: [] };
      if (list !== open) blocks.push(list);
      list.items.push(parseLine((item[1] as string).trim()));
      continue;
    }
    const para: RichBlock & { lines: RichLine[] } =
      open && open.type === "paragraph" ? open : { type: "paragraph", lines: [] };
    if (para !== open) blocks.push(para);
    para.lines.push(parseLine(raw.trim()));
  }
  return blocks;
}

const escapeText = (text: string) => text.replace(/[\\*]/g, (c) => `\\${c}`);

function lineSource(line: RichLine): string {
  // Side-by-side spans with the same look are one.
  const merged: RichSpan[] = [];
  for (const span of line) {
    if (!span.text) continue;
    const last = merged[merged.length - 1];
    if (last && !!last.bold === !!span.bold && !!last.italic === !!span.italic) {
      last.text += span.text;
    } else merged.push({ ...span });
  }
  return merged
    .map((span) => {
      const text = escapeText(span.text);
      const wrap = `${span.bold ? "**" : ""}${span.italic ? "*" : ""}`;
      return `${wrap}${text}${[...wrap].reverse().join("")}`;
    })
    .join("");
}

/** A paragraph line that would read as a list item if written as it is. */
function escapeLineStart(source: string): string {
  if (/^[-•]\s/.test(source)) return `\\${source}`;
  return source.replace(/^(\d{1,3})([.)])(\s)/, "$1\\$2$3");
}

/** The text for these blocks, as `parseRichText` reads it back. Empty lines and items go. */
export function richTextSource(blocks: RichBlock[]): string {
  return blocks
    .map((block) => {
      if (block.type === "paragraph") {
        return block.lines
          .map(lineSource)
          .filter((line) => line.trim())
          .map((line) => escapeLineStart(line.trim()))
          .join("\n");
      }
      return block.items
        .map(lineSource)
        .filter((line) => line.trim())
        .map((line, i) => `${block.type === "bullets" ? "-" : `${i + 1}.`} ${line.trim()}`)
        .join("\n");
    })
    .filter(Boolean)
    .join("\n\n");
}

const lineText = (line: RichLine) => line.map((span) => span.text).join("");

/** The words alone, for search results, previews and checks: lists as "• " and "1. " lines. */
export function richTextPlain(source: string): string {
  return parseRichText(source)
    .map((block) =>
      block.type === "paragraph"
        ? block.lines.map(lineText).join("\n")
        : block.items
            .map((item, i) => `${block.type === "bullets" ? "•" : `${i + 1}.`} ${lineText(item)}`)
            .join("\n"),
    )
    .join("\n\n");
}

// ---------- The website's editor (Tiptap's JSON) ----------

/** The parts of Tiptap's document JSON these use. */
export interface TiptapNode {
  type: string;
  text?: string;
  marks?: { type: string }[];
  attrs?: Record<string, unknown>;
  content?: TiptapNode[];
}

function lineToTiptap(line: RichLine): TiptapNode[] {
  return line
    .filter((span) => span.text)
    .map((span) => {
      const marks = [
        ...(span.bold ? [{ type: "bold" }] : []),
        ...(span.italic ? [{ type: "italic" }] : []),
      ];
      return { type: "text", text: span.text, ...(marks.length ? { marks } : {}) };
    });
}

const paragraph = (content: TiptapNode[]): TiptapNode =>
  content.length ? { type: "paragraph", content } : { type: "paragraph" };

/** The text as a Tiptap document, to start the editor with. */
export function richTextToTiptap(source: string): TiptapNode {
  const content = parseRichText(source).map((block): TiptapNode => {
    if (block.type === "paragraph") {
      const inline: TiptapNode[] = [];
      block.lines.forEach((line, i) => {
        if (i > 0) inline.push({ type: "hardBreak" });
        inline.push(...lineToTiptap(line));
      });
      return paragraph(inline);
    }
    return {
      type: block.type === "bullets" ? "bulletList" : "orderedList",
      content: block.items.map((item) => ({
        type: "listItem",
        content: [paragraph(lineToTiptap(item))],
      })),
    };
  });
  return { type: "doc", content: content.length ? content : [paragraph([])] };
}

/** A paragraph's lines, split at its hard breaks. Anything but text and breaks is left out. */
function inlineLines(nodes: TiptapNode[] = []): RichLine[] {
  const lines: RichLine[] = [[]];
  for (const node of nodes) {
    if (node.type === "hardBreak") lines.push([]);
    else if (node.type === "text" && node.text) {
      const marks = new Set((node.marks ?? []).map((m) => m.type));
      // A line break pasted inside a text node is a space here: lines come from hard breaks.
      (lines[lines.length - 1] as RichLine).push({
        text: node.text.replace(/\s*\n\s*/g, " "),
        ...(marks.has("bold") ? { bold: true } : {}),
        ...(marks.has("italic") ? { italic: true } : {}),
      });
    }
  }
  return lines;
}

/** Everything in a list item as one line, lists inside it included, so nothing is lost. */
function itemLine(item: TiptapNode): RichLine {
  const parts: RichLine[] = [];
  const walk = (node: TiptapNode) => {
    if (node.type === "paragraph") parts.push(inlineLines(node.content).flat());
    else for (const child of node.content ?? []) walk(child);
  };
  walk(item);
  return parts
    .filter((part) => part.length)
    .flatMap((part, i) => (i ? [{ text: " " }, ...part] : part));
}

/** The editor's document as the text to save. Anything it shouldn't hold is left out. */
export function richTextFromTiptap(doc: TiptapNode): string {
  const blocks: RichBlock[] = [];
  for (const node of doc.content ?? []) {
    if (node.type === "bulletList" || node.type === "orderedList") {
      blocks.push({
        type: node.type === "bulletList" ? "bullets" : "numbers",
        items: (node.content ?? []).map(itemLine),
      });
    } else {
      // Paragraphs, and anything else pasted in (a heading, a quote), as paragraphs.
      const nested: TiptapNode[] = [];
      const collect = (n: TiptapNode) => {
        if (n.type === "paragraph" || n.type === "heading") nested.push(n);
        else for (const child of n.content ?? []) collect(child);
      };
      collect(node);
      for (const p of nested) blocks.push({ type: "paragraph", lines: inlineLines(p.content) });
    }
  }
  return richTextSource(blocks);
}
