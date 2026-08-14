// @vitest-environment happy-dom

import { describe, expect, it } from "vitest";
import type { MarkdownPostProcessorContext } from "obsidian";
import { processReadingSection } from "../src/reading-renderer";

function contextFor(text: string): MarkdownPostProcessorContext {
  return {
    docId: "test",
    sourcePath: "test.md",
    frontmatter: null,
    addChild: () => undefined,
    getSectionInfo: () => ({ text, lineStart: 0, lineEnd: text.split("\n").length - 1 }),
  } as unknown as MarkdownPostProcessorContext;
}

describe("processReadingSection", () => {
  it("keeps native content while adding normalized soft breaks, indents, and gaps", () => {
    const root = document.createElement("div");
    root.innerHTML = "<p>甲\n乙</p><p>　　丙</p>";

    processReadingSection(root, contextFor("甲\n乙\n\n\n丙"));

    const paragraphs = root.querySelectorAll("p");
    expect(paragraphs[0].textContent).toContain("甲 乙");
    expect(paragraphs[0].querySelector(".format-aid-reading-native-softbreak")).not.toBeNull();
    expect(paragraphs[0].querySelector(".format-aid-reading-rendered-softbreak")).not.toBeNull();
    expect(paragraphs[0].querySelector<HTMLElement>(".format-aid-reading-gap")?.style
      .getPropertyValue("--format-aid-gap-height"))
      .toBe("1lh");
    expect(paragraphs[1].querySelector(".format-aid-reading-raw-indent")?.textContent)
      .toBe("　　");
    expect(paragraphs[1].querySelector<HTMLElement>(".format-aid-reading-gap")?.style
      .getPropertyValue("--format-aid-gap-height"))
      .toBe("2lh");
    expect(paragraphs[0].classList.contains("format-aid-reading-managed-after")).toBe(true);
    expect(paragraphs[1].classList.contains("format-aid-reading-managed-before")).toBe(true);
  });

  it("formats quote prose but skips list paragraphs", () => {
    const root = document.createElement("div");
    root.innerHTML = "<ul><li><p>列表</p></li></ul><blockquote><p>引用\n正文</p></blockquote>";

    processReadingSection(root, contextFor("- 列表\n> 引用\n> 正文"));

    const listParagraph = root.querySelector<HTMLElement>("li p");
    const quoteParagraph = root.querySelector<HTMLElement>("blockquote p");
    expect(listParagraph?.dataset.formatAidProcessed).toBeUndefined();
    expect(quoteParagraph?.dataset.formatAidProcessed).toBe("true");
    expect(quoteParagraph?.querySelectorAll(".format-aid-reading-indent")).toHaveLength(2);
  });

  it("is idempotent when a processor is invoked twice on the same section", () => {
    const root = document.createElement("div");
    root.innerHTML = "<p>甲\n乙</p>";
    const context = contextFor("甲\n乙");

    processReadingSection(root, context);
    processReadingSection(root, context);

    expect(root.querySelectorAll(".format-aid-reading-native-softbreak")).toHaveLength(1);
    expect(root.querySelectorAll(".format-aid-reading-indent")).toHaveLength(2);
  });
});
