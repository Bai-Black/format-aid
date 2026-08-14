import {
  analyzeDocument,
  isBlankLineForContainer,
  leadingWhitespaceLength,
  type LineInfo,
} from "./paragraph-model";
import type { FormatterIndent, FormatterParagraphSpacing } from "./settings";

export interface FormatRules {
  indent: FormatterIndent;
  paragraphSpacing: FormatterParagraphSpacing;
}

const FULLWIDTH_INDENT = "\u3000\u3000";

export function getEnterInsertion(
  isBlank: boolean,
  autoDoubleEnter: boolean,
  autoIndent: boolean,
): string {
  const newlines = isBlank || !autoDoubleEnter ? "\n" : "\n\n";
  return `${newlines}${autoIndent ? FULLWIDTH_INDENT : ""}`;
}

function applyIndent(text: string, line: LineInfo, indent: FormatterIndent): string {
  if (!line.formatterProse) return text;
  const body = text.slice(line.bodyStart);
  const whitespaceLength = leadingWhitespaceLength(body);
  const replacement = indent === "fullwidth-2" ? FULLWIDTH_INDENT : "";
  return `${text.slice(0, line.bodyStart)}${replacement}${body.slice(whitespaceLength)}`;
}

function blankLineFor(line: LineInfo): string {
  if (line.containerKey === "root") return "";
  return line.quotePrefix.trimEnd();
}

export function formatLineRange(
  sourceLines: string[],
  rules: FormatRules,
  knownLines?: LineInfo[],
): string[] {
  const source = sourceLines.join("\n");
  const analyzed = knownLines ?? analyzeDocument(source);
  const indented = sourceLines.map((line, index) => applyIndent(line, analyzed[index], rules.indent));
  const output: string[] = [];
  let index = 0;
  while (index < analyzed.length) {
    const current = analyzed[index];
    output.push(indented[index]);
    if (!current.formatterProse) {
      index += 1;
      continue;
    }

    let next = index + 1;
    while (
      next < analyzed.length
      && isBlankLineForContainer(analyzed[next], current.containerKey)
    ) {
      next += 1;
    }

    if (
      next < analyzed.length
      && analyzed[next].formatterProse
      && analyzed[next].containerKey === current.containerKey
    ) {
      if (rules.paragraphSpacing === "one-blank") output.push(blankLineFor(current));
      index = next;
      continue;
    }

    index += 1;
  }

  return output;
}
