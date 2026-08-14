// @vitest-environment happy-dom

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

describe("editor paragraph spacing CSS", () => {
  it("survives Obsidian's more specific CodeMirror line padding rule", () => {
    const pluginStyles = readFileSync(resolve(process.cwd(), "styles.css"), "utf8");
    document.head.innerHTML = `
      <style>${pluginStyles}</style>
      <style>
        .markdown-source-view.mod-cm6 .cm-line { padding: 0 2px; }
      </style>
    `;
    document.body.innerHTML = `
      <div class="markdown-source-view mod-cm6">
        <div class="cm-line format-aid-editor-gap-after"
             style="--format-aid-editor-line-height: 24px">第一段</div>
        <div class="cm-line">第二段</div>
      </div>
    `;

    const line = document.querySelector<HTMLElement>(".format-aid-editor-gap-after");
    expect(line).not.toBeNull();
    expect(getComputedStyle(line!).paddingBottom).toBe("24px");
  });
});
