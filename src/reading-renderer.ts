import type { MarkdownPostProcessorContext } from "obsidian";
import { analyzeDocument, paragraphGapLines } from "./paragraph-model";

interface ReadingAnchor {
  gapElement: HTMLElement | null;
  paragraph: HTMLParagraphElement;
}

const EXCLUDED_ANCESTORS = "li, pre, table, thead, tbody, tfoot, .math, .frontmatter, .markdown-embed-title";

function createElement(document: Document, className: string): HTMLSpanElement {
  const element = document.createElement("span");
  element.className = className;
  element.setAttribute("aria-hidden", "true");
  return element;
}

function appendLineStart(
  fragment: DocumentFragment,
  document: Document,
  text: string,
): void {
  fragment.append(createElement(document, "format-aid-reading-indent"));
  const whitespace = text.match(/^[ \t\u3000]*/u)?.[0] ?? "";
  if (whitespace !== "") {
    const raw = createElement(document, "format-aid-reading-raw-indent");
    raw.textContent = whitespace;
    fragment.append(raw);
  }
  fragment.append(document.createTextNode(text.slice(whitespace.length)));
}

function insertInitialIndent(paragraph: HTMLParagraphElement): void {
  const document = paragraph.ownerDocument;
  const walker = document.createTreeWalker(paragraph, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      return node.parentElement?.closest("code") ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT;
    },
  });
  const firstText = walker.nextNode() as Text | null;
  const indent = createElement(document, "format-aid-reading-indent");
  if (!firstText) {
    paragraph.prepend(indent);
    return;
  }

  const whitespace = firstText.data.match(/^[ \t\u3000]*/u)?.[0] ?? "";
  firstText.parentNode?.insertBefore(indent, firstText);
  if (whitespace === "") return;

  const raw = createElement(document, "format-aid-reading-raw-indent");
  raw.textContent = whitespace;
  firstText.parentNode?.insertBefore(raw, firstText);
  firstText.data = firstText.data.slice(whitespace.length);
}

function replaceSoftBreaks(paragraph: HTMLParagraphElement): void {
  const document = paragraph.ownerDocument;
  const walker = document.createTreeWalker(paragraph, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      return node.parentElement?.closest("code") ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT;
    },
  });
  const textNodes: Text[] = [];
  let current: Node | null;
  while ((current = walker.nextNode())) textNodes.push(current as Text);

  for (const textNode of textNodes) {
    if (!/[\r\n]/u.test(textNode.data)) continue;
    const parts = textNode.data.split(/\r?\n/u);
    const fragment = document.createDocumentFragment();
    fragment.append(document.createTextNode(parts[0]));

    for (let index = 1; index < parts.length; index += 1) {
      const nativeSpace = createElement(document, "format-aid-reading-native-softbreak");
      nativeSpace.textContent = " ";
      const renderedBreak = document.createElement("br");
      renderedBreak.className = "format-aid-reading-rendered-softbreak";
      const gap = createElement(document, "format-aid-reading-gap");
      gap.style.setProperty("--format-aid-gap-height", "1lh");
      fragment.append(nativeSpace, renderedBreak, gap);
      appendLineStart(fragment, document, parts[index]);
    }

    textNode.replaceWith(fragment);
  }

  insertInitialIndent(paragraph);
}

function addHardBreakAnchors(paragraph: HTMLParagraphElement): void {
  const document = paragraph.ownerDocument;
  const originalBreaks = [...paragraph.querySelectorAll("br:not(.format-aid-reading-rendered-softbreak)")];
  for (const breakElement of originalBreaks) {
    const gap = createElement(document, "format-aid-reading-gap");
    gap.style.setProperty("--format-aid-gap-height", "1lh");
    const indent = createElement(document, "format-aid-reading-indent");
    breakElement.after(gap, indent);
  }
}

function isEligible(paragraph: HTMLParagraphElement): boolean {
  return paragraph.closest(EXCLUDED_ANCESTORS) === null;
}

function sameContainer(first: HTMLParagraphElement, second: HTMLParagraphElement): boolean {
  return first.parentElement === second.parentElement
    && first.nextElementSibling === second;
}

export function processReadingSection(
  root: HTMLElement,
  context: MarkdownPostProcessorContext,
): void {
  const paragraphs = [
    ...(root.matches("p") ? [root as HTMLParagraphElement] : []),
    ...root.querySelectorAll<HTMLParagraphElement>("p"),
  ].filter(isEligible);
  const anchors: ReadingAnchor[] = [];
  let previousParagraph: HTMLParagraphElement | null = null;

  for (const paragraph of paragraphs) {
    if (paragraph.dataset.formatAidProcessed === "true") continue;
    paragraph.dataset.formatAidProcessed = "true";
    paragraph.classList.add("format-aid-reading-paragraph");
    replaceSoftBreaks(paragraph);
    addHardBreakAnchors(paragraph);
    const paragraphAnchors: ReadingAnchor[] = [
      { gapElement: null, paragraph },
      ...Array.from(paragraph.querySelectorAll<HTMLElement>(".format-aid-reading-gap"))
        .map((gapElement) => ({ gapElement, paragraph })),
    ];

    if (previousParagraph && sameContainer(previousParagraph, paragraph)) {
      const gap = createElement(paragraph.ownerDocument, "format-aid-reading-gap");
      gap.style.setProperty("--format-aid-gap-height", "1lh");
      paragraph.prepend(gap);
      paragraph.classList.add("format-aid-reading-managed-before");
      previousParagraph.classList.add("format-aid-reading-managed-after");
      paragraphAnchors[0].gapElement = gap;
    }

    anchors.push(...paragraphAnchors);
    previousParagraph = paragraph;
  }

  const section = context.getSectionInfo(root);
  if (!section) return;
  const sourceLines = analyzeDocument(section.text);
  const proseLines = sourceLines.filter((line) => line.kind === "plain");
  if (proseLines.length !== anchors.length) return;

  for (let index = 1; index < anchors.length; index += 1) {
    const gap = anchors[index].gapElement;
    if (!gap) continue;
    const gapLines = paragraphGapLines(
      sourceLines,
      proseLines[index - 1].index,
      proseLines[index].index,
    );
    if (gapLines !== null) {
      gap.style.setProperty("--format-aid-gap-height", `${gapLines}lh`);
    }
  }
}
