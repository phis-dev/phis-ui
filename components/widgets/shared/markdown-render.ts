import { cache } from "react";
import { unified } from "unified";
import remarkParse from "remark-parse";
import remarkGfm from "remark-gfm";

import { definePhiRequestMemoWith } from "../../../server-helpers/request-memo";
import { trBulk, trBulkForLocale, trStoredBulkForLocale } from "../../../server-helpers/translate";
import type { PhiTextTranslation } from "../../../helpers/text-translation";
import type { PhiBlockRuntime, PhiRenderableBlockRenderMode } from "../../../types";
import type { PhiCmsResolvedContent } from "../../../types/cms";
import type { PhiMarkdownTocHeading } from "../../../types/markdown";
import type { PhiMarkdownBlock, PhiMarkdownFigure, PhiMarkdownInline, PhiMarkdownTableAlign, PhiMarkdownTableEmbed } from "./markdown-body-client";
import type { PhiPublicMediaAssetReference } from "../../../types/media";
import type { PhiMarkdownImageFloat } from "../../../types/core-widget-placements";
import { resolvePhiImagePresentation } from "../../media/image-presentation";
import { isPhiMediaSvgContentType } from "../../../constants/media";
import {
  readPhiMarkdownImageAddress,
  resolvePhiMarkdownImageAspectRatioCss,
  resolvePhiMarkdownImageAspectRatioValue,
  type PhiMarkdownFigureFloat,
  type PhiMarkdownImageAspectRatio,
  type PhiMarkdownImageFloatWidth,
  PHI_MARKDOWN_IMAGE_FLOAT_WIDTH_DEFAULT,
} from "./markdown-image-vocabulary";
import { resolveExternalDocumentUrl } from "./external-document-link";
import { resolvePhiCodeLanguage, tokenizePhiCode } from "./markdown-code-tokens";
import { readPhiInternalReference, type PhiPageReference } from "../../../types/references";
import type { PhiTableEmbedReference } from "../../../types/table-embed";
import { resolvePhiWidgetInternalReferences } from "../helpers/internal-reference-resolver.server";
import { protectPhiMailHref, splitPhiMailAddresses } from "../../../helpers/protected-mail";
import { resolvePhiWidgetSourceUrl } from "../helpers/widget-source-url";
import {
  buildMarkdownTranslationUnit,
  readMarkdownTranslationUnit,
  type MarkdownTranslationUnit,
} from "./markdown-translation-unit";

type MarkdownNode = {
  type: string;
  value?: string;
  depth?: number;
  ordered?: boolean;
  start?: number;
  url?: string;
  alt?: string;
  title?: string;
  /** A fenced block's info string, up to its first space. Absent on an indented code block. */
  lang?: string;
  children?: MarkdownNode[];
  /**
   * A link to a Page that does not resolve in this render (an indexer's, another Area's): its text is
   * drawn without the link, but it is still sent to translation as the link it is, so the unit reads
   * the same whether the address resolved or not.
   */
  unlinked?: boolean;
  /** GFM tables: one alignment per column, as the delimiter row states it. */
  align?: (string | null)[];
  /** Where the node stands in the source; a table reads its delimiter row from there. */
  position?: { start: { line: number }; end: { line: number } };
};

/**
 * Where Markdown comes from and how it is turned into blocks: inline text, a stored content field, or a
 * document fetched by URL, translated or not, with heading ids under a prefix of its own.
 *
 * The Foundation's, because more than the Core Markdown Widget renders Markdown -- the table of contents
 * reads the same headings, a News entry draws its body with it. The Widget's config carries these
 * fields among its own and is passed as it is.
 */
export type PhiMarkdownSourceConfig = {
  sourceMode?: "inline" | "url";
  markdown?: string;
  widgetId?: string | number | null;
  sourceUrl?: string;
  sourceLocale?: string;
  revalidateSeconds?: number;
  /** As the Widget's flags say (`helpers/text-translation.ts`); absent, translated. */
  translate?: PhiTextTranslation;
  /** The label above the text: a text of the document like any other, in `MarkdownRenderData.eyebrow`. */
  eyebrow?: string;
  /** Tells the translation which text this is; every paragraph, heading and picture text of the document goes under it. */
  translationContext?: string;
  tocKey?: string;
  resolvedContent?: PhiCmsResolvedContent | null;
  renderMode?: PhiRenderableBlockRenderMode;
  /**
   * How much of the document is wanted. `first-paragraph` is a teaser's: the document is parsed whole and
   * cut to its first paragraph before anything is translated, so a card under an entry does not pay a
   * provider for paragraphs nobody is shown. `document`, the default, is all of it.
   */
  extent?: "document" | "first-paragraph";
  /**
   * How many levels a heading moves down, element and size together, for a text that stands under a title
   * of its own: an entry's text under its title, `#` an `h2` at step 2 under a detail Page's `h1`, an `h3`
   * at step 3 under a list's `h2`. Set by the code that draws such a text, never authored; a Markdown
   * Widget's text has none and stands one element under the page's `h1` (`markdown-body-client.tsx`).
   * The heading's `level` stays the Markdown's own.
   */
  headingOffset?: number;
  /** What every picture in the text does, unless its own address says otherwise (`markdown-image-vocabulary.ts`). */
  imageAspectRatio?: PhiMarkdownImageAspectRatio;
  imageFloat?: PhiMarkdownImageFloat;
  imageFloatWidth?: PhiMarkdownImageFloatWidth;
};

