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

// ---------- Editing the text as written (the app's editor) ----------

/** Where the selection is in a text field: the same start and end for a caret. */
export interface TextSelection {
  start: number;
  end: number;
}

/** A field's new text and where its selection goes. */
export interface TextEdit {
  text: string;
  selection: TextSelection;
}

/** Where the line holding `at` starts and ends (its newline left out). */
function lineBounds(text: string, at: number): { start: number; end: number } {
  const start = text.lastIndexOf("\n", at - 1) + 1;
  const newline = text.indexOf("\n", at);
  return { start, end: newline === -1 ? text.length : newline };
}

/** The marker alone, not part of a longer run of stars ("*" inside "**"). */
function hasMarkerBefore(text: string, at: number, marker: string): boolean {
  if (!text.slice(0, at).endsWith(marker)) return false;
  const before = text[at - marker.length - 1];
  return marker === "**" ? true : before !== "*" || text.slice(0, at).endsWith("***");
}

function hasMarkerAfter(text: string, at: number, marker: string): boolean {
  if (!text.slice(at).startsWith(marker)) return false;
  const after = text[at + marker.length];
  return marker === "**" ? true : after !== "*" || text.slice(at).startsWith("***");
}

/**
 * Bold (`**`) or italic (`*`) around the selection, line by line (a marker never spans lines);
 * spaces at either end stay outside it. Around a caret, an empty pair with the caret inside, to
 * type into. A selection that's already wrapped is unwrapped.
 */
export function toggleMarker(text: string, selection: TextSelection, marker: "**" | "*"): TextEdit {
  const { start, end } = selection;
  const size = marker.length;
  if (start === end) {
    // A caret inside an empty pair: take the pair away.
    if (hasMarkerBefore(text, start, marker) && hasMarkerAfter(text, start, marker)) {
      const next = text.slice(0, start - size) + text.slice(start + size);
      return { text: next, selection: { start: start - size, end: start - size } };
    }
    const next = `${text.slice(0, start)}${marker}${marker}${text.slice(start)}`;
    return { text: next, selection: { start: start + size, end: start + size } };
  }
  // Already wrapped, just outside the selection: unwrap.
  if (hasMarkerBefore(text, start, marker) && hasMarkerAfter(text, end, marker)) {
    const next = text.slice(0, start - size) + text.slice(start, end) + text.slice(end + size);
    return { text: next, selection: { start: start - size, end: end - size } };
  }
  const chosen = text.slice(start, end);
  // Wrapped inside the selection (it took the markers in): unwrap.
  if (
    chosen.length > size * 2 &&
    !chosen.includes("\n") &&
    hasMarkerAfter(chosen, 0, marker) &&
    hasMarkerBefore(chosen, chosen.length, marker)
  ) {
    const inner = chosen.slice(size, -size);
    return {
      text: text.slice(0, start) + inner + text.slice(end),
      selection: { start, end: start + inner.length },
    };
  }
  const wrapped = chosen
    .split("\n")
    .map((line) => {
      const match = /^(\s*)(.*?)(\s*)$/.exec(line) as RegExpExecArray;
      const [, lead, words, trail] = match;
      if (!words) return line;
      // A list's marker stays at the line's start, outside the formatting.
      const item = /^([-•]\s+|\d{1,3}[.)]\s+)(.*)$/.exec(words as string);
      return item
        ? `${lead}${item[1]}${marker}${item[2]}${marker}${trail}`
        : `${lead}${marker}${words}${marker}${trail}`;
    })
    .join("\n");
  return {
    text: text.slice(0, start) + wrapped + text.slice(end),
    selection: { start, end: start + wrapped.length },
  };
}

const LIST_MARKER = /^\s*(?:[-•]|\d{1,3}[.)])\s+/;

/**
 * Makes the lines the selection touches a bulleted or numbered list, or, when they all are that
 * list already, plain lines again. Blank lines are left as they are; numbers count from 1.
 */
export function toggleList(
  text: string,
  selection: TextSelection,
  kind: "bullets" | "numbers",
): TextEdit {
  const from = lineBounds(text, selection.start).start;
  const to = lineBounds(text, Math.max(selection.start, selection.end)).end;
  const lines = text.slice(from, to).split("\n");
  const pattern = kind === "bullets" ? BULLET : NUMBER;
  const filled = lines.filter((line) => line.trim());
  const already = filled.length > 0 && filled.every((line) => pattern.test(line));
  let n = 0;
  const changed = lines.map((line) => {
    const words = line.replace(LIST_MARKER, "");
    if (already) return words;
    // A caret on an empty line starts a list there.
    if (!line.trim() && lines.length > 1) return line;
    n += 1;
    return `${kind === "bullets" ? "-" : `${n}.`} ${words.trimStart()}`;
  });
  const block = changed.join("\n");
  const next = text.slice(0, from) + block + text.slice(to);
  if (selection.start === selection.end && lines.length === 1) {
    // A caret moves with its words: to the end of the new marker at least.
    const marker = (line: string) => LIST_MARKER.exec(line)?.[0].length ?? 0;
    const offset = selection.start - from;
    const before = marker(lines[0] as string);
    const after = marker(changed[0] as string);
    const at = from + Math.max(after, offset - before + after);
    return { text: next, selection: { start: at, end: at } };
  }
  return { text: next, selection: { start: from, end: from + block.length } };
}

/**
 * Typing a line break at the end of a list item starts the next item ("- ", or the next number);
 * on an item with nothing in it, it ends the list instead, leaving the line empty. Null when the
 * change from `before` to `after` was anything else. `caret`: where the caret was before typing.
 */
export function continueList(before: string, after: string, caret?: number): TextEdit | null {
  if (after.length !== before.length + 1) return null;
  let at = 0;
  while (at < before.length && before[at] === after[at]) at++;
  if (after[at] !== "\n" || after.slice(at + 1) !== before.slice(at)) return null;
  // Next to other line breaks, the new one could have gone in at any of them: where the caret
  // was, or else the first (Enter at the end of an item, before the next one).
  let first = at;
  while (first > 0 && before[first - 1] === "\n") first--;
  at = caret !== undefined && caret >= first && caret <= at ? caret : first;
  const line = before.slice(lineBounds(before, at).start, at);
  // Only at the end of the line: a break in the middle of an item just splits it.
  if (before[at] !== undefined && before[at] !== "\n") return null;
  const bullet = /^(\s*)([-•])(\s+)(.*)$/.exec(line);
  const number = bullet ? null : /^(\s*)(\d{1,3})([.)])(\s+)(.*)$/.exec(line);
  if (!bullet && !number) return null;
  const words = (bullet ? bullet[4] : number?.[5]) ?? "";
  if (!words.trim()) {
    // An empty item: the list ends, and its marker goes.
    const start = at - line.length;
    const text = before.slice(0, start) + before.slice(at);
    return { text, selection: { start, end: start } };
  }
  const marker = bullet
    ? `${bullet[1]}${bullet[2]} `
    : `${number?.[1]}${Number(number?.[2]) + 1}${number?.[3]} `;
  const text = `${after.slice(0, at + 1)}${marker}${after.slice(at + 1)}`;
  const end = at + 1 + marker.length;
  return { text, selection: { start: end, end } };
}
