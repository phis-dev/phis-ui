import "server-only";

import renderHtml from "dom-serializer";
import { parseDocument } from "htmlparser2";

import { trBulk, trBulkForLocale, trStoredBulkForLocale } from "../../../server-helpers/translate";
import type { PhiBlockRuntime } from "../../../types";
import { sanitizePhiHtmlWidgetMarkup } from "./html-content";

type HtmlNode = {
  type: string;
  name?: string;
  attribs?: Record<string, string>;
  children?: HtmlNode[];
  parent?: HtmlNode | null;
};

const SEMANTIC_HTML_BLOCKS = new Set([
  "p",
  "div",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "li",
  "blockquote",
  "td",
  "th",
]);

function isElement(node: HtmlNode) {
  return node.type === "tag" || node.type === "script" || node.type === "style";
}

function hasSemanticDescendant(node: HtmlNode): boolean {
  return (node.children ?? []).some((child) =>
    (isElement(child) && SEMANTIC_HTML_BLOCKS.has(child.name?.toLowerCase() ?? "")) ||
    hasSemanticDescendant(child));
}

function collectSemanticBlocks(node: HtmlNode, result: HtmlNode[]) {
  if (
    isElement(node) &&
    SEMANTIC_HTML_BLOCKS.has(node.name?.toLowerCase() ?? "") &&
    !hasSemanticDescendant(node)
  ) {
    result.push(node);
    return;
  }
  for (const child of node.children ?? []) {
    collectSemanticBlocks(child, result);
  }
}

function markCodeAsNonTranslatable(node: HtmlNode) {
  if (isElement(node) && (node.name === "code" || node.name === "pre")) {
    node.attribs = { ...(node.attribs ?? {}), translate: "no" };
  }
  for (const child of node.children ?? []) {
    markCodeAsNonTranslatable(child);
  }
}

function renderNodes(nodes: readonly HtmlNode[]) {
  return nodes.map((node) => renderHtml(
    node as Parameters<typeof renderHtml>[0],
    { encodeEntities: "utf8" },
  )).join("");
}

function hasVisibleText(html: string) {
  return html.replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").trim().length > 0;
}

/**
 * `sanitizedHtml` has been through `sanitizePhiHtmlWidgetMarkup` already; what comes back from the
 * translation store is sanitised here. With `storedOnly` no provider is asked, and the fragment stays whole
 * in its source language as soon as the store lacks one of its texts.
 */
export async function translateSemanticHtml(
  sanitizedHtml: string,
  sourceLocale?: string,
  /** The render's locale. Without it the request's is asked, and a static render has no request. */
  locale?: string,
  /** The render's runtime, when the caller holds one: the Site's store is then named, not looked up in the request. */
  runtime?: Pick<PhiBlockRuntime, "site">,
  storedOnly = false,
) {
  if (!sanitizedHtml) {
    return "";
  }
  const document = parseDocument(sanitizedHtml) as unknown as HtmlNode;
  markCodeAsNonTranslatable(document);
  const blocks: HtmlNode[] = [];
  collectSemanticBlocks(document, blocks);
  const units = (blocks.length > 0 ? blocks : [document])
    .map((node) => ({ node, html: renderNodes(node.children ?? []) }))
    .filter((unit) => hasVisibleText(unit.html));
  if (units.length === 0) {
    return sanitizedHtml;
  }
  const msgs = units.map((unit) => unit.html);
  const translated = storedOnly
    ? await trStoredBulkForLocale(locale, msgs, 0, "html", sourceLocale, runtime)
    : locale
      ? await trBulkForLocale(locale, msgs, 0, "html", sourceLocale, runtime)
      : await trBulk(msgs, 0, "html", sourceLocale);
  if (storedOnly && translated.includes(null)) {
    return sanitizedHtml;
  }
  units.forEach((unit, index) => {
    const fragment = parseDocument(translated[index] ?? unit.html) as unknown as HtmlNode;
    unit.node.children = fragment.children ?? [];
    for (const child of unit.node.children) {
      child.parent = unit.node;
    }
  });
  return sanitizePhiHtmlWidgetMarkup(renderNodes(document.children ?? []));
}