/** What the Widget says for every picture of its text; a picture's own address says otherwise. */
type MarkdownImageDefaults = {
  aspectRatio?: PhiMarkdownImageAspectRatio;
  float?: PhiMarkdownImageFloat;
  floatWidth?: PhiMarkdownImageFloatWidth;
};

/** A Media picture found in the text, by the address its image node carries after the projection. */
type MarkdownFigureSource = {
  asset: PhiPublicMediaAssetReference;
  aspectRatio?: PhiMarkdownImageAspectRatio;
  float?: PhiMarkdownFigureFloat;
  floatWidth?: PhiMarkdownImageFloatWidth;
};

/** Who draws a text's Table embeds (TABLES.md); absent, each is its caption. */
export type PhiMarkdownTableEmbedResolver = (
  embeds: readonly { caption: string; reference: PhiTableEmbedReference }[],
) => Promise<readonly PhiMarkdownTableEmbed[]>;

const MARKDOWN_DEFAULT_REVALIDATE_SECONDS = 14400;

export type MarkdownRenderData = {
  blocks: PhiMarkdownBlock[];
  headings: PhiMarkdownTocHeading[];
  eyebrow?: string;
};

type MarkdownMapContext = {
  /** The source's lines, for what the tree does not keep: the length of a table's delimiter cells. */
  sourceLines: readonly string[];
  headings: PhiMarkdownTocHeading[];
  headingIdCounts: Map<string, number>;
  headingIdPrefix: string | null;
  /** Stamped on every heading as its `offset` (`PhiMarkdownSourceConfig.headingOffset`). */
  headingOffset: number;
};

function normalizeMarkdownSourceUrl(sourceUrl: string, publicUrl: string | null | undefined) {
  const trimmed = resolvePhiWidgetSourceUrl(sourceUrl, publicUrl);
  const githubBlobMatch = trimmed.match(
    /^https:\/\/github\.com\/([^/]+)\/([^/]+)\/blob\/([^/]+)\/(.+)$/,
  );

  if (!githubBlobMatch) {
    return trimmed;
  }

  const [, owner, repo, ref, path] = githubBlobMatch;
  return `https://raw.githubusercontent.com/${owner}/${repo}/${ref}/${path}`;
}

const loadRemoteMarkdown = cache(async function loadRemoteMarkdown(
  resolvedUrl: string,
  revalidateSeconds: number,
) {
  const response = await fetch(resolvedUrl, {
    ...(revalidateSeconds > 0
      ? { next: { revalidate: revalidateSeconds } }
      : { cache: "no-store" as const }),
    headers: {
      accept: "text/markdown, text/plain;q=0.9, */*;q=0.1",
    },
  });

  if (!response.ok) {
    throw new Error(`Failed to load markdown from ${resolvedUrl}: ${response.status}`);
  }

  return response.text();
});

function parseMarkdown(markdown: string) {
  return unified().use(remarkParse).use(remarkGfm).parse(markdown) as MarkdownNode;
}

/*
 * A picture written into the text itself may also be a data URL of an image type -- the one way a Module
 * brings a drawing with its copy, since it cannot put a file into the Site's `public/`. An `<img>` runs
 * nothing it loads, an SVG's scripts included, so the type list is what keeps this a picture. Links
 * stay on the scheme list above, and a fetched document gets no data URLs at all.
 */
const PHI_INLINE_IMAGE_DATA_URL = /^data:image\/(?:png|jpeg|gif|webp|svg\+xml)[;,]/iu;

/*
 * The address a reader is sent to for the document the text was fetched from. GitHub serves a file's
 * bytes on one host and its page on another; the bytes are what the Widget reads and what a picture
 * needs, but a link in the text means the page -- a neighbouring document opened as raw text in a new
 * tab is the source, not the document. Any other host is its own page.
 */
function readExternalDocumentPageUrl(sourceUrl: string) {
  const githubRawMatch = sourceUrl.match(/^https:\/\/raw\.githubusercontent\.com\/([^/]+)\/([^/]+)\/([^/]+)\/(.+)$/u);
  if (!githubRawMatch) return sourceUrl;
  const [, owner, repo, ref, path] = githubRawMatch;
  return `https://github.com/${owner}/${repo}/blob/${ref}/${path}`;
}

