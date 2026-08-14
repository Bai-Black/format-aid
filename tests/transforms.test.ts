import { describe, expect, it } from "vitest";
import { analyzeDocument } from "../src/paragraph-model";
import { formatLineRange, getEnterInsertion } from "../src/transforms";

describe("getEnterInsertion", () => {
  it.each([
    [false, true, true, "\n\n　　"],
    [false, true, false, "\n\n"],
    [false, false, true, "\n　　"],
    [false, false, false, "\n"],
    [true, true, true, "\n　　"],
    [true, true, false, "\n"],
  ])(
    "builds the expected insertion for blank=%s, double=%s, indent=%s",
    (blank, doubleEnter, indent, expected) => {
      expect(getEnterInsertion(blank, doubleEnter, indent)).toBe(expected);
    },
  );
});

describe("formatLineRange", () => {
  it("normalizes prose indentation to exactly two full-width spaces", () => {
    const result = formatLineRange(
      ["无缩进", "  半角缩进", "　　　全角缩进"],
      { indent: "fullwidth-2", paragraphSpacing: "no-blank" },
    );
    expect(result).toEqual(["　　无缩进", "　　半角缩进", "　　全角缩进"]);
  });

  it("preserves quote prefixes and indents quote bodies", () => {
    const result = formatLineRange(
      ["> 引用", "> >   嵌套引用"],
      { indent: "fullwidth-2", paragraphSpacing: "no-blank" },
    );
    expect(result).toEqual(["> 　　引用", "> > 　　嵌套引用"]);
  });

  it("normalizes internal prose gaps to exactly one blank line", () => {
    const result = formatLineRange(
      ["甲", "乙", "", "", "", "丙"],
      { indent: "no-indent", paragraphSpacing: "one-blank" },
    );
    expect(result).toEqual(["甲", "", "乙", "", "丙"]);
  });

  it("uses an empty quote marker as the quote paragraph separator", () => {
    const result = formatLineRange(
      ["> 甲", "> 乙", ">", ">", "> 丙"],
      { indent: "no-indent", paragraphSpacing: "one-blank" },
    );
    expect(result).toEqual(["> 甲", ">", "> 乙", ">", "> 丙"]);
  });

  it("does not bridge or rewrite excluded structures", () => {
    const input = ["甲", "", "# 标题", "", "乙", "- 列表"];
    expect(
      formatLineRange(input, { indent: "fullwidth-2", paragraphSpacing: "one-blank" }),
    ).toEqual(["　　甲", "", "# 标题", "", "　　乙", "- 列表"]);
  });

  it("can use full-document classifications for a selection inside a fence", () => {
    const document = "```\n    code\n```\n正文";
    const info = analyzeDocument(document);
    const selected = formatLineRange(
      ["    code"],
      { indent: "fullwidth-2", paragraphSpacing: "one-blank" },
      [info[1]],
    );
    expect(selected).toEqual(["    code"]);
  });

  it("formats a selected prose line that starts with four ASCII spaces", () => {
    const document = "    正文段落";
    const info = analyzeDocument(document);
    expect(info[0].kind).toBe("excluded");

    const selected = formatLineRange(
      [document],
      { indent: "no-indent", paragraphSpacing: "no-blank" },
      info,
    );
    expect(selected).toEqual(["正文段落"]);
  });

  it("removes prose indentation and internal blank lines when configured", () => {
    const result = formatLineRange(
      ["　　甲", "", "", "  乙"],
      { indent: "no-indent", paragraphSpacing: "no-blank" },
    );
    expect(result).toEqual(["甲", "乙"]);
  });
});
