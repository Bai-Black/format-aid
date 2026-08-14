// @vitest-environment happy-dom

import { EditorState } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { describe, expect, it } from "vitest";
import { createEditorExtension } from "../src/editor-extension";
import type FormatAidPlugin from "../src/main";

describe("editor paragraph spacing decoration", () => {
  it("adds a measured one-line gap after formatting removes the blank line", () => {
    const parent = document.createElement("div");
    document.body.append(parent);
    const plugin = {
      settings: {
        renderFirstLineIndent: false,
        renderParagraphSpacing: true,
        autoDoubleEnter: false,
        autoIndentNewParagraph: false,
        formatterIndent: "no-indent",
        formatterParagraphSpacing: "no-blank",
      },
    } as FormatAidPlugin;
    const view = new EditorView({
      parent,
      state: EditorState.create({
        doc: "甲\n\n乙",
        extensions: [createEditorExtension(plugin)],
      }),
    });

    expect(parent.querySelector(".format-aid-editor-gap-after")).toBeNull();
    view.dispatch({ changes: { from: 2, to: 3, insert: "" } });

    const firstLine = parent.querySelector<HTMLElement>(".cm-line");
    expect(firstLine?.classList.contains("format-aid-editor-gap-after")).toBe(true);
    expect(firstLine?.style.getPropertyValue("--format-aid-editor-line-height"))
      .toBe(`${view.defaultLineHeight}px`);
    view.destroy();
  });
});
