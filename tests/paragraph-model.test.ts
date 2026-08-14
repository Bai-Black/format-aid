import { describe, expect, it } from "vitest";
import { analyzeDocument, paragraphGapLines } from "../src/paragraph-model";

describe("analyzeDocument", () => {
  it("treats every non-empty prose source line as a paragraph", () => {
    const lines = analyzeDocument("第一段\n第二段\n\n第三段");
    expect(lines.map((line) => line.kind)).toEqual(["plain", "plain", "blank", "plain"]);
  });

  it("recognizes quote and callout prose without treating the callout marker as prose", () => {
    const lines = analyzeDocument("> 引用正文\n> [!note]\n> 标注框正文\n>\n> 下一段");
    expect(lines.map((line) => line.kind)).toEqual([
      "plain",
      "excluded",
      "plain",
      "blank",
      "plain",
    ]);
    expect(lines[0].quotePrefix).toBe("> ");
    expect(lines[0].containerKey).toBe("quote:1");
  });

  it("excludes Markdown structures", () => {
    const source = [
      "# 标题",
      "- 列表",
      "1. 列表",
      "    缩进代码",
      "| A | B |",
      "| --- | --- |",
      "| 1 | 2 |",
      "$$",
      "x+y",
      "$$",
      "<div>HTML</div>",
      "普通正文",
    ].join("\n");
    const lines = analyzeDocument(source);
    expect(lines.slice(0, 11).every((line) => line.kind === "excluded")).toBe(true);
    expect(lines[11].kind).toBe("plain");
  });

  it("tracks frontmatter and fenced code", () => {
    const source = "---\ntitle: test\n---\n```ts\ncode\n```\n正文";
    expect(analyzeDocument(source).map((line) => line.kind)).toEqual([
      "excluded",
      "excluded",
      "excluded",
      "excluded",
      "excluded",
      "excluded",
      "plain",
    ]);
  });

  it("supports CRLF offsets", () => {
    const lines = analyzeDocument("甲\r\n\r\n乙");
    expect(lines.map((line) => [line.from, line.to, line.text])).toEqual([
      [0, 1, "甲"],
      [3, 3, ""],
      [5, 6, "乙"],
    ]);
  });
});

describe("paragraphGapLines", () => {
  it("normalizes zero and one blank line to one, preserving larger gaps", () => {
    const noBlank = analyzeDocument("甲\n乙");
    const oneBlank = analyzeDocument("甲\n\n乙");
    const threeBlank = analyzeDocument("甲\n\n\n\n乙");
    expect(paragraphGapLines(noBlank, 0, 1)).toBe(1);
    expect(paragraphGapLines(oneBlank, 0, 2)).toBe(1);
    expect(paragraphGapLines(threeBlank, 0, 4)).toBe(3);
  });

  it("does not bridge excluded structures or quote boundaries", () => {
    const structured = analyzeDocument("甲\n# 标题\n乙");
    const quote = analyzeDocument("甲\n> 乙");
    expect(paragraphGapLines(structured, 0, 2)).toBeNull();
    expect(paragraphGapLines(quote, 0, 1)).toBeNull();
  });
});
