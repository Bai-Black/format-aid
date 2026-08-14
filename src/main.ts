import type { Extension } from "@codemirror/state";
import {
  Notice,
  Plugin,
  type Editor,
  type EditorPosition,
} from "obsidian";
import { createEditorExtension } from "./editor-extension";
import { analyzeDocument } from "./paragraph-model";
import { processReadingSection } from "./reading-renderer";
import {
  DEFAULT_SETTINGS,
  FormatAidSettingTab,
  type FormatAidSettings,
} from "./settings";
import { formatLineRange } from "./transforms";

const INDENT_CLASS = "format-aid-render-indent";
const SPACING_CLASS = "format-aid-render-spacing";

type LegacyFormatAidSettings = Omit<Partial<FormatAidSettings>, "formatterIndent"> & {
  formatterIndent?: FormatAidSettings["formatterIndent"] | "none";
  formatterBlankLine?: boolean;
};

export default class FormatAidPlugin extends Plugin {
  settings: FormatAidSettings = { ...DEFAULT_SETTINGS };
  private readonly editorExtensions: Extension[] = [];

  async onload(): Promise<void> {
    await this.loadSettings();
    this.applyDocumentClasses();

    this.editorExtensions.push(createEditorExtension(this));
    this.registerEditorExtension(this.editorExtensions);
    this.registerMarkdownPostProcessor((element, context) => {
      processReadingSection(element, context);
    });

    this.registerEvent(
      this.app.workspace.on("editor-menu", (menu, editor) => {
        if (editor.getSelection() === "") return;
        menu.addItem((item) =>
          item
            .setTitle("格式化文本")
            .setIcon("text")
            .onClick(() => this.formatSelection(editor)),
        );
      }),
    );
    this.registerEvent(
      this.app.workspace.on("layout-change", () => this.applyDocumentClasses()),
    );
    this.addSettingTab(new FormatAidSettingTab(this.app, this));
  }

  onunload(): void {
    for (const document of this.getWorkspaceDocuments()) {
      document.body.classList.remove(INDENT_CLASS, SPACING_CLASS);
    }
  }

  async changeSettings(patch: Partial<FormatAidSettings>): Promise<void> {
    Object.assign(this.settings, patch);
    await this.saveData(this.settings);
    this.applyDocumentClasses();
    this.editorExtensions.length = 0;
    this.editorExtensions.push(createEditorExtension(this));
    this.app.workspace.updateOptions();
  }

  private async loadSettings(): Promise<void> {
    const loaded = ((await this.loadData()) ?? {}) as LegacyFormatAidSettings;
    this.settings = {
      renderFirstLineIndent: loaded.renderFirstLineIndent ?? DEFAULT_SETTINGS.renderFirstLineIndent,
      renderParagraphSpacing: loaded.renderParagraphSpacing ?? DEFAULT_SETTINGS.renderParagraphSpacing,
      autoDoubleEnter: loaded.autoDoubleEnter ?? DEFAULT_SETTINGS.autoDoubleEnter,
      autoIndentNewParagraph:
        loaded.autoIndentNewParagraph ?? DEFAULT_SETTINGS.autoIndentNewParagraph,
      formatterIndent: loaded.formatterIndent === "fullwidth-2" ? "fullwidth-2" : "no-indent",
      formatterParagraphSpacing: loaded.formatterParagraphSpacing
        ?? (loaded.formatterBlankLine ? "one-blank" : "no-blank"),
    };
  }

  private getWorkspaceDocuments(): Set<Document> {
    const documents = new Set<Document>();
    if (typeof document !== "undefined") documents.add(document);
    this.app.workspace.iterateAllLeaves((leaf) => {
      documents.add(leaf.view.containerEl.ownerDocument);
    });
    return documents;
  }

  private applyDocumentClasses(): void {
    for (const document of this.getWorkspaceDocuments()) {
      document.body.classList.toggle(INDENT_CLASS, this.settings.renderFirstLineIndent);
      document.body.classList.toggle(SPACING_CLASS, this.settings.renderParagraphSpacing);
    }
  }

  private formatSelection(editor: Editor): void {
    const selectionFrom = editor.getCursor("from");
    const selectionTo = editor.getCursor("to");
    const startLine = selectionFrom.line;
    const endLine = selectionTo.ch === 0 && selectionTo.line > startLine
      ? selectionTo.line - 1
      : selectionTo.line;
    const documentText = editor.getValue();
    const documentLines = documentText.split("\n");
    const analyzed = analyzeDocument(documentText);
    const selectedLines = documentLines.slice(startLine, endLine + 1);
    const selectedInfo = analyzed.slice(startLine, endLine + 1);

    if (!selectedInfo.some((line) => line.formatterProse)) {
      new Notice("选区中没有可格式化的普通正文。");
      return;
    }

    const formattedLines = formatLineRange(
      selectedLines,
      {
        indent: this.settings.formatterIndent,
        paragraphSpacing: this.settings.formatterParagraphSpacing,
      },
      selectedInfo,
    );
    const from: EditorPosition = { line: startLine, ch: 0 };
    const to: EditorPosition = {
      line: endLine,
      ch: editor.getLine(endLine).length,
    };
    editor.replaceRange(formattedLines.join("\n"), from, to);
    editor.setSelection(from, {
      line: startLine + formattedLines.length - 1,
      ch: formattedLines.at(-1)?.length ?? 0,
    });
  }
}
