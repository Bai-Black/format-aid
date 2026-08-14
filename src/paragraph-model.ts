export type LineKind = "plain" | "blank" | "excluded";

export interface LineInfo {
  index: number;
  from: number;
  to: number;
  text: string;
  kind: LineKind;
  quotePrefix: string;
  bodyStart: number;
  body: string;
  containerKey: string;
  formatterProse: boolean;
}

interface RawLine {
  index: number;
  from: number;
  to: number;
  text: string;
}

interface FenceState {
  marker: "`" | "~";
  length: number;
  containerKey: string;
}

const LEADING_WHITESPACE = /^[ \t\u3000]*/u;
const QUOTE_PREFIX = /^([ \t]*(?:>[ \t]?)+)(.*)$/u;
const LIST_MARKER = /^(?:[-+*]|\d+[.)])[ \t]+/u;
const HEADING = /^#{1,6}(?:[ \t]+|$)/u;
const SETEXT_OR_RULE = /^(?:={3,}|-{3,}|\*{3,}|_{3,})[ \t]*$/u;
const TABLE_DELIMITER = /^\|?[ \t]*:?-{3,}:?[ \t]*(?:\|[ \t]*:?-{3,}:?[ \t]*)+\|?$/u;
const TABLE_ROW = /^\|?.+\|.+\|?[ \t]*$/u;

export function leadingWhitespaceLength(value: string): number {
  return value.match(LEADING_WHITESPACE)?.[0].length ?? 0;
}

function splitLines(text: string): RawLine[] {
  const lines: RawLine[] = [];
  let start = 0;
  let index = 0;

  while (start <= text.length) {
    const newline = text.indexOf("\n", start);
    const endWithCarriage = newline === -1 ? text.length : newline;
    const end = endWithCarriage > start && text[endWithCarriage - 1] === "\r"
      ? endWithCarriage - 1
      : endWithCarriage;
    lines.push({ index, from: start, to: end, text: text.slice(start, end) });
    index += 1;
    if (newline === -1) break;
    start = newline + 1;
  }

  return lines;
}

function splitQuote(text: string): {
  quotePrefix: string;
  body: string;
  bodyStart: number;
  containerKey: string;
} {
  const match = text.match(QUOTE_PREFIX);
  if (!match) {
    return { quotePrefix: "", body: text, bodyStart: 0, containerKey: "root" };
  }

  const quotePrefix = match[1];
  const depth = [...quotePrefix].filter((character) => character === ">").length;
  return {
    quotePrefix,
    body: match[2],
    bodyStart: quotePrefix.length,
    containerKey: `quote:${depth}`,
  };
}

function classifyBody(body: string): "plain" | "indented-prose" | "excluded" {
  const trimmedStart = body.trimStart();
  if (trimmedStart === "") return "plain";
  if (/^ {4,}/u.test(body)) return "indented-prose";
  if (/^\t/u.test(body)) return "excluded";
  if (HEADING.test(trimmedStart)) return "excluded";
  if (LIST_MARKER.test(trimmedStart)) return "excluded";
  if (SETEXT_OR_RULE.test(trimmedStart)) return "excluded";
  if (/^\[![^\]]+\][+-]?(?:[ \t]+.*)?$/u.test(trimmedStart)) return "excluded";
  if (/^(?:\$\$|:::)/u.test(trimmedStart)) return "excluded";
  if (/^<[A-Za-z!/][^>]*>?/u.test(trimmedStart)) return "excluded";
  return "plain";
}

