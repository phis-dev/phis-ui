"use client";

import { Fragment, useContext, useEffect, useMemo, useState, type CSSProperties, type ReactNode } from "react";
import dynamic from "next/dynamic";

import { PhiProtectedMailText } from "../../navigation/use-phi-protected-mail";
import { PhiLink } from "../../navigation/phi-link";
import type { PhiClientBlockBaseProps } from "../../../types";
import { PHI_SIGNAL_VALUE_SCHEMAS } from "../../../types/signals";
import { usePhiSignalEmitter } from "../../runtime/runtime-signal-identity";
import { usePhiConfig, type PhiConfig } from "../../root/phi-config-provider";
import type { PhiCodeToken, PhiCodeTokenKind } from "./markdown-code-tokens";
import type { PhiMarkdownImageFloat, PhiMarkdownTextAlign } from "../../../types/core-widget-placements";
import { resolvePhiSpacingScaleValue, type PhiSpacingScaleKey } from "../config/spacing-options";
import { PHI_COLOR, PHI_SPACE } from "../../../theme/antd-css-var-contract";
import { resolvePhiEyebrowTypeStyle } from "./eyebrow-style";
import type { PhiMarkdownTocHeading } from "../../../types/markdown";
import { PhiPlainTable } from "../../tables/phi-plain-table";
import { PhiTypographyControl } from "../../controls/phi-typography-control";
import { PhiDividerControl } from "../../controls/phi-divider-control";
import { PhiBulletListControl } from "../../controls/phi-bullet-list-control";
import { PhiMarkdownCodeCopyButton, PhiMarkdownCodeCopyContext } from "./markdown-code-copy";
import { PHI_MARKDOWN_WIDGET_DEFAULT_LABELS, type PhiMarkdownWidgetLabels } from "../label-types/markdown";
import { PhiRuntimeModuleRenderClientHost } from "../../runtime/runtime-module-render-client-manifest";
import { PhiCmsWidgetType } from "../../../constants/cms-widget-types";
import type { PhiTableWidgetConfig, PhiTableWidgetState } from "../../../types/table-widget";
import { PHI_TABLE_PROVIDER_REFUSED_CODE } from "../client/shared/phi-table-provider-refusal";
import type { PhiTableWidgetLabels } from "../label-types/table";
import type { PhiRenderableBlockRenderMode } from "../../../types/renderable-block";
import {
  PHI_MARKDOWN_FOLD_LEVEL,
  resolvePhiMarkdownHeadingShift,
  splitPhiMarkdownSegments,
  type PhiMarkdownFoldSections,
  type PhiMarkdownHeadingSize,
  type PhiMarkdownSection,
} from "./markdown-sections";
import type { PhiImagePresentation } from "../../media/image-presentation";
import {
  resolvePhiMarkdownFigureSizes,
  type PhiMarkdownFigureFloat,
  type PhiMarkdownImageFloatWidth,
} from "./markdown-image-vocabulary";
import {
  resolvePhiBulletListStyle,
  type PhiBulletListStyle,
  type PhiResolvedBulletListStyle,
} from "./bullet-list-vocabulary";

export type PhiMarkdownInline =
  | { kind: "text"; text: string }
  /** An address in the text, protected (`helpers/protected-mail.ts`) and written in once mounted. */
  | { kind: "mail_text"; token: string }
  | { kind: "strong"; children: PhiMarkdownInline[] }
  | { kind: "emphasis"; children: PhiMarkdownInline[] }
  | { kind: "delete"; children: PhiMarkdownInline[] }
  | { kind: "inline_code"; text: string }
  | { kind: "link"; href: string; external: boolean; children: PhiMarkdownInline[] }
  | { kind: "image"; src: string; alt: string; title?: string }
  | { kind: "break" };

export type PhiMarkdownTableAlign = "left" | "center" | "right" | null;

