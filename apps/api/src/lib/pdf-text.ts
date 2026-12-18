/**
 * The text of a PDF as lines of cells, left to right: enough to read the PDF in a VEVO email
 * (D-08), which Home Affairs makes with Apache FOP in plain fonts. Not a general PDF reader: text
 * in fonts with encodings of their own, in object streams or in hex strings is skipped, and a
 * page's lines come in the order the PDF draws them. Empty when there's nothing it can read.
 */
export async function pdfTextLines(bytes: Uint8Array): Promise<string[][]> {
  // One character a byte, so positions in the text are positions in the bytes.
  const raw = new TextDecoder("latin1").decode(bytes);
  const lines: string[][] = [];
  for (const match of raw.matchAll(/stream\r?\n/g)) {
    const start = (match.index ?? 0) + match[0].length;
    const end = raw.indexOf("endstream", start);
    if (end < 0) break;
    const dictionary = raw.slice(Math.max(0, raw.lastIndexOf(" obj", match.index)), match.index);
    // Images, and filters other than Flate, hold no text we can read.
    if (/\/Subtype\s*\/Image/.test(dictionary)) continue;
    const filters = [...dictionary.matchAll(/\/([A-Za-z0-9]+Decode)\b/g)].map((m) => m[1]);
    if (filters.some((filter) => filter !== "FlateDecode")) continue;
    let length = end;
    while (length > start && (raw[length - 1] === "\n" || raw[length - 1] === "\r")) length--;
    const data = bytes.subarray(start, length);
    const content = filters.length > 0 ? await inflate(data) : raw.slice(start, length);
    if (content?.includes("BT")) lines.push(...linesOf(content));
  }
  return lines;
}

async function inflate(data: Uint8Array): Promise<string | null> {
  try {
    const stream = new Blob([data.slice()])
      .stream()
      .pipeThrough(new DecompressionStream("deflate"));
    return new TextDecoder("latin1").decode(await new Response(stream).arrayBuffer());
  } catch {
    return null;
  }
}

const TOKENS =
  /\((?:\\[\s\S]|[^\\)])*\)|<[0-9A-Fa-f\s]*>|\[|\]|[-+]?(?:\d+\.?\d*|\.\d+)|\/[^\s/[\]()<>{}%]+|[A-Za-z*'"]+/g;

/** A page's text runs, put together into lines by height, each line's runs left to right. */
function linesOf(content: string): string[][] {
  const runs: { x: number; y: number; text: string }[] = [];
  const saved: [number, number][] = [];
  // Where `cm` has moved the page to (FOP moves rather than scales around text), and the text
  // position from `Tm` / `Td` within it.
  let [tx, ty, x, y] = [0, 0, 0, 0];
  let operands: (number | string)[] = [];
  let array: string[] | null = null;
  const numbers = () => operands.filter((o): o is number => typeof o === "number");
  const run = (text: string) => {
    if (text.trim()) runs.push({ x: tx + x, y: Math.round((ty + y) * 10) / 10, text });
  };
  for (const [token] of content.matchAll(TOKENS)) {
    if (token === "[") {
      array = [];
      continue;
    }
    if (token === "]") {
      operands.push((array ?? []).join(""));
      array = null;
      continue;
    }
    if (array) {
      if (token.startsWith("(")) array.push(literalText(token));
      continue;
    }
    if (token.startsWith("(")) {
      operands.push(literalText(token));
      continue;
    }
    if (/^[-+.\d]/.test(token)) {
      operands.push(Number(token));
      continue;
    }
    const n = numbers();
    switch (token) {
      case "q":
        saved.push([tx, ty]);
        break;
      case "Q":
        [tx, ty] = saved.pop() ?? [0, 0];
        break;
      case "cm":
        if (n.length >= 6) {
          tx += n[4] as number;
          ty += n[5] as number;
        }
        break;
      case "BT":
        [x, y] = [0, 0];
        break;
      case "Tm":
        if (n.length >= 6) [x, y] = [n[4] as number, n[5] as number];
        break;
      case "Td":
      case "TD":
        if (n.length >= 2) [x, y] = [x + (n[0] as number), y + (n[1] as number)];
        break;
      case "TJ":
      case "Tj":
      case "'":
      case '"': {
        const text = operands.findLast((o): o is string => typeof o === "string");
        if (text !== undefined) run(text);
        break;
      }
    }
    operands = [];
  }
  // Runs at one height make a line, in the order the page first draws them.
  const byHeight = new Map<number, { x: number; text: string }[]>();
  for (const { x, y, text } of runs) {
    const line = byHeight.get(y) ?? [];
    line.push({ x, text });
    byHeight.set(y, line);
  }
  return [...byHeight.values()].map((line) =>
    line.sort((a, b) => a.x - b.x).map((cell) => cell.text.replace(/\s+/g, " ").trim()),
  );
}

const ESCAPES: Record<string, string> = { n: "\n", r: "\r", t: "\t", b: "\b", f: "\f" };

/** A PDF literal string's text: `(Name \(s\))` → `Name (s)`. */
function literalText(literal: string): string {
  return literal
    .slice(1, -1)
    .replace(/\\(\r\n|\r|\n|[0-7]{1,3}|[\s\S])/g, (_, escaped: string) =>
      /^[\r\n]/.test(escaped)
        ? ""
        : /^[0-7]+$/.test(escaped)
          ? String.fromCharCode(Number.parseInt(escaped, 8))
          : (ESCAPES[escaped] ?? escaped),
    );
}