function fenceOpening(body: string): { marker: "`" | "~"; length: number } | null {
  const match = body.trimStart().match(/^(`{3,}|~{3,})/u);
  if (!match) return null;
  const token = match[1];
  return { marker: token[0] as "`" | "~", length: token.length };
}

function isFenceClosing(body: string, fence: FenceState): boolean {
  const escapedMarker = fence.marker === "`" ? "`" : "~";
  return new RegExp(`^${escapedMarker}{${fence.length},}[ \\t]*$`, "u").test(body.trimStart());
}

export function analyzeDocument(text: string): LineInfo[] {
  const rawLines = splitLines(text);
  const result: LineInfo[] = [];
  let yaml = rawLines[0]?.text.trim() === "---";
  let fence: FenceState | null = null;
  let mathContainer: string | null = null;
  let htmlComment = false;
  let rawHtmlTag: string | null = null;

  for (const raw of rawLines) {
    const quote = splitQuote(raw.text);
    const trimmed = quote.body.trim();
    let kind: LineKind;
    let formatterProse = false;

    if (yaml) {
      kind = "excluded";
      if (raw.index > 0 && (trimmed === "---" || trimmed === "...")) yaml = false;
    } else if (fence) {
      kind = "excluded";
      if (quote.containerKey === fence.containerKey && isFenceClosing(quote.body, fence)) {
        fence = null;
      }
    } else if (mathContainer) {
      kind = "excluded";
      if (quote.containerKey === mathContainer && trimmed === "$$") mathContainer = null;
    } else if (htmlComment) {
      kind = "excluded";
      if (quote.body.includes("-->")) htmlComment = false;
    } else if (rawHtmlTag) {
      kind = "excluded";
      if (new RegExp(`</${rawHtmlTag}[ \\t]*>`, "iu").test(quote.body)) rawHtmlTag = null;
    } else {
      const opening = fenceOpening(quote.body);
      if (opening) {
        kind = "excluded";
        fence = { ...opening, containerKey: quote.containerKey };
      } else if (trimmed === "$$") {
        kind = "excluded";
        mathContainer = quote.containerKey;
      } else if (quote.body.includes("<!--")) {
        kind = "excluded";
        htmlComment = !quote.body.includes("-->");
      } else {
        const rawHtml = quote.body.trimStart().match(/^<(script|style|pre)(?:[ >])/iu);
        if (rawHtml) {
          kind = "excluded";
          const tagName = rawHtml[1].toLowerCase();
          if (!new RegExp(`</${tagName}[ \\t]*>`, "iu").test(quote.body)) rawHtmlTag = tagName;
        } else if (trimmed === "") {
          kind = "blank";
        } else {
          const classification = classifyBody(quote.body);
          kind = classification === "plain" ? "plain" : "excluded";
          formatterProse = classification !== "excluded";
        }
      }
    }

    result.push({
      ...raw,
      ...quote,
      kind,
      formatterProse,
    });
  }

  for (let index = 0; index < result.length; index += 1) {
    const line = result[index];
    if (!TABLE_DELIMITER.test(line.body.trim())) continue;
    line.kind = "excluded";
    line.formatterProse = false;
    for (let above = index - 1; above >= 0 && TABLE_ROW.test(result[above].body); above -= 1) {
      result[above].kind = "excluded";
      result[above].formatterProse = false;
    }
    for (let below = index + 1; below < result.length && TABLE_ROW.test(result[below].body); below += 1) {
      result[below].kind = "excluded";
      result[below].formatterProse = false;
    }
  }

  return result;
}

export function isBlankLineForContainer(line: LineInfo, containerKey: string): boolean {
  return line.kind === "blank" && line.containerKey === containerKey;
}

export function paragraphGapLines(lines: LineInfo[], fromIndex: number, toIndex: number): number | null {
  const from = lines[fromIndex];
  const to = lines[toIndex];
  if (!from || !to || from.kind !== "plain" || to.kind !== "plain") return null;
  if (from.containerKey !== to.containerKey || toIndex <= fromIndex) return null;

  for (let index = fromIndex + 1; index < toIndex; index += 1) {
    if (!isBlankLineForContainer(lines[index], from.containerKey)) return null;
  }

  return Math.max(1, toIndex - fromIndex - 1);
}