/**
 * A Media picture standing on its own in the text, resolved on the server (`markdown-render.ts`): which
 * bytes and how they are framed, the box it stands in, and where it stands.
 */
export type PhiMarkdownFigure = {
  presentation: PhiImagePresentation;
  alt: string;
  title?: string;
  blurDataUrl: string | null;
  optimizable: boolean;
  /** The box as CSS (`16 / 9`) where a step was chosen; `null` is the picture's own proportion. */
  aspectRatio: string | null;
  float: PhiMarkdownFigureFloat;
  /** The step of the line a floated picture takes; it says nothing while `float` is `none`. */
  floatWidth: PhiMarkdownImageFloatWidth;
};

export type PhiMarkdownBlock =
  | {
      kind: "heading";
      id: string;
      /** The Markdown's own level, 1 for `#`: what folds and what a table of contents lists. */
      level: 1 | 2 | 3 | 4 | 5;
      inlines: PhiMarkdownInline[];
      /**
       * How far the text stands under a title of its own -- an entry's -- which moves the element and the
       * size together (`markdown-render.ts`). Absent in a Markdown Widget's text (`resolveMarkdownHeading`).
       */
      offset?: number;
    }
  | { kind: "paragraph"; inlines: PhiMarkdownInline[] }
  | { kind: "blockquote"; children: PhiMarkdownBlock[] }
  | { kind: "list"; ordered: boolean; start?: number; items: PhiMarkdownBlock[][] }
  | {
      kind: "code";
      /**
       * The language the fence named, as `resolvePhiCodeLanguage` knows it, or `null` for a block
       * that named none or named one this house does not read. Either way the tokens below are the
       * whole block; the name is here because a reader of the rendered page should be able to tell
       * what was read, and it goes out as a `data-` attribute.
       */
      language: string | null;
      tokens: PhiCodeToken[];
    }
  | {
      kind: "table";
      header: PhiMarkdownInline[][];
      rows: PhiMarkdownInline[][][];
      /** One entry per column, from the GFM delimiter row; `null` where the column states none. */
      align: PhiMarkdownTableAlign[];
      /**
       * Each column's share of the width in percent, from the lengths of the delimiter row's dashes, or
       * `null` when they are all equal and the browser decides.
       */
      widths: number[] | null;
      /** One entry per column: kept on one line because every text in it is short. */
      nowrap: boolean[];
    }
  | { kind: "divider" }
  | { kind: "image"; image: PhiMarkdownFigure }
  | ({ kind: "table_embed" } & PhiMarkdownTableEmbed);

/**
 * A Table a Module offers, standing on its own in the text (`![Caption](phis:table/<key>?...)`), resolved on
 * the server (TABLES.md, "Tables in Markdown"): the Table Widget's config and words, or nothing where the
 * embed was refused.
 */
export type PhiMarkdownTableEmbed = {
  /** The picture's alt text, translated as the text is: the Table's title when it is drawn. */
  caption: string;
  table: {
    config: PhiTableWidgetConfig;
    labels: PhiTableWidgetLabels;
    renderMode: PhiRenderableBlockRenderMode;
  } | null;
  /** Why it was refused, for the author; set only where the text is authored, never live. */
  notice: string | null;
};

