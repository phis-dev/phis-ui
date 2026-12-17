import { PhiCmsWidgetType } from "../../../../../constants/cms-widget-types";
import { trBulk, trBulkForLocale } from "../../../../../server-helpers/translate";
import type { PhiNoLabels, PhiServerBlockBaseProps } from "../../../../../types";
import { PhiRuntimeModuleRenderClientHost } from "../../../../../components/runtime/runtime-module-render-client-manifest";
import type { PhiMarkdownBlock } from "../../../../../components/widgets/shared/markdown-body-client";
import { resolveMarkdownRenderData, type PhiMarkdownTableEmbedResolver } from "../../../../../components/widgets/shared/markdown-render";
import { buildPhiMarkdownFaqStructuredData, PHI_MARKDOWN_FOLD_LEVEL } from "../../../../../components/widgets/shared/markdown-sections";
import { getPhiMarkdownWidgetLabels } from "../../../../../components/widgets/label-sets/markdown";
import { buildPhiWidgetLabelTranslatorOptions } from "../../../../../components/widgets/label-sets/runtime-options";
import type { PhiCmsMarkdownWidgetConfig } from "./config";

export type PhiMarkdownWidgetProps = PhiServerBlockBaseProps<
  PhiNoLabels,
  PhiCmsMarkdownWidgetConfig
> & {
  /** Who draws the Tables the text embeds (TABLES.md); absent, each is its caption. */
  tableEmbeds?: PhiMarkdownTableEmbedResolver;
};

function hasCodeBlock(block: PhiMarkdownBlock): boolean {
  return block.kind === "code" || (block.kind === "blockquote" && block.children.some(hasCodeBlock))
    || (block.kind === "list" && block.items.some((item) => item.some(hasCodeBlock)));
}

export async function PhiMarkdownWidget({
  config,
  runtime,
  tableEmbeds,
}: PhiMarkdownWidgetProps) {
  const renderData = await resolveMarkdownRenderData(config, runtime, { tableEmbeds });

  if ("error" in renderData) {
    return (
      <PhiRuntimeModuleRenderClientHost
        type={PhiCmsWidgetType.Markdown}
        componentProps={{ config: { blocks: [], error: renderData.error } }}
      />
    );
  }

  if (renderData.blocks.length === 0) {
    return null;
  }

  /*
   * The source stays on the server. The client draws `blocks`; the text they were made from -- inline or
   * out of a Content record -- went to the page's payload as well, every address in it in the clear while
   * the blocks protected them (`helpers/protected-mail.ts`).
   */
  const { markdown: _markdown, resolvedContent: _resolvedContent, eyebrow: sourceEyebrow, ...presentation } = config ?? {};
  // The label above the text, translated as the text is: not where the node says `NoTranslate`.
  const [eyebrow] = sourceEyebrow && config?.translate !== false
    ? await (runtime?.locale.current ? trBulkForLocale(runtime.locale.current, [sourceEyebrow]) : trBulk([sourceEyebrow]))
    : [sourceEyebrow];

  /*
   * The folding sections as questions and answers, written into the page for search engines: data, never
   * run, and its `<` escaped so no answer can close the element it stands in.
   */
  const faq = config?.faqStructuredData && config.foldSections && config.foldSections !== "none"
    ? buildPhiMarkdownFaqStructuredData(renderData.blocks, PHI_MARKDOWN_FOLD_LEVEL)
    : null;

  /*
   * The copy button's words, only where the text has a code block and the button is on: a page without
   * either asks the Label Set for nothing. `codeCopy` absent is on, as `defaultConfig` says.
   */
  const copyLabels = config?.codeCopy !== false && runtime && renderData.blocks.some(hasCodeBlock)
    ? await getPhiMarkdownWidgetLabels(buildPhiWidgetLabelTranslatorOptions(runtime))
    : null;

  return (
    <>
      {faq ? (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(faq).replace(/</gu, "\\u003c") }}
        />
      ) : null}
      <PhiRuntimeModuleRenderClientHost
        type={PhiCmsWidgetType.Markdown}
        componentProps={{
          labels: { eyebrow: eyebrow || undefined, ...copyLabels },
          config: {
            ...presentation,
            codeCopy: copyLabels != null,
            blocks: renderData.blocks,
            headings: renderData.headings,
          },
        }}
      />
    </>
  );
}
