import { EditorSelection, Prec, type Extension, type Range } from "@codemirror/state";
import {
  Decoration,
  type DecorationSet,
  EditorView,
  keymap,
  ViewPlugin,
  type ViewUpdate,
  WidgetType,
} from "@codemirror/view";
import { analyzeDocument, leadingWhitespaceLength } from "./paragraph-model";
import { getEnterInsertion } from "./transforms";
import type FormatAidPlugin from "./main";

class IndentWidget extends WidgetType {
  toDOM(view: EditorView): HTMLElement {
    const element = view.dom.ownerDocument.createElement("span");
    element.className = "format-aid-editor-indent";
    element.setAttribute("aria-hidden", "true");
    return element;
  }

  eq(): boolean {
    return true;
  }

  ignoreEvent(): boolean {
    return true;
  }
}

const indentWidget = new IndentWidget();

function isVisible(view: EditorView, from: number, to: number): boolean {
  return view.visibleRanges.some((range) => from <= range.to && to >= range.from);
}

function buildDecorations(view: EditorView, plugin: FormatAidPlugin): DecorationSet {
  const settings = plugin.settings;
  if (!settings.renderFirstLineIndent && !settings.renderParagraphSpacing) {
    return Decoration.none;
  }

  const lines = analyzeDocument(view.state.doc.toString());
  const ranges: Range<Decoration>[] = [];

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    if (line.kind !== "plain" || !isVisible(view, line.from, line.to)) continue;

    if (settings.renderParagraphSpacing) {
      const next = lines[index + 1];
      if (next?.kind === "plain" && next.containerKey === line.containerKey) {
        ranges.push(
          Decoration.line({
            class: "format-aid-editor-gap-after",
            attributes: {
              style: `--format-aid-editor-line-height: ${view.defaultLineHeight}px`,
            },
          }).range(line.from),
        );
      }
    }

    if (settings.renderFirstLineIndent) {
      const whitespaceLength = leadingWhitespaceLength(line.body);
      const indentFrom = line.from + line.bodyStart;
      if (whitespaceLength > 0) {
        ranges.push(
          Decoration.replace({ widget: indentWidget }).range(
            indentFrom,
            indentFrom + whitespaceLength,
          ),
        );
      } else {
        ranges.push(
          Decoration.widget({ widget: indentWidget, side: -1 }).range(indentFrom),
        );
      }
    }
  }

  return Decoration.set(ranges, true);
}

function blankLineCanUsePlugin(lines: ReturnType<typeof analyzeDocument>, index: number): boolean {
  const line = lines[index];
  if (line?.kind !== "blank" || line.containerKey !== "root") return false;

  for (let offset = 1; offset <= lines.length; offset += 1) {
    const before = lines[index - offset];
    if (before && before.kind !== "blank") return before.kind === "plain";
    const after = lines[index + offset];
    if (after && after.kind !== "blank") return after.kind === "plain";
    if (!before && !after) break;
  }
  return true;
}

function handleEnter(view: EditorView, plugin: FormatAidPlugin): boolean {
  const { autoDoubleEnter, autoIndentNewParagraph } = plugin.settings;
  if ((!autoDoubleEnter && !autoIndentNewParagraph) || view.composing) return false;
  if (view.state.selection.ranges.length !== 1) return false;

  const range = view.state.selection.main;
  const startLine = view.state.doc.lineAt(range.from);
  const endLine = view.state.doc.lineAt(range.to);
  if (startLine.number !== endLine.number) return false;

  const lines = analyzeDocument(view.state.doc.toString());
  const info = lines[startLine.number - 1];
  const isBlank = info.kind === "blank";
  if (info.kind !== "plain" && !(isBlank && blankLineCanUsePlugin(lines, info.index))) {
    return false;
  }

  const insertion = getEnterInsertion(isBlank, autoDoubleEnter, autoIndentNewParagraph);
  const change = isBlank
    ? { from: startLine.from, to: startLine.to, insert: insertion }
    : { from: range.from, to: range.to, insert: insertion };

  view.dispatch({
    changes: change,
    selection: EditorSelection.cursor(change.from + insertion.length),
    scrollIntoView: true,
    userEvent: "input.type",
  });
  return true;
}

export function createEditorExtension(plugin: FormatAidPlugin): Extension {
  const decorations = ViewPlugin.fromClass(
    class {
      decorations: DecorationSet;

      constructor(view: EditorView) {
        this.decorations = buildDecorations(view, plugin);
      }

      update(update: ViewUpdate): void {
        if (update.docChanged || update.viewportChanged || update.geometryChanged) {
          this.decorations = buildDecorations(update.view, plugin);
        }
      }
    },
    { decorations: (value) => value.decorations },
  );

  return [
    decorations,
    Prec.highest(
      keymap.of([
        {
          key: "Enter",
          run: (view) => handleEnter(view, plugin),
        },
      ]),
    ),
  ];
}