export type PhiMarkdownWidgetClientProps = PhiClientBlockBaseProps<
  /** The label above the text, translated on the server. */
  { eyebrow?: string } & Partial<PhiMarkdownWidgetLabels>,
  {
    blocks: PhiMarkdownBlock[];
    error?: string;
    widgetId?: string | number | null;
    tocKey?: string;
    headings?: PhiMarkdownTocHeading[];
    textAlign?: PhiMarkdownTextAlign;
    imageFloat?: PhiMarkdownImageFloat;
    imageFloatWidth?: PhiMarkdownImageFloatWidth;
    textBlockSpacingBefore?: PhiSpacingScaleKey;
    textBlockSpacingAfter?: PhiSpacingScaleKey;
    headingBlockSpacingBefore?: PhiSpacingScaleKey;
    headingBlockSpacingAfter?: PhiSpacingScaleKey;
    /** How the text's lists are set (`bullet-list-vocabulary.ts`). */
    list?: PhiBulletListStyle;
    /** Whether the text's `##` sections fold (`markdown-sections.ts`); absent, `none`. */
    foldSections?: PhiMarkdownFoldSections;
    /** How much smaller the headings look (`markdown-sections.ts`); absent, `normal`. */
    headingSize?: PhiMarkdownHeadingSize;
    /** Whether a code block carries a button that copies it (`markdown-code-copy.tsx`); absent, none. */
    codeCopy?: boolean;
  }
>;

/*
 * A picture standing on its own and the folding sections, each its own chunk. Most texts have neither,
 * and the picture brings `next/image` with its loader and blur placeholder, the folds Ant Design's
 * Collapse: statically imported they were on every page with a Markdown text, the Public landing's
 * largest addition since 04.11.2026 (AUDIT-2026-10-13-performance.md, 0g). Rendered on the server as
 * before, so the HTML is the same and a figure's box is reserved from the start; the browser fetches the
 * chunk where one is drawn.
 */
const PhiImageControl = dynamic(() => import("../../controls/phi-image-control").then((module) => module.PhiImageControl));
const PhiCollapseControl = dynamic(() => import("../../controls/phi-collapse-control").then((module) => module.PhiCollapseControl));

/** How the text's lists are set, and how deep the list being drawn stands. */
type PhiMarkdownListContext = { style: PhiResolvedBulletListStyle; depth: number };

/**
 * The colour a kind of code is drawn in, from the Theme and from nowhere else.
 *
 * Only the palette's own seeds are read -- primary, success, warning, error, info and the text
 * shades -- so a Site that repaints its palette repaints its code samples, and both halves of the
 * Theme come out right without a second table. That is also the whole budget: the palette states
 * four hues, so kinds that never meet share one. `property` belongs to the languages that are keys
 * and values and have no keywords of their own; `function` belongs to the ones that do.
 *
 * Plain text answers nothing and inherits the block's own colour, which is one `<span>` per run of
 * ordinary code that the page does not have to carry.
 */
function resolveCodeTokenColor(kind: PhiCodeTokenKind, token: PhiConfig["token"]): string | undefined {
  switch (kind) {
    case "plain":
      return undefined;
    case "comment":
      return token.colorTextTertiary;
    case "punctuation":
      return token.colorTextSecondary;
    case "keyword":
      return token.colorPrimary;
    case "string":
      return token.colorSuccess;
    case "number":
    case "literal":
      return token.colorWarning;
    case "function":
      return token.colorError;
    case "property":
      return token.colorInfo;
  }
}

function renderInlineNodes(inlines: PhiMarkdownInline[]): ReactNode[] {
  return inlines.map((inline, index) => {
    const key = `${inline.kind}-${index}`;

    switch (inline.kind) {
      case "text":
        return <Fragment key={key}>{inline.text}</Fragment>;
      case "mail_text":
        return <PhiProtectedMailText key={key} token={inline.token} />;
      case "strong":
        return <strong key={key}>{renderInlineNodes(inline.children)}</strong>;
      case "emphasis":
        return <em key={key}>{renderInlineNodes(inline.children)}</em>;
      case "delete":
        return <del key={key}>{renderInlineNodes(inline.children)}</del>;
      case "inline_code":
        return (
          <PhiTypographyControl key={key} code>
            {inline.text}
          </PhiTypographyControl>
        );
      case "link":
        return (
          <PhiLink key={key} href={inline.href || "#"} external={inline.external} newTab={inline.external} markExternal>
            {renderInlineNodes(inline.children)}
          </PhiLink>
        );
      case "image":
        return (
          <img
            key={key}
            src={inline.src}
            alt={inline.alt}
            title={inline.title || undefined}
            style={{ maxWidth: "100%", height: "auto" }}
          />
        );
      case "break":
        return <br key={key} />;
    }
  });
}