function projectExternalMarkdownNodes(
  nodes: MarkdownNode[] | undefined,
  sourceUrl: string,
  pageUrl = readExternalDocumentPageUrl(sourceUrl),
): MarkdownNode[] {
  return (nodes ?? []).flatMap((node) => {
    const children = projectExternalMarkdownNodes(node.children, sourceUrl, pageUrl);
    if (node.type === "link") {
      const url = resolveExternalDocumentUrl(node.url ?? "", pageUrl);
      return url ? [{ ...node, url, children }] : children;
    }
    if (node.type === "image") {
      const url = resolveExternalDocumentUrl(node.url ?? "", sourceUrl);
      return url ? [{ ...node, url, children }] : [];
    }
    return [{ ...node, ...(node.children ? { children } : {}) }];
  });
}

async function projectInternalMarkdownNodes(
  tree: MarkdownNode,
  runtime: Pick<PhiBlockRuntime, "site" | "locale" | "area" | "viewer">,
): Promise<{ figures: Map<string, MarkdownFigureSource>; embeds: Map<string, PhiTableEmbedReference> }> {
  const pageReferences: PhiPageReference[] = [];
  const assetIds: number[] = [];
  const figures = new Map<string, MarkdownFigureSource>();
  const embeds = new Map<string, PhiTableEmbedReference>();
  const collect = (nodes: MarkdownNode[] | undefined) => {
    for (const node of nodes ?? []) {
      if (node.type === "link" || node.type === "image") {
        const reference = readPhiInternalReference(node.type === "image" ? readPhiMarkdownImageAddress(node.url ?? "").reference : node.url);
        if (reference?.kind === "page") pageReferences.push(reference.reference);
        if (reference?.kind === "asset") assetIds.push(reference.assetId);
      }
      collect(node.children);
    }
  };
  collect(tree.children);
  const resolved = await resolvePhiWidgetInternalReferences({ runtime, pageReferences, assetIds });
  const project = (nodes: MarkdownNode[] | undefined, lone = false): MarkdownNode[] => (nodes ?? []).flatMap((node) => {
    const children = project(node.children, node.type === "paragraph" && node.children?.filter((child) => child.value?.trim() !== "").length === 1);
    if (node.type === "link") {
      const reference = readPhiInternalReference(node.url);
      if (reference?.kind === "page") {
        const path = resolved.pagePaths.get(reference.reference);
        return path
          ? [{ ...node, url: `${path}${reference.fragment ? `#${encodeURIComponent(reference.fragment)}` : ""}`, children }]
          : [{ ...node, url: "", unlinked: true, children }];
      }
      if ((node.url ?? "").startsWith("/") || (!/^(?:https?:|mailto:|tel:|#)/iu.test(node.url ?? ""))) return children;
      return [{ ...node, children }];
    }
    if (node.type === "image") {
      // A Module's Table (TABLES.md): alone in a paragraph it keeps an address, as a figure does; else its caption.
      const table = node.url?.trim().match(/^phis:table\/([^?]*)\??(.*)$/su);
      if (table && !lone) return [{ type: "text", value: node.alt ?? "" }];
      if (table) {
        const src = `phi-table-embed:${embeds.size}`;
        embeds.set(src, { embedKey: table[1]!, params: [...new URLSearchParams(table[2])] });
        return [{ ...node, url: src, children }];
      }
      const address = readPhiMarkdownImageAddress(node.url ?? "");
      const reference = readPhiInternalReference(address.reference);
      if (reference?.kind === "asset") {
        const asset = resolved.assets.get(reference.assetId);
        if (!asset) return [];
        /*
         * Each picture gets an address of its own, so two pictures of one Asset can say different things:
         * the fragment never reaches the server, and it travels with the address through a translation.
         */
        const src = `${asset.deliveryUrl}#phi-figure-${figures.size}`;
        figures.set(src, {
          asset,
          ...(address.aspectRatio ? { aspectRatio: address.aspectRatio } : {}),
          ...(address.float ? { float: address.float } : {}),
          ...(address.floatWidth ? { floatWidth: address.floatWidth } : {}),
        });
        return [{ ...node, url: src, children }];
      }
      if (!/^https?:/iu.test(node.url ?? "") && !PHI_INLINE_IMAGE_DATA_URL.test(node.url ?? "")) return [];
      return [{ ...node, children }];
    }
    return [{ ...node, ...(node.children ? { children } : {}) }];
  });
  tree.children = project(tree.children);
  return { figures, embeds };
}

/*
 * A paragraph that is one Media picture and nothing else is a figure: a block of its own, drawn by the
 * house's picture Control -- optimised, sized, its box reserved and its corners the Theme's. A picture in
 * the middle of a sentence, or one on somebody else's server, stays the plain picture it was. A lone embed is a Table.
 */
function promoteMarkdownFigures(
  blocks: PhiMarkdownBlock[],
  figures: ReadonlyMap<string, MarkdownFigureSource>,
  defaults: MarkdownImageDefaults,
  embeds: ReadonlyMap<string, PhiTableEmbedReference>,
  found: [PhiMarkdownTableEmbed, PhiTableEmbedReference][],
): PhiMarkdownBlock[] {
  if (figures.size + embeds.size === 0) return blocks;
  return blocks.map((block): PhiMarkdownBlock => {
    if (block.kind === "blockquote") return { ...block, children: promoteMarkdownFigures(block.children, figures, defaults, embeds, found) };
    if (block.kind === "list") return { ...block, items: block.items.map((item) => promoteMarkdownFigures(item, figures, defaults, embeds, found)) };
    if (block.kind !== "paragraph") return block;
    const content = block.inlines.filter((inline) => !(inline.kind === "text" && !inline.text.trim()));
    const only = content.length === 1 ? content[0] : null;
    const source = only?.kind === "image" ? figures.get(only.src) : undefined;
    const reference = only?.kind === "image" ? embeds.get(only.src) : undefined;
    if (only?.kind === "image" && reference) {
      const embed = { kind: "table_embed" as const, caption: only.alt.trim(), table: null, notice: null };
      found.push([embed, reference]);
      return embed;
    }
    if (!only || only.kind !== "image" || !source) return block;
    return { kind: "image", image: buildMarkdownFigure(only, source, defaults) };
  });
}

function buildMarkdownFigure(
  image: Extract<PhiMarkdownInline, { kind: "image" }>,
  source: MarkdownFigureSource,
  defaults: MarkdownImageDefaults,
): PhiMarkdownFigure {
  const aspectRatio = source.aspectRatio ?? defaults.aspectRatio ?? "auto";
  const frameAspectRatio = resolvePhiMarkdownImageAspectRatioValue(aspectRatio);
  const { asset } = source;
  const presentation = resolvePhiImagePresentation({
    sourceKind: "asset",
    assetId: asset.id,
    variantKey: null,
    variantVersion: asset.variantVersion,
    deliveryRevision: asset.deliveryRevision,
    originalUrl: asset.deliveryUrl,
    focalRect: asset.focalRect,
    sourceWidth: asset.width,
    sourceHeight: asset.height,
    frameAspectRatio,
  });
  return {
    presentation,
    alt: (image.alt || asset.altText || "").trim(),
    ...(image.title ? { title: image.title } : {}),
    blurDataUrl: asset.blurDataUrl,
    // Only a public Asset resolves here; the optimiser takes every original that is not an SVG.
    optimizable: !isPhiMediaSvgContentType(asset.contentType),
    aspectRatio: resolvePhiMarkdownImageAspectRatioCss(aspectRatio),
    float: source.float ?? defaults.float ?? "none",
    floatWidth: source.floatWidth ?? defaults.floatWidth ?? PHI_MARKDOWN_IMAGE_FLOAT_WIDTH_DEFAULT,
  };
}

function mapInlineNodes(nodes: MarkdownNode[] | undefined): PhiMarkdownInline[] {
  return (nodes ?? []).flatMap((node) => {
    switch (node.type) {
      case "text":
        return [{ kind: "text", text: node.value ?? "" }] as const;
      case "strong":
        return [{ kind: "strong", children: mapInlineNodes(node.children) }] as const;
      case "emphasis":
        return [{ kind: "emphasis", children: mapInlineNodes(node.children) }] as const;
      case "delete":
        return [{ kind: "delete", children: mapInlineNodes(node.children) }] as const;
      case "inlineCode":
        return [{ kind: "inline_code", text: node.value ?? "" }] as const;
      case "link": {
        if (node.unlinked) return mapInlineNodes(node.children);
        const href = node.url?.trim() ?? "";
        return [{
          kind: "link",
          href,
          external: /^https?:\/\//.test(href),
          children: mapInlineNodes(node.children),
        }] as const;
      }
      case "image": {
        const title = node.title?.trim() ?? "";
        return node.url
          ? [{ kind: "image", src: node.url, alt: node.alt ?? "", ...(title ? { title } : {}) }] as const
          : [];
      }
      case "break":
        return [{ kind: "break" }] as const;
      default:
        return mapInlineNodes(node.children);
    }
  });
}

type MarkdownTranslationUnitEntry = {
  node: MarkdownNode;
  unit: MarkdownTranslationUnit;
};

function collectMarkdownTranslationUnits(node: MarkdownNode, units: MarkdownTranslationUnitEntry[]) {
  if (node.type === "heading" || node.type === "paragraph" || node.type === "tableCell") {
    const unit = buildMarkdownTranslationUnit(node.children);
    if (unit.translatable || unit.slots.some((slot) => slot.kind === "image")) {
      units.push({ node, unit });
    }
    return;
  }
  if (node.type === "code" || node.type === "inlineCode" || node.type === "html") {
    return;
  }
  for (const child of node.children ?? []) {
    collectMarkdownTranslationUnits(child, units);
  }
}

/*
 * The render's own locale where there is one. A static render has no request to ask: `trBulk` reads the
 * locale from the request headers, finds none, and answers in the Site's default -- which left every
 * static Public page's body in its source language under a translated header.
 */
function translateUnits(
  locale: string | undefined,
  msgs: string[],
  format: "html" | "text",
  sourceLocale?: string,
  runtime?: Pick<PhiBlockRuntime, "site">,
  context?: string,
) {
  const ctx = context || 0;
  return locale
    ? trBulkForLocale(locale, msgs, ctx, format, sourceLocale, runtime)
    : trBulk(msgs, ctx, format, sourceLocale);
}

type MarkdownTextAnswers = { units: readonly string[]; imageTexts: readonly string[]; eyebrow: readonly string[] };

/**
 * The answers for a document's texts, in order, or `null` where the document is to be read as written:
 * nothing is translated, or only stored translations are asked for and the store lacks one of its texts.
 * The eyebrow is a label with a request of its own: it takes none of the text's `context`.
 */
async function translateMarkdownTexts(
  units: readonly string[],
  imageTexts: readonly string[],
  eyebrow: readonly string[],
  translation: PhiTextTranslation,
  locale: string | undefined,
  sourceLocale: string | undefined,
  runtime: Pick<PhiBlockRuntime, "site"> | undefined,
  context: string | undefined,
): Promise<MarkdownTextAnswers | null> {
  if (translation === false) return null;
  if (translation === "stored") {
    const read = async (msgs: readonly string[], format: "html" | "text", ctx = context, from = sourceLocale) => msgs.length > 0
      ? trStoredBulkForLocale(locale, [...msgs], ctx || 0, format, from, runtime)
      : [];
    const [storedUnits, storedImageTexts, storedEyebrow] = await Promise.all([
      read(units, "html"), read(imageTexts, "text"), read(eyebrow, "text", "", ""),
    ]);
    const complete = (answers: Array<string | null>): answers is string[] => answers.every((answer) => answer !== null);
    return complete(storedUnits) && complete(storedImageTexts) && complete(storedEyebrow)
      ? { units: storedUnits, imageTexts: storedImageTexts, eyebrow: storedEyebrow }
      : null;
  }
  const [answeredUnits, answeredImageTexts, answeredEyebrow] = await Promise.all([
    units.length > 0 ? translateUnits(locale, [...units], "html", sourceLocale, runtime, context) : [],
    imageTexts.length > 0 ? translateUnits(locale, [...imageTexts], "text", sourceLocale, runtime, context) : [],
    eyebrow.length > 0 ? translateUnits(locale, [...eyebrow], "text", undefined, runtime) : [],
  ]);
  return { units: answeredUnits, imageTexts: answeredImageTexts, eyebrow: answeredEyebrow };
}

async function buildMarkdownInlineMap(
  tree: MarkdownNode,
  translation: PhiTextTranslation,
  eyebrow: string | undefined,
  sourceLocale?: string,
  locale?: string,
  runtime?: Pick<PhiBlockRuntime, "site">,
  translationContext?: string,
) {
  const units: MarkdownTranslationUnitEntry[] = [];
  collectMarkdownTranslationUnits(tree, units);
  const sent = units.filter((entry) => entry.unit.translatable);
  /*
   * A picture's alt text and title are prose and translate as plain text, each on its own: they are
   * separate sentences from the one the picture stands in, and asked for together a translator merged
   * them and re-split them at another point. They are collected across every unit so this stays one
   * request.
   */
  const imageTexts = units.flatMap(({ unit }) => unit.slots.flatMap((slot) => slot.kind !== "image"
    ? []
    : (["alt", "title"] as const).flatMap((field) => slot[field].trim() ? [{ slot, field, text: slot[field] }] : [])));
  const answers = await translateMarkdownTexts(
    sent.map((entry) => entry.unit.html),
    imageTexts.map((entry) => entry.text),
    eyebrow ? [eyebrow] : [],
    translation,
    locale,
    sourceLocale,
    runtime,
    translationContext,
  );
  const translated = new Map<MarkdownTranslationUnitEntry, string>();
  if (answers) {
    sent.forEach((entry, index) => translated.set(entry, answers.units[index] || entry.unit.html));
    imageTexts.forEach((entry, index) => {
      entry.slot[entry.field] = answers.imageTexts[index] || entry.text;
    });
  }

  const inlineMap = new Map(units.map((entry) => {
    const answer = translated.get(entry);
    return [
      entry.node,
      (answer !== undefined ? readMarkdownTranslationUnit(answer, entry.unit.slots) : null)
        ?? readMarkdownTranslationUnit(entry.unit.html, entry.unit.slots)
        ?? mapInlineNodes(entry.node.children),
    ] as const;
  }));
  return { inlineMap, eyebrow: answers?.eyebrow[0] || eyebrow };
}

function getInlineText(inlines: PhiMarkdownInline[]): string {
  return inlines
    .map((inline) => {
      switch (inline.kind) {
        case "text":
        case "inline_code":
          return inline.text;
        case "strong":
        case "emphasis":
        case "delete":
        case "link":
          return getInlineText(inline.children);
        case "image":
          return inline.alt;
        case "break":
          return " ";
      }
    })
    .join("");
}

function slugifyMarkdownHeading(value: string) {
  const slug = value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\u00c0-\u024f]+/g, "-")
    .replace(/^-+|-+$/g, "");

  return slug || "heading";
}

function resolveMarkdownHeadingId(text: string, context: MarkdownMapContext) {
  const baseId = slugifyMarkdownHeading(text);
  const count = context.headingIdCounts.get(baseId) ?? 0;
  context.headingIdCounts.set(baseId, count + 1);
  const id = count === 0 ? baseId : `${baseId}-${count + 1}`;
  return context.headingIdPrefix ? `${context.headingIdPrefix}-${id}` : id;
}

function mapBlockNodes(
  nodes: MarkdownNode[] | undefined,
  context: MarkdownMapContext,
  inlineMap: Map<MarkdownNode, PhiMarkdownInline[]>,
): PhiMarkdownBlock[] {
  const blocks: PhiMarkdownBlock[] = [];

  for (const node of nodes ?? []) {
    if (node.type === "definition") {
      continue;
    }

    switch (node.type) {
      case "heading": {
        // The Markdown's own level: what folds, what a table of contents lists (`markdown-sections.ts`).
        const level = Math.min(Math.max(node.depth ?? 1, 1), 5) as 1 | 2 | 3 | 4 | 5;
        const inlines = inlineMap.get(node) ?? mapInlineNodes(node.children);
        const text = getInlineText(inlines).trim();
        const id = resolveMarkdownHeadingId(text, context);
        context.headings.push({ id, level, text: text || `Heading ${context.headings.length + 1}` });
        blocks.push({
          kind: "heading",
          id,
          level,
          inlines,
          ...(context.headingOffset > 0 ? { offset: context.headingOffset } : {}),
        });
        break;
      }
      case "paragraph":
        blocks.push({
          kind: "paragraph",
          inlines: inlineMap.get(node) ?? mapInlineNodes(node.children),
        });
        break;
      case "blockquote":
        blocks.push({
          kind: "blockquote",
          children: mapBlockNodes(node.children, context, inlineMap),
        });
        break;
      case "list":
        blocks.push({
          kind: "list",
          ordered: node.ordered === true,
          start: node.start,
          items: mapListItems(node.children, context, inlineMap),
        });
        break;
      case "code": {
        /*
         * Coloured here rather than in the browser, because a code sample never changes after it is
         * rendered: the reader is sent the pieces and no highlighter. Fences are not translated
         * either (see the inline collector above), so what is tokenized is what was written.
         */
        const language = resolvePhiCodeLanguage(node.lang);
        blocks.push({
          kind: "code",
          language,
          tokens: tokenizePhiCode(node.value ?? "", language),
        });
        break;
      }
      case "thematicBreak":
        blocks.push({
          kind: "divider",
        });
        break;
      case "table": {
        const tableRows = node.children ?? [];
        const cells = tableRows.map((row) => (row.children ?? []).map((cell) =>
          inlineMap.get(cell) ?? mapInlineNodes(cell.children)));
        const header = cells[0] ?? [];
        const align = header.map((_, columnIndex) => readMarkdownTableAlign(node.align?.[columnIndex]));
        const widths = readMarkdownTableWidths(node, context.sourceLines, header.length);
        const nowrap = widths
          ? header.map(() => false)
          : header.map((_, columnIndex) => isMarkdownTableColumnShort(cells, columnIndex));
        blocks.push({ kind: "table", header, rows: cells.slice(1), align, widths, nowrap });
        break;
      }
    }
  }

  return blocks;
}

function mapListItems(
  nodes: MarkdownNode[] | undefined,
  context: MarkdownMapContext,
  inlineMap: Map<MarkdownNode, PhiMarkdownInline[]>,
) {
  const items: PhiMarkdownBlock[][] = [];
  for (const child of nodes ?? []) {
    items.push(mapBlockNodes(child.children, context, inlineMap));
  }
  return items;
}

type ResolvedMarkdownSource =
  | { ok: true; markdown: string }
  | { ok: false; message: string };

export async function resolveMarkdownSource(
  config: PhiMarkdownSourceConfig | undefined,
  publicUrl: string | null | undefined,
): Promise<ResolvedMarkdownSource> {
  if (!config) {
    return { ok: true, markdown: "" };
  }

  const inlineMarkdown = config.markdown?.trim() ?? "";
  const sourceMode = config.sourceMode ?? (config.sourceUrl?.trim() ? "url" : "inline");
  const sourceUrl = config.sourceUrl?.trim() ?? "";

  if (sourceMode === "url") {
    if (!sourceUrl) {
      return { ok: true, markdown: "" };
    }

    try {
      const markdown = await loadRemoteMarkdown(
        normalizeMarkdownSourceUrl(sourceUrl, publicUrl),
        config.revalidateSeconds ?? MARKDOWN_DEFAULT_REVALIDATE_SECONDS,
      );
      return { ok: true, markdown };
    } catch (error) {
      return {
        ok: false,
        message: error instanceof Error ? error.message : `Failed to load markdown from ${sourceUrl}.`,
      };
    }
  }

  if (config.renderMode === "editor" || config.renderMode === "preview") {
    return { ok: true, markdown: inlineMarkdown };
  }

  const resolvedMarkdown = config.resolvedContent?.textFields.markdown?.source?.trim() ?? "";
  return { ok: true, markdown: resolvedMarkdown || inlineMarkdown };
}

export async function resolveMarkdownRenderData(
  config: PhiMarkdownSourceConfig | undefined,
  runtime?: Pick<PhiBlockRuntime, "site" | "locale" | "area" | "viewer">,
  options: { tableEmbeds?: PhiMarkdownTableEmbedResolver } = {},
): Promise<MarkdownRenderData | { error: string }> {
  const resolvedSource = await resolveMarkdownSource(config, runtime?.site.publicUrl);

  if (!resolvedSource.ok) {
    return { error: resolvedSource.message };
  }

  const markdown = resolvedSource.markdown;
  if (!markdown.trim()) {
    return { blocks: [], headings: [] };
  }

  const headingIdPrefix =
    config?.widgetId != null
      ? `markdown-${config.widgetId}`
      : config?.tocKey
        ? `markdown-${config.tocKey}`
        : null;
  const sourceMode = config?.sourceMode ?? (config?.sourceUrl?.trim() ? "url" : "inline");
  const document = await readMarkdownDocument(
    {
      markdown,
      translation: config?.translate ?? true,
      eyebrow: config?.eyebrow?.trim() || undefined,
      headingIdPrefix,
      /*
       * The declared language counts for inline text too, not only for a fetched document.
       *
       * It used to be read only in `url` mode, when the only foreign text was somebody else's page. Inline
       * Markdown now arrives from News entries, where an author writes in their own language and Core keeps
       * that language beside the words. Stating it is what sends each paragraph the external route --
       * translated into the Site's language once, the original kept as the answer for its own -- instead of
       * being handed to a provider as though it were already canonical. An empty value means canonical and
       * is what every existing Widget has.
       */
      sourceLocale: config?.sourceLocale?.trim() || undefined,
      sourceMode,
      sourceUrl: sourceMode === "url" && config?.sourceUrl
        ? normalizeMarkdownSourceUrl(config.sourceUrl, runtime?.site.publicUrl)
        : null,
      extent: config?.extent ?? "document",
      headingOffset: config?.headingOffset ?? 0,
      imageDefaults: {
        ...(config?.imageAspectRatio ? { aspectRatio: config.imageAspectRatio } : {}),
        ...(config?.imageFloat ? { float: config.imageFloat } : {}),
        ...(config?.imageFloatWidth ? { floatWidth: config.imageFloatWidth } : {}),
      },
      translationContext: config?.translationContext?.trim() || undefined,
      locale: runtime?.locale.current,
      area: runtime?.area,
      siteKey: runtime?.site.key,
    },
    runtime,
  );
  if (document.found.length === 0 || !options.tableEmbeds) {
    return { blocks: document.blocks, headings: document.headings, eyebrow: document.eyebrow };
  }
  // The answers are written into the blocks, and the kept document is other readers' too.
  const own = structuredClone(document);
  const answers = await options.tableEmbeds(own.found.map(([block, reference]) => ({ caption: block.caption, reference })));
  own.found.forEach(([block], index) => Object.assign(block, answers[index]));
  return { blocks: own.blocks, headings: own.headings, eyebrow: own.eyebrow };
}

type MarkdownDocumentRequest = {
  markdown: string;
  translation: PhiTextTranslation;
  eyebrow?: string;
  headingIdPrefix: string | null;
  sourceLocale?: string;
  sourceMode: "inline" | "url";
  sourceUrl: string | null;
  extent: "document" | "first-paragraph";
  headingOffset: number;
  imageDefaults: MarkdownImageDefaults;
  translationContext?: string;
  locale?: string;
  area?: string;
  siteKey?: string;
};

/*
 * Parsed and translated once per request for the same text read the same way: a table of contents reads
 * the headings of the document its Markdown Widget draws.
 */
const readMarkdownDocument = definePhiRequestMemoWith(buildMarkdownDocument);

async function buildMarkdownDocument(
  {
    markdown,
    translation,
    eyebrow: sourceEyebrow,
    headingIdPrefix,
    sourceLocale,
    sourceMode,
    sourceUrl,
    extent,
    headingOffset,
    imageDefaults,
    translationContext,
  }: MarkdownDocumentRequest,
  runtime?: Pick<PhiBlockRuntime, "site" | "locale" | "area" | "viewer">,
) {
  const tree = parseMarkdown(markdown);
  if (extent === "first-paragraph") {
    // Cut by the parser's own reading, never by blank lines: a fence or a list may hold those too.
    const paragraph = tree.children?.find((node) => node.type === "paragraph");
    tree.children = paragraph ? [paragraph] : [];
  }
  let figures: ReadonlyMap<string, MarkdownFigureSource> = new Map();
  let embeds: ReadonlyMap<string, PhiTableEmbedReference> = new Map();
  if (sourceMode === "url" && sourceUrl) {
    tree.children = projectExternalMarkdownNodes(tree.children, sourceUrl);
  } else if (runtime) {
    ({ figures, embeds } = await projectInternalMarkdownNodes(tree, runtime));
  }
  const context: MarkdownMapContext = {
    sourceLines: markdown.split(/\r?\n/),
    headings: [],
    headingIdCounts: new Map(),
    headingIdPrefix,
    headingOffset,
  };
  const { inlineMap, eyebrow } = await buildMarkdownInlineMap(tree, translation, sourceEyebrow, sourceLocale, runtime?.locale.current, runtime, translationContext);
  const found: [PhiMarkdownTableEmbed, PhiTableEmbedReference][] = [];
  const blocks = promoteMarkdownFigures(
    protectMarkdownMail(mapBlockNodes(tree.children, context, inlineMap)),
    figures,
    imageDefaults,
    embeds,
    found,
  );

  return { blocks, headings: context.headings, eyebrow, found };
}

/*
 * How wide a table's columns are, when the text says so.
 *
 * Markdown has no syntax for a column's width, and GFM asks only for at least three dashes per cell of
 * the delimiter row. Their number is free, so it carries the width here: `|---|------|` is one part to
 * two, and every other renderer still reads an ordinary table. Equal dashes say nothing -- the way almost
 * every table is written -- and leave the widths to the browser, as before.
 *
 * The tree keeps no dashes, so the row is read from the source: the line after the table's first. A
 * quote's or a list's markers before it are stepped over; a row that does not read as one cell per
 * column gives no widths rather than wrong ones.
 */
function readMarkdownTableWidths(
  node: MarkdownNode,
  sourceLines: readonly string[],
  columnCount: number,
): number[] | null {
  const startLine = node.position?.start.line;
  if (!startLine || columnCount < 2) return null;
  const line = sourceLines[startLine];
  if (line === undefined) return null;
  const row = line.replace(/^\s*(?:>\s*)*(?:(?:[-*+]|\d+[.)])\s+)?/, "").trim().replace(/^\|/, "").replace(/\|$/, "");
  const cells = row.split("|").map((cell) => cell.trim());
  if (cells.length !== columnCount || !cells.every((cell) => /^:?-{3,}:?$/.test(cell))) return null;
  const dashes = cells.map((cell) => cell.replace(/:/g, "").length);
  if (dashes.every((count) => count === dashes[0])) return null;
  const total = dashes.reduce((sum, count) => sum + count, 0);
  return dashes.map((count) => Math.round((count / total) * 1000) / 10);
}

/**
 * The longest text a column may hold and still be kept on one line. Names, versions, commands and short
 * labels fit; a sentence does not, and wraps as before.
 */
const MARKDOWN_TABLE_SHORT_COLUMN_CHARACTERS = 24;

/*
 * Whether a column holds only short texts, heading included, so it is set without a line break: it then
 * takes the width of its longest entry and leaves the rest of the row to the columns that need it.
 * Measured on the text as shown, after translation.
 */
function isMarkdownTableColumnShort(cells: readonly PhiMarkdownInline[][][], columnIndex: number) {
  return cells.every((row) =>
    getInlineText(row[columnIndex] ?? []).trim().length <= MARKDOWN_TABLE_SHORT_COLUMN_CHARACTERS);
}

/** remark-gfm states `left`, `center`, `right` or nothing; nothing else can come out of its parser. */
function readMarkdownTableAlign(value: string | null | undefined): PhiMarkdownTableAlign {
  if (value === "left" || value === "center" || value === "right") {
    return value;
  }
  if (value == null) {
    return null;
  }
  throw new Error(`Unknown Markdown table alignment "${value}".`);
}

/*
 * Every address in the finished blocks, protected (`helpers/protected-mail.ts`): a `mailto:` link's
 * target, and an address written as text, a link's own label among them. Once, over the blocks, because
 * they are built along two roads -- straight from the tree and back out of a translation.
 */
function protectMarkdownMail(blocks: PhiMarkdownBlock[]): PhiMarkdownBlock[] {
  return blocks.map((block): PhiMarkdownBlock => {
    switch (block.kind) {
      case "heading":
      case "paragraph":
        return { ...block, inlines: protectMarkdownInlineMail(block.inlines) };
      case "blockquote":
        return { ...block, children: protectMarkdownMail(block.children) };
      case "list":
        return { ...block, items: block.items.map(protectMarkdownMail) };
      case "table":
        return {
          ...block,
          header: block.header.map(protectMarkdownInlineMail),
          rows: block.rows.map((cells) => cells.map(protectMarkdownInlineMail)),
        };
      default:
        return block;
    }
  });
}

function protectMarkdownInlineMail(inlines: PhiMarkdownInline[]): PhiMarkdownInline[] {
  return inlines.flatMap((inline): PhiMarkdownInline[] => {
    switch (inline.kind) {
      case "text":
        return splitPhiMailAddresses(inline.text).map((segment): PhiMarkdownInline =>
          segment.kind === "mail" ? { kind: "mail_text", token: segment.token } : { kind: "text", text: segment.text });
      case "link":
        return [{ ...inline, href: protectPhiMailHref(inline.href), children: protectMarkdownInlineMail(inline.children) }];
      case "strong":
      case "emphasis":
      case "delete":
        return [{ ...inline, children: protectMarkdownInlineMail(inline.children) }];
      default:
        return [inline];
    }
  });
}
