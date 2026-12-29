import { trWidgetTexts } from "../../../../../server-helpers/translate";
import type { PhiTextSource } from "../../../../../helpers/text-source";
import type { PhiTextTranslation } from "../../../../../helpers/text-translation";
import { maskPhiTextPlaceholders, resolvePhiTextPlaceholders } from "../../../../../helpers/text-placeholders";
import type { PhiCmsInstanceId, PhiRenderableBlockBase, PhiServerBlockBaseProps } from "../../../../../types";
import { PhiCmsWidgetType } from "../../../../../constants/cms-widget-types";
import { protectPhiMailHref } from "../../../../../helpers/protected-mail";
import { PhiRuntimeModuleRenderClientHost } from "../../../../../components/runtime/runtime-module-render-client-manifest";
import type { PhiSimpleTextWidgetClientConfig, PhiSimpleTextWidgetLink } from "./client";

export type PhiSimpleTextWidgetLabels = {
  text: string;
};

export type PhiSimpleTextWidgetConfig = PhiSimpleTextWidgetClientConfig &
  PhiRenderableBlockBase;

export type PhiSimpleTextWidgetProps = PhiServerBlockBaseProps<
  PhiSimpleTextWidgetLabels,
  PhiSimpleTextWidgetConfig
> & {
  blockId: PhiCmsInstanceId;
  /** Whose words the text is, which decides the store that translates it (`helpers/text-source.ts`). */
  textSource?: PhiTextSource;
  /**
   * How the text still has to be translated (`helpers/text-translation.ts`), which it has only where it is
   * the Widget's own.
   *
   * Text that came from a Content record arrives translated already -- the record carries the source
   * and the value, and the resolver has picked one. Text written into the config has no record behind
   * it, which is the case for every sentence a Preset brings, and it went out in the language it was
   * written in while the Description and Card Widgets beside it were translating theirs.
   */
  translate?: PhiTextTranslation;
  /** Where the text leads, resolved by the caller from the target or the record; absent, it leads nowhere. */
  link?: PhiSimpleTextWidgetLink | null;
};

export async function PhiSimpleTextWidget({
  blockId,
  labels,
  config,
  translate,
  textSource,
  link = null,
  runtime,
}: PhiSimpleTextWidgetProps) {
  const locale = runtime?.locale.current;
  /*
   * Masked before the translation and filled after it.
   *
   * Before, because a translator translates `{year}` and hands back `{Jahr}`, which nothing answers.
   * After, because a translator may move the placeholder to the other end of the sentence and the
   * value belongs to where it ended up. See `helpers/text-placeholders.ts`.
   */
  const masked = maskPhiTextPlaceholders(labels.text);
  const [translated] = await trWidgetTexts(locale, [masked.text], textSource, translate ?? false, runtime);
  const text = resolvePhiTextPlaceholders(translated ?? masked.text, masked.names, runtime);

  return (
    <PhiRuntimeModuleRenderClientHost
      type={PhiCmsWidgetType.SimpleText}
      componentProps={{
        blockId,
        labels: { text },
        config: config satisfies PhiSimpleTextWidgetClientConfig | undefined,
        link: protectPhiSimpleTextMailLink(link, config),
      }}
    />
  );
}

/*
 * Live, a `mailto:` target leaves protected (`helpers/protected-mail.ts`). In the Builder the config is
 * the operator's to edit and goes as it is.
 */
function protectPhiSimpleTextMailLink(link: PhiSimpleTextWidgetLink | null, config: PhiSimpleTextWidgetConfig | undefined) {
  if (!link || (config?.renderMode != null && config.renderMode !== "live")) return link;
  return { ...link, href: protectPhiMailHref(link.href) };
}