/**
 * A heading's element and the step of the heading scale it is drawn at.
 *
 * The page's `h1` is the page frame's (CMS.md, "The page's heading"), so a text's headings stand under it:
 * `#` is an `h2` drawn at step 1, the size a top heading has always had, down to `#####` as an `h6` at step
 * 5. A text under a title of its own moves both by its `offset` -- an entry's `#` is an `h2` at step 2 under
 * its detail Page's title -- the element never past `h6`, the step never past 5. The Widget's
 * `headingSize` (`shift`) moves the step alone, further down, and never the element.
 */
function resolveMarkdownHeading(block: Extract<PhiMarkdownBlock, { kind: "heading" }>, shift = 0) {
  const offset = block.offset ?? 0;
  return {
    level: Math.min(block.level + Math.max(offset, 1), 6) as 2 | 3 | 4 | 5 | 6,
    size: Math.min(block.level + offset + shift, 5) as 1 | 2 | 3 | 4 | 5,
  };
}

function renderBlocks(
  blocks: PhiMarkdownBlock[],
  token: PhiConfig["token"],
  paragraphStyle: CSSProperties,
  headingStyle: CSSProperties,
  lists: PhiMarkdownListContext,
  atStart = false,
  headingShift = 0,
): ReactNode[] {
  return blocks.map((block, index) => {
    const key = `${block.kind}-${index}`;
    /*
     * The first block of a text, or of a quote, keeps no space before it: the space before a block
     * parts it from the block above, and there is none -- the Widget's own edge stands there.
     */
    const leading = atStart && index === 0;
    const paragraphBlockStyle = leading ? { ...paragraphStyle, marginBlockStart: 0 } : paragraphStyle;
    const headingBlockStyle = leading ? { ...headingStyle, paddingBlockStart: 0 } : headingStyle;

    switch (block.kind) {
      case "heading":
        return (
          <PhiTypographyControl presentation="title" key={key} id={block.id} {...resolveMarkdownHeading(block, headingShift)} style={headingBlockStyle}>
            {renderInlineNodes(block.inlines)}
          </PhiTypographyControl>
        );
      case "paragraph":
        return (
          <PhiTypographyControl presentation="paragraph" key={key} style={paragraphBlockStyle}>
            {renderInlineNodes(block.inlines)}
          </PhiTypographyControl>
        );
      case "image":
        return <PhiMarkdownFigureBlock key={key} figure={block.image} />;
      case "blockquote":
        return (
          <blockquote
            key={key}
            style={{
              margin: 0,
              paddingInlineStart: PHI_SPACE.md,
              borderInlineStart: `3px solid ${token.colorBorderSecondary}`,
            }}
          >
            <div style={{ display: "grid", gap: 0 }}>
              {renderBlocks(block.children, token, paragraphStyle, headingStyle, lists, true, headingShift)}
            </div>
          </blockquote>
        );
      case "list":
        /*
         * The house's list, set by the Widget's list settings. A `1.` list counts whatever its level's
         * marker says: the numbers are the text's, not a look. A list inside an entry is one level down.
         */
        return (
          <PhiBulletListControl
            key={key}
            listStyle={lists.style}
            depth={lists.depth}
            ordered={block.ordered}
            start={block.start}
            /*
             * The list stands among the text's blocks as a paragraph does: the entries draw close, but the
             * block after the last one keeps the text's spacing. A list inside an entry gets the entry's
             * zeroed spacing, so it sits in its entry's grid.
             */
            blockSpacing={{
              marginBlockStart: paragraphBlockStyle.marginBlockStart,
              marginBlockEnd: paragraphBlockStyle.marginBlockEnd,
            }}
            items={block.items.map((itemBlocks) => ({
              content: (
                <div style={{ display: "grid", gap: PHI_SPACE.xs, minWidth: 0 }}>
                  {/*
                    * An entry's paragraphs carry no block spacing of their own: the list's gap stands between
                    * entries and the grid's between an entry's paragraphs, so an entry reads like running text.
                    */}
                  {renderBlocks(
                    itemBlocks,
                    token,
                    { ...paragraphStyle, marginBlockStart: 0, marginBlockEnd: 0 },
                    headingStyle,
                    { ...lists, depth: lists.depth + 1 },
                    false,
                    headingShift,
                  )}
                </div>
              ),
            }))}
          />
        );
      case "code":
        return <PhiMarkdownCodeBlock key={key} block={block} token={token} paragraphBlockStyle={paragraphBlockStyle} />;
      case "divider":
        return <PhiDividerControl key={key} style={{ margin: 0 }} />;
      case "table_embed":
        return (
          <PhiMarkdownTableEmbedBlock
            key={key}
            embed={block}
            spacing={{ marginBlockStart: paragraphBlockStyle.marginBlockStart, marginBlockEnd: paragraphBlockStyle.marginBlockEnd }}
          />
        );
      case "table":
        /*
         * A plain table, not the Table Control: Markdown only shows rows, and the Control's editors,
         * sorting and drag reordering put some twenty chunks on every page with a Markdown Widget.
         */
        return (
          <PhiPlainTable
            key={key}
            columns={block.header.map((header, columnIndex) => ({
              key: `column-${columnIndex}`,
              title: renderInlineNodes(header),
              align: block.align[columnIndex] ?? null,
              width: block.widths?.[columnIndex] != null ? `${block.widths[columnIndex]}%` : undefined,
              nowrap: block.nowrap[columnIndex] ?? false,
            }))}
            rows={block.rows.map((cells, rowIndex) => ({
              key: `row-${rowIndex}`,
              cells: cells.map((cell) => renderInlineNodes(cell)),
            }))}
          />
        );
    }
  });
}

/*
 * A fenced code block. With the copy button on (`codeCopy`), the block stands in a box of its own that
 * carries the text's spacing and the button: the `pre` scrolls sideways, and a button placed inside it
 * would scroll away with the code. Without it, the `pre` alone, as it always was.
 */
function PhiMarkdownCodeBlock({
  block,
  token,
  paragraphBlockStyle,
}: {
  block: Extract<PhiMarkdownBlock, { kind: "code" }>;
  token: PhiConfig["token"];
  paragraphBlockStyle: CSSProperties;
}) {
  const copyLabels = useContext(PhiMarkdownCodeCopyContext);
  // A code block stands among the text's blocks as a paragraph does, with the text's spacing.
  const spacing = { marginBlockStart: paragraphBlockStyle.marginBlockStart, marginBlockEnd: paragraphBlockStyle.marginBlockEnd };
  const pre = (
    <pre
      data-phi-code-language={block.language ?? undefined}
      style={{
        margin: 0,
        ...(copyLabels ? {} : spacing),
        padding: PHI_SPACE.base,
        overflowX: "auto",
        borderRadius: token.borderRadiusSM,
        background: token.colorFillQuaternary,
        fontFamily: token.fontFamilyCode,
      }}
    >
      <code>
        {block.tokens.map((codeToken, tokenIndex) => {
          const color = resolveCodeTokenColor(codeToken.kind, token);
          return color == null
            ? <Fragment key={tokenIndex}>{codeToken.text}</Fragment>
            : <span key={tokenIndex} style={{ color }}>{codeToken.text}</span>;
        })}
      </code>
    </pre>
  );
  if (!copyLabels) return pre;
  // The wrapper is the grid item now, and a grid item is never narrower than its content unless told
  // so: without minWidth 0 a long line pushes it past the text's width instead of scrolling the pre.
  return (
    <div style={{ position: "relative", minWidth: 0, ...spacing }}>
      {pre}
      <PhiMarkdownCodeCopyButton text={block.tokens.map((codeToken) => codeToken.text).join("")} labels={copyLabels} />
    </div>
  );
}

export function PhiMarkdownWidgetClient({ config, labels }: PhiMarkdownWidgetClientProps) {
  const { token } = usePhiConfig();
  const blocks = config?.blocks ?? [];
  const headings = useMemo(() => config?.headings ?? [], [config?.headings]);
  // The same sections across renders: the folds open from the address whenever they are new ones.
  const sourceBlocks = config?.blocks;
  const foldSections = config?.foldSections;
  const foldSegments = useMemo(
    () => foldSections && foldSections !== "none"
      ? splitPhiMarkdownSegments(sourceBlocks ?? [], PHI_MARKDOWN_FOLD_LEVEL)
      : null,
    [sourceBlocks, foldSections],
  );
  const widgetId = config?.widgetId ?? null;
  const emitSignal = usePhiSignalEmitter();

  useEffect(() => {
    if (headings.length === 0) {
      return;
    }

    emitSignal({
      scope: "page",
      channel: "meta",
      action: "change",
      value: {
        markdownWidgetId: widgetId,
        markdownTocKey: config?.tocKey ?? null,
        markdownTocHeadings: headings,
      },
      valueType: "json",
      valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.markdownToc,
      receiver: "broadcast",
    });
  }, [config?.tocKey, emitSignal, headings, widgetId]);

  if (config?.error) {
    return (
      <PhiTypographyControl presentation="paragraph" type="danger" style={{ marginBottom: 0 }}>
        {config.error}
      </PhiTypographyControl>
    );
  }

  if (blocks.length === 0) {
    return null;
  }

  const paragraphBlockStyle: CSSProperties = {
    margin: 0,
    marginBlockStart: resolvePhiSpacingScaleValue(config?.textBlockSpacingBefore ?? "none"),
    marginBlockEnd: resolvePhiSpacingScaleValue(config?.textBlockSpacingAfter ?? "sm"),
  };
  /*
   * The space before a heading is padding, not margin, so it adds to the space after the block above
   * however the text is laid out: in the grid margins never collapse, in the flow that pictures need
   * they would, and the same setting would part a heading from its paragraph by less there.
   */
  const headingBlockStyle: CSSProperties = {
    margin: 0,
    paddingBlockStart: resolvePhiSpacingScaleValue(config?.headingBlockSpacingBefore ?? "sm"),
    marginBlockEnd: resolvePhiSpacingScaleValue(config?.headingBlockSpacingAfter ?? "sm"),
  };

  const lists = { style: resolvePhiBulletListStyle(config?.list), depth: 1 };
  const headingShift = resolvePhiMarkdownHeadingShift(config?.headingSize);

  const copyLabels = config?.codeCopy
    ? { copyCode: labels?.copyCode ?? PHI_MARKDOWN_WIDGET_DEFAULT_LABELS.copyCode, copied: labels?.copied ?? PHI_MARKDOWN_WIDGET_DEFAULT_LABELS.copied }
    : null;

  return (
    <PhiMarkdownCodeCopyContext.Provider value={copyLabels}>
    {/*
     * Pictures that the text flows past need ordinary flow: in a grid every paragraph is a box of its
     * own and none of them would reach around a picture standing in another. Without the float the
     * grid stays, so nothing changes for a text that never asked.
     */}
    <div
      className={config?.imageFloat
        ? `phi-markdown-text phi-markdown-body phi-markdown-body--float-${config.imageFloat}${
          config.imageFloatWidth ? ` phi-markdown-body--float-width-${config.imageFloatWidth}` : ""}`
        : "phi-markdown-text"}
      // The text's line height for everything in it, lists included: a list entry otherwise takes the
      // browser's `normal`, and its marker centres on a line shorter than the one its words stand on.
      style={config?.imageFloat
        ? { display: "flow-root", width: "100%", textAlign: config.textAlign, containerType: "inline-size", lineHeight: token.lineHeight }
        : { display: "grid", gap: 0, width: "100%", textAlign: config?.textAlign, lineHeight: token.lineHeight }}
    >
      {labels?.eyebrow ? (
        <PhiTypographyControl
          type="secondary"
          style={{
            ...resolvePhiEyebrowTypeStyle(token),
            display: "block",
            color: PHI_COLOR.textTertiary,
            marginBlockEnd: PHI_SPACE.xs,
          }}
        >
          {labels.eyebrow}
        </PhiTypographyControl>
      ) : null}
      {foldSegments
        ? foldSegments.map((segment, index) =>
          segment.kind === "text"
            ? <Fragment key={`text-${index}`}>{renderBlocks(segment.blocks, token, paragraphBlockStyle, headingBlockStyle, lists, index === 0, headingShift)}</Fragment>
            : (
              <PhiMarkdownFoldedSections
                key={`sections-${index}`}
                sections={segment.sections}
                accordion={config?.foldSections === "accordion"}
                headingShift={headingShift}
                renderBody={(sectionBlocks) => renderBlocks(sectionBlocks, token, paragraphBlockStyle, headingBlockStyle, lists, true, headingShift)}
              />
            ))
        : renderBlocks(blocks, token, paragraphBlockStyle, headingBlockStyle, lists, true, headingShift)}
    </div>
    </PhiMarkdownCodeCopyContext.Provider>
  );
}

/*
 * The sections that fold: each heading is a header, what follows it the body. Every answer is drawn even
 * while folded, so a search engine and the browser's own find read the whole text. A heading keeps its id,
 * so the table of contents and a link to `#that-question` reach it -- and a link to it opens it, on arrival
 * and whenever the address's fragment changes. The table of contents announces its jumps as a fragment
 * change of its own (`phi-anchor-nav-control.tsx`) and scrolls there itself, with the Header's offset;
 * only on arrival and on the browser's own change is the heading scrolled to here.
 */
function PhiMarkdownFoldedSections({
  sections,
  accordion,
  headingShift,
  renderBody,
}: {
  sections: readonly PhiMarkdownSection[];
  accordion: boolean;
  headingShift: number;
  renderBody: (blocks: PhiMarkdownBlock[]) => ReactNode;
}) {
  const [openKeys, setOpenKeys] = useState<string[]>([]);
  useEffect(() => {
    const openFromAddress = (event?: Event) => {
      const id = decodeURIComponent(window.location.hash.slice(1));
      if (!id) return;
      const section = sections.find((entry) =>
        entry.heading.id === id || entry.blocks.some((block) => block.kind === "heading" && block.id === id));
      if (!section) return;
      setOpenKeys((current) => accordion ? [section.heading.id] : [...new Set([...current, section.heading.id])]);
      // A change the page sent itself comes with its own scroll (the table of contents').
      if (event && !event.isTrusted) return;
      window.requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView({ block: "start" }));
    };
    openFromAddress();
    window.addEventListener("hashchange", openFromAddress);
    return () => window.removeEventListener("hashchange", openFromAddress);
  }, [accordion, sections]);

  return (
    <div className="phi-markdown-folds">
      <PhiCollapseControl
        sections={sections.map((section) => ({
          key: section.heading.id,
          label: (
            <PhiTypographyControl presentation="title" id={section.heading.id} {...resolveMarkdownHeading(section.heading, headingShift)} style={{ margin: 0 }}>
              {renderInlineNodes(section.heading.inlines)}
            </PhiTypographyControl>
          ),
          children: renderBody(section.blocks),
          forceRender: true,
        }))}
        openKeys={openKeys}
        onOpenKeysChange={setOpenKeys}
        accordion={accordion}
        // A question is answered wherever its row is clicked, not only on its words.
        collapsible="row"
        ghost
        expandIconPlacement="end"
        // Flush with the text around them: a question starts where a paragraph starts.
        headerPadding={`${PHI_SPACE.sm} 0`}
        bodyPadding={`0 0 ${PHI_SPACE.sm}`}
      />
    </div>
  );
}

/*
 * A picture standing on its own: a figure, so it is a block between the paragraphs and never a box inside
 * one. The box is reserved from the start -- the chosen proportion, else the picture's own -- so the text
 * does not jump when the bytes arrive, and its corners are the Theme's surface step (`styles/controls.css`).
 */
function PhiMarkdownFigureBlock({ figure }: { figure: PhiMarkdownFigure }) {
  const { presentation } = figure;
  const ownRatio = presentation.width && presentation.height ? `${presentation.width} / ${presentation.height}` : undefined;
  return (
    <figure className={`phi-markdown-figure phi-markdown-figure--float-${figure.float} phi-markdown-figure--width-${figure.floatWidth}`}>
      <div className="phi-markdown-figure__frame" style={{ aspectRatio: figure.aspectRatio ?? ownRatio }}>
        <PhiImageControl
          presentation={presentation}
          source="asset"
          alt={figure.alt}
          title={figure.title}
          blurDataUrl={figure.blurDataUrl}
          optimizable={figure.optimizable}
          sizes={resolvePhiMarkdownFigureSizes(figure.float, figure.floatWidth)}
          style={{ width: "100%", height: "100%" }}
          imageStyle={{ width: "100%", height: "100%" }}
        />
      </div>
    </figure>
  );
}

/*
 * An embedded Table: the Table Widget's own Render Client, by its type in the Area's manifest, which loads it
 * with `next/dynamic` where one is drawn -- the Table's code is in no chunk of the Markdown Widget, and a
 * text without an embed never asks for it. Refused, the caption stands as a paragraph, with the reason
 * beneath it where the text is authored.
 */
export function PhiMarkdownTableEmbedBlock({
  embed,
  spacing,
}: {
  embed: PhiMarkdownTableEmbed;
  spacing: Pick<CSSProperties, "marginBlockStart" | "marginBlockEnd">;
}) {
  /*
   * The caption is the Table's title, so a Table that cannot draw takes it along: live, a failed read --
   * a viewer the Provider refuses -- draws nothing at all. The Table says so in its state, and the caption
   * then stands as the paragraph it is everywhere else. A refused read the Provider explains is no such
   * failure: that Table draws itself, title and all.
   */
  const [tableFailed, setTableFailed] = useState(false);
  const componentProps = useMemo(() => embed.table
    ? {
        ...embed.table,
        onStateChange: (state: PhiTableWidgetState) => setTableFailed(
          state.errorCode != null && state.errorCode !== PHI_TABLE_PROVIDER_REFUSED_CODE,
        ),
      }
    : null, [embed.table]);
  if (componentProps) {
    return (
      <figure className="phi-markdown-table-embed" style={{ margin: 0, minWidth: 0, ...spacing }}>
        {tableFailed && embed.caption ? (
          <PhiTypographyControl presentation="paragraph" style={{ margin: 0 }}>{embed.caption}</PhiTypographyControl>
        ) : null}
        <PhiRuntimeModuleRenderClientHost type={PhiCmsWidgetType.Table} componentProps={componentProps} />
      </figure>
    );
  }
  return (
    <>
      {embed.caption ? (
        <PhiTypographyControl presentation="paragraph" style={{ margin: 0, ...spacing }}>{embed.caption}</PhiTypographyControl>
      ) : null}
      {embed.notice ? (
        <PhiTypographyControl presentation="paragraph" type="warning" style={{ margin: 0, ...spacing }}>{embed.notice}</PhiTypographyControl>
      ) : null}
    </>
  );
}
